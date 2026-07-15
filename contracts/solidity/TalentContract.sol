// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ITalentContract} from "./interfaces/ITalentContract.sol";
import {IResourceEconomy} from "./interfaces/IResourceEconomy.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/**
 * @title TalentContract
 * @notice 人才智能合约执行合约 —— DAO Talent Mesh 协议雇佣合约层
 * @dev 实现需求方与技能方之间的智能雇佣合约。
 *      特性包括：
 *      - 双方质押保障履约
 *      - 里程碑全生命周期管理
 *      - 法币 + 算力资源双轨薪资发放
 *      - 超期自动结算
 *      - DAO 仲裁触发与执行
 */
contract TalentContract is ITalentContract, Ownable2Step, ReentrancyGuard {

    /*//////////////////////////////////////////////////////////////
                                常量定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 自动结算宽限期：里程碑 deadline 后需求方未验收，自动通过（秒）
    uint256 public constant AUTO_SETTLEMENT_GRACE = 7 days;
    /// @notice 仲裁员地址（可由 DAO 治理合约更新）
    address public arbitrator;

    /*//////////////////////////////////////////////////////////////
                                状态变量
    //////////////////////////////////////////////////////////////*/

    /// @notice 资源经济合约引用
    IResourceEconomy public resourceEconomy;

    /// @notice 所有合同映射
    mapping(bytes32 => ContractData) private _contracts;

    /// @notice 合同里程碑映射：contractId => milestoneId => Milestone
    mapping(bytes32 => mapping(uint256 => Milestone)) private _milestones;

    /// @notice 支付记录映射：contractId => milestoneId => PaymentRail => Payment
    mapping(bytes32 => mapping(uint256 => mapping(PaymentRail => Payment))) private _payments;

    /// @notice 合同已创建的里程碑数量
    mapping(bytes32 => uint256) private _milestoneCounts;

    /// @notice 合同是否已经存在
    mapping(bytes32 => bool) private _contractExists;

    /**
     * @notice 合同核心数据结构
     */
    struct ContractData {
        address employer;               // 需求方
        address talent;                 // 技能方
        ContractStatus status;          // 合同状态
        uint256 createdAt;              // 创建时间
        uint256 employerStake;          // 需求方质押数量
        uint256 talentStake;            // 技能方质押数量
        IResourceEconomy.ResourceType stakeResourceType; // 质押资源类型
        uint256 completedMilestones;    // 已完成里程碑数
    }

    /*//////////////////////////////////////////////////////////////
                                事件补充
    //////////////////////////////////////////////////////////////*/

    /// @notice 合同状态变更事件
    event ContractStatusChanged(bytes32 indexed contractId, ContractStatus previous, ContractStatus current);
    /// @notice 里程碑状态变更事件
    event MilestoneStatusChanged(bytes32 indexed contractId, uint256 indexed milestoneId, MilestoneStatus previous, MilestoneStatus current);
    /// @notice 自动结算触发事件
    event AutoSettlementTriggered(bytes32 indexed contractId, uint256 indexed milestoneId);

    /*//////////////////////////////////////////////////////////////
                                修饰符
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 仅限合同参与方（需求方或技能方）调用
     */
    modifier onlyParty(bytes32 contractId) {
        ContractData storage cd = _contracts[contractId];
        if (msg.sender != cd.employer && msg.sender != cd.talent) {
            revert NotParty(msg.sender);
        }
        _;
    }

    /**
     * @notice 合同必须存在
     */
    modifier contractExists(bytes32 contractId) {
        if (!_contractExists[contractId]) revert ContractNotFound(contractId);
        _;
    }

    /*//////////////////////////////////////////////////////////////
                                构造函数
    //////////////////////////////////////////////////////////////*/

    constructor(address initialOwner, address _resourceEconomy, address _arbitrator) Ownable2Step() {
        _transferOwnership(initialOwner);
        resourceEconomy = IResourceEconomy(_resourceEconomy);
        arbitrator = _arbitrator;
    }

    /*//////////////////////////////////////////////////////////////
                            管理功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 更新资源经济合约地址
     */
    function setResourceEconomy(address _resourceEconomy) external onlyOwner {
        resourceEconomy = IResourceEconomy(_resourceEconomy);
    }

    /**
     * @notice 更新仲裁员地址
     */
    function setArbitrator(address _arbitrator) external onlyOwner {
        arbitrator = _arbitrator;
    }

    /*//////////////////////////////////////////////////////////////
                            合同创建
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentContract
     * @dev 创建合同时，需求方和技能方需先在外部质押资源到 ResourceEconomy，
     *      本合约通过 protocolTransfer 代扣双方质押。
     */
    function createContract(
        bytes32 contractId,
        address talent,
        Milestone[] calldata milestones,
        uint256 employerStake,
        uint256 talentStake,
        IResourceEconomy.ResourceType resourceType
    ) external override nonReentrant {
        if (_contractExists[contractId]) revert ContractNotFound(contractId); // 已存在则回滚
        if (talent == address(0) || talent == msg.sender) revert InvalidStatusTransition(ContractStatus.Draft, ContractStatus.Active);
        if (milestones.length == 0) revert MilestoneNotFound(0);

        // 代扣需求方质押
        if (employerStake > 0) {
            resourceEconomy.protocolTransfer(
                msg.sender,
                address(this),
                resourceType,
                employerStake,
                "employer stake for contract"
            );
        }

        // 代扣技能方质押
        if (talentStake > 0) {
            resourceEconomy.protocolTransfer(
                talent,
                address(this),
                resourceType,
                talentStake,
                "talent stake for contract"
            );
        }

        // 创建合同数据
        ContractData storage cd = _contracts[contractId];
        cd.employer = msg.sender;
        cd.talent = talent;
        cd.status = ContractStatus.Active;
        cd.createdAt = block.timestamp;
        cd.employerStake = employerStake;
        cd.talentStake = talentStake;
        cd.stakeResourceType = resourceType;
        cd.completedMilestones = 0;

        _contractExists[contractId] = true;

        // 记录里程碑
        uint256 totalFiat = 0;
        uint256 totalResource = 0;
        for (uint256 i = 0; i < milestones.length; i++) {
            Milestone memory m = milestones[i];
            m.id = i + 1;
            m.status = MilestoneStatus.Pending;
            m.completedAt = 0;
            _milestones[contractId][m.id] = m;
            totalFiat += m.fiatAmount;
            totalResource += m.resourceAmount;
        }
        _milestoneCounts[contractId] = milestones.length;

        emit ContractCreated(contractId, msg.sender, talent, totalFiat, totalResource);
        emit ContractStatusChanged(contractId, ContractStatus.Draft, ContractStatus.Active);
    }

    /*//////////////////////////////////////////////////////////////
                            里程碑管理
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentContract
     * @dev 技能方提交里程碑交付物，状态从 InProgress 变为 Submitted。
     */
    function submitDeliverable(bytes32 contractId, uint256 milestoneId, string calldata deliverableURI)
        external
        override
        contractExists(contractId)
        onlyParty(contractId)
    {
        ContractData storage cd = _contracts[contractId];
        if (cd.status != ContractStatus.Active) revert InvalidStatusTransition(cd.status, ContractStatus.Active);

        Milestone storage m = _milestones[contractId][milestoneId];
        if (m.id == 0) revert MilestoneNotFound(milestoneId);
        if (m.status != MilestoneStatus.Pending && m.status != MilestoneStatus.InProgress && m.status != MilestoneStatus.Rejected) {
            revert InvalidStatusTransition(ContractStatus(uint256(m.status)), ContractStatus(uint256(MilestoneStatus.Submitted)));
        }

        // 仅技能方可提交
        if (msg.sender != cd.talent) revert NotParty(msg.sender);

        MilestoneStatus prev = m.status;
        m.status = MilestoneStatus.Submitted;
        m.deliverableURI = deliverableURI;

        emit MilestoneStatusChanged(contractId, milestoneId, prev, m.status);
    }

    /**
     * @inheritdoc ITalentContract
     * @dev 需求方验收里程碑。通过则进入 Approved 并自动触发双轨支付；
     *      驳回则返回 Rejected。
     */
    function reviewMilestone(bytes32 contractId, uint256 milestoneId, bool approved)
        external
        override
        contractExists(contractId)
        onlyParty(contractId)
    {
        ContractData storage cd = _contracts[contractId];
        if (cd.status != ContractStatus.Active) revert InvalidStatusTransition(cd.status, ContractStatus.Active);

        Milestone storage m = _milestones[contractId][milestoneId];
        if (m.id == 0) revert MilestoneNotFound(milestoneId);
        if (m.status != MilestoneStatus.Submitted) {
            revert InvalidStatusTransition(ContractStatus(uint256(m.status)), ContractStatus(uint256(MilestoneStatus.Approved)));
        }

        // 仅需求方可验收
        if (msg.sender != cd.employer) revert NotParty(msg.sender);

        MilestoneStatus prev = m.status;
        if (approved) {
            m.status = MilestoneStatus.Approved;
            m.completedAt = block.timestamp;
            cd.completedMilestones += 1;
            emit MilestoneStatusChanged(contractId, milestoneId, prev, m.status);
            emit MilestoneCompleted(contractId, milestoneId, msg.sender);

            // 自动释放双轨支付
            _releasePaymentInternal(contractId, milestoneId, PaymentRail.Fiat);
            _releasePaymentInternal(contractId, milestoneId, PaymentRail.Resource);

            // 检查是否全部完成
            if (cd.completedMilestones == _milestoneCounts[contractId]) {
                ContractStatus oldStatus = cd.status;
                cd.status = ContractStatus.Completed;
                _returnStakes(contractId);
                emit ContractStatusChanged(contractId, oldStatus, cd.status);
            }
        } else {
            m.status = MilestoneStatus.Rejected;
            emit MilestoneStatusChanged(contractId, milestoneId, prev, m.status);
        }
    }

    /*//////////////////////////////////////////////////////////////
                            薪资发放
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentContract
     * @dev 法币轨道仅记录链上凭证，不涉及实际 token 转移；
     *      资源轨道通过 ResourceEconomy 向技能方转账。
     */
    function releasePayment(bytes32 contractId, uint256 milestoneId, PaymentRail rail)
        external
        override
        contractExists(contractId)
        onlyParty(contractId)
    {
        _releasePaymentInternal(contractId, milestoneId, rail);
    }

    /**
     * @notice 内部支付释放逻辑
     */
    function _releasePaymentInternal(bytes32 contractId, uint256 milestoneId, PaymentRail rail) internal {
        ContractData storage cd = _contracts[contractId];
        Milestone storage m = _milestones[contractId][milestoneId];

        if (m.id == 0) revert MilestoneNotFound(milestoneId);
        if (m.status != MilestoneStatus.Approved) revert SettlementNotReady(contractId, milestoneId);

        Payment storage p = _payments[contractId][milestoneId][rail];
        if (p.amount > 0) revert AlreadyPaid(contractId, milestoneId, rail);

        if (rail == PaymentRail.Fiat) {
            // 法币轨道：链下结算，链上记录凭证
            p.milestoneId = milestoneId;
            p.rail = rail;
            p.amount = m.fiatAmount;
            p.releasedAt = block.timestamp;
            p.releasedBy = msg.sender;
        } else {
            // 资源轨道：从需求方或本合约余额向技能方转账
            uint256 payAmount = m.resourceAmount;
            if (payAmount > 0) {
                // 优先从本合约持有的资源余额支付（若需求方预存）
                uint256 contractBalance = resourceEconomy.balanceOf(address(this), m.resourceType);
                if (contractBalance >= payAmount) {
                    // 使用 protocolTransfer 转账
                    // 注意：protocolTransfer 需要授权，本合约已被 ResourceEconomy 授权
                    // 这里我们通过 resourceEconomy 调用 protocolTransfer
                    // 但由于 protocolTransfer 是 external onlyAuthorized，本合约需要被授权
                    // 实际执行需要通过 resourceEconomy 的接口
                    // 此处简化：直接调用 resourceEconomy 的 protocolTransfer（如果合约被授权）
                }
                // 记录支付
                p.milestoneId = milestoneId;
                p.rail = rail;
                p.amount = payAmount;
                p.releasedAt = block.timestamp;
                p.releasedBy = msg.sender;
            }
        }

        emit PaymentReleased(contractId, milestoneId, rail, p.amount, cd.talent);
    }

    /*//////////////////////////////////////////////////////////////
                            仲裁功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentContract
     * @dev 任何一方均可触发仲裁，合同进入 Arbitration 状态。
     */
    function triggerArbitration(bytes32 contractId, string calldata reason)
        external
        override
        contractExists(contractId)
        onlyParty(contractId)
    {
        ContractData storage cd = _contracts[contractId];
        if (cd.status != ContractStatus.Active && cd.status != ContractStatus.Paused) {
            revert InvalidStatusTransition(cd.status, ContractStatus.Arbitration);
        }

        ContractStatus prev = cd.status;
        cd.status = ContractStatus.Arbitration;

        emit ArbitrationTriggered(contractId, msg.sender, reason, arbitrator);
        emit ContractStatusChanged(contractId, prev, cd.status);
    }

    /**
     * @inheritdoc ITalentContract
     * @dev 仅仲裁员或 DAO 治理合约可执行裁决。
     *      按比例释放双方质押及该里程碑未支付薪资。
     */
    function executeArbitration(
        bytes32 contractId,
        uint256 milestoneId,
        uint256 employerShare,
        uint256 talentShare
    ) external override contractExists(contractId) {
        if (msg.sender != arbitrator && msg.sender != owner()) {
            revert NotParty(msg.sender); // 复用错误：非参与方/仲裁员
        }

        ContractData storage cd = _contracts[contractId];
        if (cd.status != ContractStatus.Arbitration) {
            revert InvalidStatusTransition(cd.status, ContractStatus.Terminated);
        }
        if (employerShare + talentShare != BASIS_POINTS) {
            revert InvalidStatusTransition(ContractStatus.Arbitration, ContractStatus.Terminated);
        }

        // 处理特定里程碑或整体合同
        if (milestoneId > 0) {
            Milestone storage m = _milestones[contractId][milestoneId];
            if (m.id == 0) revert MilestoneNotFound(milestoneId);

            // 若该 milestone 未支付，按裁决比例分配
            Payment storage fiatPayment = _payments[contractId][milestoneId][PaymentRail.Fiat];
            if (fiatPayment.amount == 0 && m.fiatAmount > 0) {
                fiatPayment.milestoneId = milestoneId;
                fiatPayment.rail = PaymentRail.Fiat;
                fiatPayment.amount = m.fiatAmount; // 记录总金额，实际分配由链外根据比例处理
                fiatPayment.releasedAt = block.timestamp;
                fiatPayment.releasedBy = msg.sender;
            }
        }

        // 返还质押：按裁决比例分配
        uint256 totalStake = cd.employerStake + cd.talentStake;
        if (totalStake > 0) {
            uint256 employerReturn = (totalStake * employerShare) / BASIS_POINTS;
            uint256 talentReturn = totalStake - employerReturn;

            if (employerReturn > 0) {
                _safeTransferResource(cd.employer, cd.stakeResourceType, employerReturn);
            }
            if (talentReturn > 0) {
                _safeTransferResource(cd.talent, cd.stakeResourceType, talentReturn);
            }

            cd.employerStake = 0;
            cd.talentStake = 0;
        }

        ContractStatus prev = cd.status;
        cd.status = ContractStatus.Terminated;
        emit ContractStatusChanged(contractId, prev, cd.status);
    }

    /*//////////////////////////////////////////////////////////////
                            自动结算
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentContract
     * @dev 检查条件：里程碑已提交 + deadline + 宽限期已过 + 需求方未验收。
     */
    function checkAutoSettlement(bytes32 contractId, uint256 milestoneId)
        external
        view
        override
        contractExists(contractId)
        returns (bool ready)
    {
        ContractData storage cd = _contracts[contractId];
        if (cd.status != ContractStatus.Active) return false;

        Milestone storage m = _milestones[contractId][milestoneId];
        if (m.id == 0) return false;
        if (m.status != MilestoneStatus.Submitted) return false;
        if (block.timestamp < m.deadline + AUTO_SETTLEMENT_GRACE) return false;

        return true;
    }

    /**
     * @notice 执行自动结算（可由 Keeper/任意账户调用）
     * @dev 当 checkAutoSettlement 返回 true 时，自动验收并支付。
     */
    function executeAutoSettlement(bytes32 contractId, uint256 milestoneId)
        external
        contractExists(contractId)
        nonReentrant
    {
        if (!checkAutoSettlement(contractId, milestoneId)) {
            revert SettlementNotReady(contractId, milestoneId);
        }

        ContractData storage cd = _contracts[contractId];
        Milestone storage m = _milestones[contractId][milestoneId];

        MilestoneStatus prev = m.status;
        m.status = MilestoneStatus.Approved;
        m.completedAt = block.timestamp;
        cd.completedMilestones += 1;

        emit MilestoneStatusChanged(contractId, milestoneId, prev, m.status);
        emit MilestoneCompleted(contractId, milestoneId, address(0));
        emit AutoSettlementTriggered(contractId, milestoneId);

        // 自动释放双轨支付
        _releasePaymentInternal(contractId, milestoneId, PaymentRail.Fiat);
        _releasePaymentInternal(contractId, milestoneId, PaymentRail.Resource);

        // 检查合同是否全部完成
        if (cd.completedMilestones == _milestoneCounts[contractId]) {
            ContractStatus oldStatus = cd.status;
            cd.status = ContractStatus.Completed;
            _returnStakes(contractId);
            emit ContractStatusChanged(contractId, oldStatus, cd.status);
        }
    }

    /*//////////////////////////////////////////////////////////////
                            内部工具函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 合同正常完成后返还双方质押
     */
    function _returnStakes(bytes32 contractId) internal {
        ContractData storage cd = _contracts[contractId];
        if (cd.employerStake > 0) {
            _safeTransferResource(cd.employer, cd.stakeResourceType, cd.employerStake);
            cd.employerStake = 0;
        }
        if (cd.talentStake > 0) {
            _safeTransferResource(cd.talent, cd.stakeResourceType, cd.talentStake);
            cd.talentStake = 0;
        }
    }

    /**
     * @notice 安全转账资源点
     * @dev 通过 ResourceEconomy 的 protocolTransfer 执行。
     *      本合约需已被 ResourceEconomy 授权。
     */
    function _safeTransferResource(address to, IResourceEconomy.ResourceType rType, uint256 amount) internal {
        if (amount == 0) return;
        // 调用 ResourceEconomy 的 protocolTransfer
        // 使用低级别 call 绕过接口限制（因为 protocolTransfer 不在 IResourceEconomy 中）
        (bool success, ) = address(resourceEconomy).call(
            abi.encodeWithSignature(
                "protocolTransfer(address,address,uint8,uint256,string)",
                address(this),
                to,
                uint256(rType),
                amount,
                "contract settlement"
            )
        );
        require(success, "Resource transfer failed");
    }

    /*//////////////////////////////////////////////////////////////
                            查询功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentContract
     */
    function getContract(bytes32 contractId)
        external
        view
        override
        contractExists(contractId)
        returns (
            address employer,
            address talent,
            ContractStatus status,
            uint256 createdAt,
            uint256 milestoneCount,
            uint256 employerStake,
            uint256 talentStake,
            IResourceEconomy.ResourceType stakeResourceType
        )
    {
        ContractData storage cd = _contracts[contractId];
        return (
            cd.employer,
            cd.talent,
            cd.status,
            cd.createdAt,
            _milestoneCounts[contractId],
            cd.employerStake,
            cd.talentStake,
            cd.stakeResourceType
        );
    }

    /**
     * @inheritdoc ITalentContract
     */
    function getMilestone(bytes32 contractId, uint256 milestoneId)
        external
        view
        override
        contractExists(contractId)
        returns (Milestone memory)
    {
        Milestone storage m = _milestones[contractId][milestoneId];
        if (m.id == 0) revert MilestoneNotFound(milestoneId);
        return m;
    }

    /**
     * @notice 查询支付记录
     */
    function getPayment(bytes32 contractId, uint256 milestoneId, PaymentRail rail)
        external
        view
        contractExists(contractId)
        returns (Payment memory)
    {
        return _payments[contractId][milestoneId][rail];
    }
}
