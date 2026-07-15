// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IResourceEconomy} from "./IResourceEconomy.sol";

/**
 * @title ITalentContract
 * @notice 人才智能合约执行接口 —— DAO Talent Mesh 协议雇佣合约层
 * @dev 定义需求方与技能方之间的智能雇佣合约标准，支持里程碑管理与双轨薪资结算。
 */
interface ITalentContract {

    /*//////////////////////////////////////////////////////////////
                                枚举定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 合同整体状态
     */
    enum ContractStatus {
        Draft,          // 草稿/待双方确认
        Active,         // 生效中
        Paused,         // 暂停
        Completed,      // 已完成
        Arbitration,    // 仲裁中
        Terminated      // 已终止
    }

    /**
     * @notice 里程碑状态
     */
    enum MilestoneStatus {
        Pending,        // 待开始
        InProgress,     // 进行中
        Submitted,      // 已提交验收
        Approved,       // 已通过
        Rejected,       // 已驳回
        Disputed        // 争议中
    }

    /**
     * @notice 支付轨道类型
     * @dev 双轨制：法币轨道（链下结算凭证）+ 算力资源轨道（链上结算）
     */
    enum PaymentRail {
        Fiat,           // 法币轨道（以 wei 为最小单位记账，链下法币结算）
        Resource        // 算力资源轨道（协议内资源点数）
    }

    /*//////////////////////////////////////////////////////////////
                                结构定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 里程碑定义
     */
    struct Milestone {
        uint256 id;                     // 里程碑编号
        string title;                   // 标题
        string description;             // 描述
        uint256 deadline;               // 截止时间
        uint256 fiatAmount;             // 法币轨道金额（wei 计价）
        IResourceEconomy.ResourceType resourceType; // 资源类型
        uint256 resourceAmount;         // 资源轨道数量
        MilestoneStatus status;         // 状态
        uint256 completedAt;            // 完成时间
        string deliverableURI;          // 交付物链接
    }

    /**
     * @notice 支付记录
     */
    struct Payment {
        uint256 milestoneId;            // 关联里程碑
        PaymentRail rail;               // 支付轨道
        uint256 amount;                 // 金额
        uint256 releasedAt;             // 发放时间
        address releasedBy;             // 发放人
    }

    /*//////////////////////////////////////////////////////////////
                                事件定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 合同创建事件
     * @param contractId 合同唯一标识
     * @param employer 需求方地址
     * @param talent 技能方地址
     * @param totalFiat 法币轨道总额
     * @param totalResource 资源轨道总额
     */
    event ContractCreated(
        bytes32 indexed contractId,
        address indexed employer,
        address indexed talent,
        uint256 totalFiat,
        uint256 totalResource
    );

    /**
     * @notice 里程碑完成事件
     * @param contractId 合同标识
     * @param milestoneId 里程碑编号
     * @param approvedBy 验收方
     */
    event MilestoneCompleted(
        bytes32 indexed contractId,
        uint256 indexed milestoneId,
        address approvedBy
    );

    /**
     * @notice 薪资发放事件
     * @param contractId 合同标识
     * @param milestoneId 里程碑编号
     * @param rail 支付轨道
     * @param amount 金额
     * @param talent 收款方
     */
    event PaymentReleased(
        bytes32 indexed contractId,
        uint256 indexed milestoneId,
        PaymentRail rail,
        uint256 amount,
        address indexed talent
    );

    /**
     * @notice 仲裁触发事件
     * @param contractId 合同标识
     * @param triggeredBy 触发方
     * @param reason 仲裁原因
     * @param arbitrator 指定仲裁员/DAO 投票池
     */
    event ArbitrationTriggered(
        bytes32 indexed contractId,
        address triggeredBy,
        string reason,
        address arbitrator
    );

    /*//////////////////////////////////////////////////////////////
                                错误定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 合同不存在
    error ContractNotFound(bytes32 contractId);
    /// @notice 里程碑不存在
    error MilestoneNotFound(uint256 milestoneId);
    /// @notice 无效状态转换
    error InvalidStatusTransition(ContractStatus current, ContractStatus next);
    /// @notice 未达到结算条件
    error SettlementNotReady(bytes32 contractId, uint256 milestoneId);
    /// @notice 重复支付
    error AlreadyPaid(bytes32 contractId, uint256 milestoneId, PaymentRail rail);
    /// @notice 非合同参与方
    error NotParty(address caller);
    /// @notice 质押不足
    error InsufficientStake(address party, uint256 required);

    /*//////////////////////////////////////////////////////////////
                                外部函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 创建智能雇佣合同
     * @param contractId 合同唯一标识（链下生成哈希）
     * @param talent 技能方地址
     * @param milestones 里程碑数组
     * @param employerStake 需求方质押资源数（用于保障支付）
     * @param talentStake 技能方质押资源数（用于保障交付）
     * @param resourceType 质押资源类型
     */
    function createContract(
        bytes32 contractId,
        address talent,
        Milestone[] calldata milestones,
        uint256 employerStake,
        uint256 talentStake,
        IResourceEconomy.ResourceType resourceType
    ) external;

    /**
     * @notice 提交里程碑交付物
     * @param contractId 合同标识
     * @param milestoneId 里程碑编号
     * @param deliverableURI 交付物链接
     */
    function submitDeliverable(bytes32 contractId, uint256 milestoneId, string calldata deliverableURI) external;

    /**
     * @notice 验收里程碑（需求方调用）
     * @param contractId 合同标识
     * @param milestoneId 里程碑编号
     * @param approved 是否通过
     */
    function reviewMilestone(bytes32 contractId, uint256 milestoneId, bool approved) external;

    /**
     * @notice 释放里程碑薪资（自动或手动结算）
     * @param contractId 合同标识
     * @param milestoneId 里程碑编号
     * @param rail 支付轨道
     */
    function releasePayment(bytes32 contractId, uint256 milestoneId, PaymentRail rail) external;

    /**
     * @notice 触发仲裁
     * @param contractId 合同标识
     * @param reason 仲裁原因
     */
    function triggerArbitration(bytes32 contractId, string calldata reason) external;

    /**
     * @notice 仲裁裁决执行
     * @param contractId 合同标识
     * @param milestoneId 关联里程碑编号（若为整体裁决则传 0）
     * @param employerShare 需求方分得比例（基点 10000）
     * @param talentShare 技能方分得比例（基点 10000）
     */
    function executeArbitration(
        bytes32 contractId,
        uint256 milestoneId,
        uint256 employerShare,
        uint256 talentShare
    ) external;

    /**
     * @notice 自动结算检查（可由keeper调用）
     * @param contractId 合同标识
     * @param milestoneId 里程碑编号
     * @return ready 是否满足自动结算条件
     */
    function checkAutoSettlement(bytes32 contractId, uint256 milestoneId) external view returns (bool ready);

    /**
     * @notice 查询合同详情
     */
    function getContract(bytes32 contractId)
        external
        view
        returns (
            address employer,
            address talent,
            ContractStatus status,
            uint256 createdAt,
            uint256 milestoneCount,
            uint256 employerStake,
            uint256 talentStake,
            IResourceEconomy.ResourceType stakeResourceType
        );

    /**
     * @notice 查询里程碑详情
     */
    function getMilestone(bytes32 contractId, uint256 milestoneId)
        external
        view
        returns (Milestone memory);
}
