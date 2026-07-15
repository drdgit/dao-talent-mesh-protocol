// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IDAOVoting} from "./interfaces/IDAOVoting.sol";
import {IResourceEconomy} from "./interfaces/IResourceEconomy.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title DAOVoting
 * @notice DAO 治理投票合约 —— DAO Talent Mesh 协议治理层
 * @dev 实现去中心化治理，核心机制包括：
 *      - 提案创建需质押算力点
 *      - 投票权重 = 质押数量 × 信誉系数
 *      - 提案生命周期：Pending -> Active -> Succeeded/Defeated -> Executed
 *      - 通过后的提案可执行链上参数更新或合约调用
 */
contract DAOVoting is IDAOVoting, Ownable2Step, ReentrancyGuard {

    /*//////////////////////////////////////////////////////////////
                                常量定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 默认投票期长度：7 天
    uint256 public constant DEFAULT_VOTING_PERIOD = 7 days;
    /// @notice 默认法定票数比例：需达到总流通质押的 4%（基点 10000）
    uint256 public constant DEFAULT_QUORUM_RATIO = 400;
    /// @notice 基点
    uint256 public constant BASIS_POINTS = 10000;
    /// @notice 默认信誉系数（1.0 = 10000）
    uint256 public constant DEFAULT_REPUTATION = 10000;

    /*//////////////////////////////////////////////////////////////
                                状态变量
    //////////////////////////////////////////////////////////////*/

    /// @notice 资源经济合约引用
    IResourceEconomy public resourceEconomy;

    /// @notice 信誉合约地址（可选，若为零地址则使用内部默认信誉）
    address public reputationContract;

    /// @notice 提案计数器
    uint256 public proposalCount;

    /// @notice 提案映射：proposalId => Proposal
    mapping(uint256 => Proposal) private _proposals;

    /// @notice 投票记录映射：proposalId => voter => Vote
    mapping(uint256 => mapping(address => Vote)) private _votes;

    /// @notice 用户是否已对某提案投票
    mapping(uint256 => mapping(address => bool)) private _hasVoted;

    /// @notice 提案创建时锁定的质押数量：proposalId => amount
    mapping(uint256 => uint256) private _proposalStakes;

    /// @notice 内部信誉分数映射（当 reputationContract 为零地址时使用）
    mapping(address => uint256) public reputationScores;

    /// @notice 提案已执行标志
    mapping(uint256 => bool) private _executed;

    /*//////////////////////////////////////////////////////////////
                                修饰符
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 提案必须存在
     */
    modifier proposalExists(uint256 proposalId) {
        if (proposalId == 0 || proposalId > proposalCount) revert ProposalNotFound(proposalId);
        _;
    }

    /*//////////////////////////////////////////////////////////////
                                构造函数
    //////////////////////////////////////////////////////////////*/

    constructor(address initialOwner, address _resourceEconomy) Ownable(initialOwner) {
        resourceEconomy = IResourceEconomy(_resourceEconomy);
    }

    /*//////////////////////////////////////////////////////////////
                            管理功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IDAOVoting
     */
    function setReputationContract(address _reputationContract) external override onlyOwner {
        reputationContract = _reputationContract;
    }

    /**
     * @inheritdoc IDAOVoting
     */
    function setResourceEconomy(IResourceEconomy _resourceEconomy) external override onlyOwner {
        resourceEconomy = _resourceEconomy;
    }

    /**
     * @notice 设置指定用户的内部信誉分数
     * @param user 用户地址
     * @param score 信誉分数（基点 10000）
     */
    function setReputationScore(address user, uint256 score) external onlyOwner {
        reputationScores[user] = score;
    }

    /*//////////////////////////////////////////////////////////////
                            提案创建
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IDAOVoting
     * @dev 创建者需质押算力点，质押在提案结束（执行/取消/未通过）后返还。
     *      提案创建后立即进入 Active 状态并开始投票期。
     */
    function createProposal(
        string calldata title,
        string calldata description,
        ProposalType pType,
        address target,
        bytes calldata callData,
        uint256 stakeAmount,
        uint256 votingPeriod
    ) external override nonReentrant returns (uint256 proposalId) {
        if (bytes(title).length == 0) revert InvalidTarget(address(0));
        if (stakeAmount == 0) revert InsufficientProposalStake(1, 0);
        if (votingPeriod == 0) votingPeriod = DEFAULT_VOTING_PERIOD;

        // 使用 GPU_HOUR 作为治理质押的默认资源类型
        IResourceEconomy.ResourceType stakeResource = IResourceEconomy.ResourceType.GPU_HOUR;

        // 检查创建者余额并锁定质押
        uint256 balance = resourceEconomy.balanceOf(msg.sender, stakeResource);
        if (balance < stakeAmount) {
            revert InsufficientProposalStake(stakeAmount, balance);
        }

        // 将质押转移到本合约锁定
        // 注意：resourceEconomy.protocolTransfer 需将本合约加入授权列表
        (bool success, ) = address(resourceEconomy).call(
            abi.encodeWithSignature(
                "protocolTransfer(address,address,uint8,uint256,string)",
                msg.sender,
                address(this),
                uint256(stakeResource),
                stakeAmount,
                "proposal stake"
            )
        );
        require(success, "Stake transfer failed");

        proposalCount++;
        proposalId = proposalCount;

        uint256 startTime = block.timestamp;
        uint256 endTime = startTime + votingPeriod;

        // 计算法定票数：基于当前总质押量的比例（简化处理）
        uint256 quorum = _computeQuorum(stakeResource);

        Proposal storage p = _proposals[proposalId];
        p.id = proposalId;
        p.proposer = msg.sender;
        p.title = title;
        p.description = description;
        p.callData = callData;
        p.target = target;
        p.pType = pType;
        p.status = ProposalStatus.Active;
        p.stakeRequired = stakeAmount;
        p.startTime = startTime;
        p.endTime = endTime;
        p.quorum = quorum;

        _proposalStakes[proposalId] = stakeAmount;

        emit ProposalCreated(proposalId, msg.sender, pType, stakeAmount);
    }

    /*//////////////////////////////////////////////////////////////
                            投票功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IDAOVoting
     * @dev 投票权重基于调用者在 ResourceEconomy 中的质押数量 × 信誉系数。
     *      投票期必须处于 Active 状态且在时间窗口内。
     */
    function castVote(uint256 proposalId, VoteOption option)
        external
        override
        proposalExists(proposalId)
        nonReentrant
    {
        Proposal storage p = _proposals[proposalId];

        // 检查提案状态
        if (p.status != ProposalStatus.Active) revert VotingNotActive(proposalId, p.status);
        if (block.timestamp < p.startTime) revert VotingPeriodNotStarted(proposalId, p.startTime);
        if (block.timestamp > p.endTime) revert VotingPeriodEnded(proposalId, p.endTime);
        if (_hasVoted[proposalId][msg.sender]) revert AlreadyVoted(proposalId, msg.sender);

        // 计算投票权重
        uint256 weight = computeVotingWeight(msg.sender);
        if (weight == 0) revert QuorumNotReached(proposalId, 0, 1); // 无权重视为未达最低要求

        // 记录投票
        _hasVoted[proposalId][msg.sender] = true;
        _votes[proposalId][msg.sender] = Vote({
            voter: msg.sender,
            option: option,
            weight: weight,
            timestamp: block.timestamp
        });

        // 累计票数
        if (option == VoteOption.For) {
            p.forVotes += weight;
        } else if (option == VoteOption.Against) {
            p.againstVotes += weight;
        } else {
            p.abstainVotes += weight;
        }

        emit VoteCast(proposalId, msg.sender, option, weight);
    }

    /*//////////////////////////////////////////////////////////////
                            提案执行
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IDAOVoting
     * @dev 执行条件：状态为 Active 且投票期已结束，赞成票 > 反对票，且总票数 >= quorum。
     *      执行成功后状态变为 Executed；失败则变为 Defeated。
     */
    function executeProposal(uint256 proposalId)
        external
        override
        proposalExists(proposalId)
        nonReentrant
    {
        Proposal storage p = _proposals[proposalId];

        if (p.status != ProposalStatus.Active) revert ExecutionConditionsNotMet(proposalId, p.status);
        if (block.timestamp <= p.endTime) revert VotingPeriodNotStarted(proposalId, p.endTime); // 尚未结束

        uint256 totalVotes = p.forVotes + p.againstVotes + p.abstainVotes;

        // 检查通过条件
        bool passed = (p.forVotes > p.againstVotes) && (totalVotes >= p.quorum);

        if (passed) {
            p.status = ProposalStatus.Succeeded;

            // 执行链上操作（若有目标合约）
            bool execResult = true;
            if (p.target != address(0) && p.callData.length > 0) {
                (execResult, ) = p.target.call(p.callData);
            }

            if (execResult) {
                p.status = ProposalStatus.Executed;
                p.executedAt = block.timestamp;
                _executed[proposalId] = true;

                // 返还提案质押
                _returnProposalStake(proposalId);

                emit ProposalExecuted(proposalId, msg.sender, true);
            } else {
                // 执行失败，保持 Succeeded 状态等待重新执行
                emit ProposalExecuted(proposalId, msg.sender, false);
            }
        } else {
            p.status = ProposalStatus.Defeated;

            string memory reason;
            if (totalVotes < p.quorum) {
                reason = "Quorum not reached";
            } else {
                reason = "Majority against";
            }

            // 未通过也返还质押（可根据治理规则调整）
            _returnProposalStake(proposalId);

            emit ProposalRejected(proposalId, p.forVotes, p.againstVotes, reason);
        }
    }

    /**
     * @inheritdoc IDAOVoting
     * @dev 仅提案创建者可取消自己处于 Active 或 Pending 状态的提案。
     */
    function cancelProposal(uint256 proposalId)
        external
        override
        proposalExists(proposalId)
        nonReentrant
    {
        Proposal storage p = _proposals[proposalId];
        if (p.proposer != msg.sender && msg.sender != owner()) {
            revert("Unauthorized: not proposer or owner");
        }
        if (p.status != ProposalStatus.Active && p.status != ProposalStatus.Pending) {
            revert ExecutionConditionsNotMet(proposalId, p.status);
        }

        p.status = ProposalStatus.Canceled;

        // 返还质押
        _returnProposalStake(proposalId);
    }

    /*//////////////////////////////////////////////////////////////
                            查询功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IDAOVoting
     */
    function getProposal(uint256 proposalId)
        external
        view
        override
        proposalExists(proposalId)
        returns (Proposal memory)
    {
        return _proposals[proposalId];
    }

    /**
     * @inheritdoc IDAOVoting
     */
    function getVote(uint256 proposalId, address voter)
        external
        view
        override
        proposalExists(proposalId)
        returns (Vote memory)
    {
        return _votes[proposalId][voter];
    }

    /**
     * @inheritdoc IDAOVoting
     * @dev 权重计算公式：sum(质押数量 across all ResourceTypes) * 信誉系数 / 10000
     *      若设置了信誉合约，则调用外部合约获取信誉；否则使用内部 mapping。
     */
    function computeVotingWeight(address voter) public view override returns (uint256 weight) {
        // 统计用户在所有资源类型上的质押总量
        uint256 totalStaked = 0;
        for (uint256 i = 0; i < 4; i++) {
            (uint256 stakedAmount,,) = resourceEconomy.stakeInfo(voter, IResourceEconomy.ResourceType(i));
            totalStaked += stakedAmount;
        }

        // 获取信誉系数
        uint256 reputation = DEFAULT_REPUTATION;
        if (reputationContract != address(0)) {
            // 调用外部信誉合约（假设接口为 getReputation(address) returns (uint256)）
            (bool success, bytes memory data) = reputationContract.staticcall(
                abi.encodeWithSignature("getReputation(address)", voter)
            );
            if (success && data.length >= 32) {
                reputation = abi.decode(data, (uint256));
            }
        } else {
            uint256 internalScore = reputationScores[voter];
            if (internalScore > 0) {
                reputation = internalScore;
            }
        }

        // 计算加权权重
        weight = (totalStaked * reputation) / BASIS_POINTS;
    }

    /**
     * @notice 检查指定用户是否已对某提案投票
     */
    function hasVoted(uint256 proposalId, address voter) external view returns (bool) {
        return _hasVoted[proposalId][voter];
    }

    /*//////////////////////////////////////////////////////////////
                            内部工具函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 计算法定票数
     * @dev 简化实现：基于协议中 GPU_HOUR 类型的总质押量乘以 quorum 比例。
     *      实际生产中可能需要更复杂的总流通量统计。
     */
    function _computeQuorum(IResourceEconomy.ResourceType rType) internal view returns (uint256) {
        // 由于无法直接获取总质押量，这里使用一个基于 proposalStake 的简化 quorum
        // 实际应通过 resourceEconomy 查询全局总质押量或设置固定阈值
        // 此处返回一个象征性值：100 GPU_HOUR
        return 100 * 1e18; // 假设 1 GPU_HOUR = 1e18 精度
    }

    /**
     * @notice 返还提案质押给创建者
     */
    function _returnProposalStake(uint256 proposalId) internal {
        uint256 stake = _proposalStakes[proposalId];
        if (stake == 0) return;

        Proposal storage p = _proposals[proposalId];
        _proposalStakes[proposalId] = 0;

        IResourceEconomy.ResourceType stakeResource = IResourceEconomy.ResourceType.GPU_HOUR;
        (bool success, ) = address(resourceEconomy).call(
            abi.encodeWithSignature(
                "protocolTransfer(address,address,uint8,uint256,string)",
                address(this),
                p.proposer,
                uint256(stakeResource),
                stake,
                "proposal stake return"
            )
        );
        require(success, "Stake return failed");
    }
}
