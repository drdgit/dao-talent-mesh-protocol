// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IResourceEconomy} from "./IResourceEconomy.sol";

/**
 * @title IDAOVoting
 * @notice DAO 治理投票接口 —— DAO Talent Mesh 协议治理层
 * @dev 定义去中心化治理的标准接口，支持算力点质押提案与加权投票。
 */
interface IDAOVoting {

    /*//////////////////////////////////////////////////////////////
                                枚举定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 提案状态生命周期
     */
    enum ProposalStatus {
        Pending,        // 待启动（质押确认中）
        Active,         // 投票进行中
        Succeeded,      // 投票通过（等待执行）
        Defeated,       // 投票未通过
        Executed,       // 已执行
        Expired,        // 已过期
        Canceled        // 已取消
    }

    /**
     * @notice 提案类型
     */
    enum ProposalType {
        ParameterUpdate,    // 参数更新（如费率、质押门槛）
        TreasurySpend,      // 财库支出
        ProtocolUpgrade,    // 协议升级
        ArbitrationAssign,  // 仲裁员任命
        Custom              // 自定义提案
    }

    /**
     * @notice 投票选项
     */
    enum VoteOption {
        Against,    // 反对
        For,        // 赞成
        Abstain     // 弃权
    }

    /*//////////////////////////////////////////////////////////////
                                结构定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 提案结构
     */
    struct Proposal {
        uint256 id;                 // 提案编号
        address proposer;           // 提案人
        string title;               // 标题
        string description;         // 描述
        bytes callData;             // 执行 calldata
        address target;             // 执行目标合约
        ProposalType pType;         // 提案类型
        ProposalStatus status;      // 当前状态
        uint256 stakeRequired;      // 所需质押算力点
        uint256 forVotes;           // 赞成票数
        uint256 againstVotes;       // 反对票数
        uint256 abstainVotes;       // 弃权票数
        uint256 startTime;          // 投票开始时间
        uint256 endTime;            // 投票结束时间
        uint256 executedAt;         // 执行时间
        uint256 quorum;             // 最低法定票数
    }

    /**
     * @notice 投票记录
     */
    struct Vote {
        address voter;              // 投票人
        VoteOption option;          // 选项
        uint256 weight;             // 加权票数
        uint256 timestamp;          // 投票时间
    }

    /*//////////////////////////////////////////////////////////////
                                事件定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 提案创建事件
     * @param proposalId 提案编号
     * @param proposer 提案人
     * @param pType 提案类型
     * @param stake 质押算力点数量
     */
    event ProposalCreated(
        uint256 indexed proposalId,
        address indexed proposer,
        ProposalType indexed pType,
        uint256 stake
    );

    /**
     * @notice 投票 cast 事件
     * @param proposalId 提案编号
     * @param voter 投票人
     * @param option 投票选项
     * @param weight 加权票数
     */
    event VoteCast(
        uint256 indexed proposalId,
        address indexed voter,
        VoteOption option,
        uint256 weight
    );

    /**
     * @notice 提案执行事件
     * @param proposalId 提案编号
     * @param executor 执行人
     * @param result 执行结果
     */
    event ProposalExecuted(
        uint256 indexed proposalId,
        address executor,
        bool result
    );

    /**
     * @notice 提案被否决/未通过事件
     * @param proposalId 提案编号
     * @param forVotes 赞成票数
     * @param againstVotes 反对票数
     * @param reason 未通过原因
     */
    event ProposalRejected(
        uint256 indexed proposalId,
        uint256 forVotes,
        uint256 againstVotes,
        string reason
    );

    /*//////////////////////////////////////////////////////////////
                                错误定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 提案不存在
    error ProposalNotFound(uint256 proposalId);
    /// @notice 非提案活跃期
    error VotingNotActive(uint256 proposalId, ProposalStatus status);
    /// @notice 已经投过票
    error AlreadyVoted(uint256 proposalId, address voter);
    /// @notice 未达到法定票数
    error QuorumNotReached(uint256 proposalId, uint256 totalVotes, uint256 required);
    /// @notice 执行条件不满足
    error ExecutionConditionsNotMet(uint256 proposalId, ProposalStatus status);
    /// @notice 质押不足
    error InsufficientProposalStake(uint256 required, uint256 provided);
    /// @notice 投票期已结束
    error VotingPeriodEnded(uint256 proposalId, uint256 endTime);
    /// @notice 投票期未开始
    error VotingPeriodNotStarted(uint256 proposalId, uint256 startTime);
    /// @notice 无效执行目标
    error InvalidTarget(address target);

    /*//////////////////////////////////////////////////////////////
                                外部函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 创建治理提案（需质押算力点）
     * @param title 提案标题
     * @param description 提案描述
     * @param pType 提案类型
     * @param target 执行目标合约地址（可为零地址表示无链上执行）
     * @param callData 执行 calldata
     * @param stakeAmount 质押算力点数量
     * @param votingPeriod 投票期长度（秒）
     */
    function createProposal(
        string calldata title,
        string calldata description,
        ProposalType pType,
        address target,
        bytes calldata callData,
        uint256 stakeAmount,
        uint256 votingPeriod
    ) external returns (uint256 proposalId);

    /**
     * @notice 对提案进行投票
     * @param proposalId 提案编号
     * @param option 投票选项
     */
    function castVote(uint256 proposalId, VoteOption option) external;

    /**
     * @notice 执行已通过并到达执行期的提案
     * @param proposalId 提案编号
     */
    function executeProposal(uint256 proposalId) external;

    /**
     * @notice 取消自己创建的待执行提案
     * @param proposalId 提案编号
     */
    function cancelProposal(uint256 proposalId) external;

    /**
     * @notice 查询提案信息
     */
    function getProposal(uint256 proposalId) external view returns (Proposal memory);

    /**
     * @notice 查询指定用户对某提案的投票记录
     */
    function getVote(uint256 proposalId, address voter) external view returns (Vote memory);

    /**
     * @notice 计算用户投票权重（质押数量 × 信誉系数）
     * @param voter 投票人地址
     * @return weight 计算后的投票权重
     */
    function computeVotingWeight(address voter) external view returns (uint256 weight);

    /**
     * @notice 设置信誉系数来源合约
     * @param reputationContract 信誉合约地址
     */
    function setReputationContract(address reputationContract) external;

    /**
     * @notice 设置资源经济合约地址
     * @param resourceEconomy 资源经济合约地址
     */
    function setResourceEconomy(IResourceEconomy resourceEconomy) external;
}
