// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IReputationBank
 * @notice 信誉银行接口定义
 * @dev 定义信誉分计算、等级管理、Slash 及评估者准入的核心接口
 */
interface IReputationBank {
    /*//////////////////////////////////////////////////////////////
                                枚举定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 信誉等级枚举
    enum ReputationTier {
        S,  // 卓越
        A,  // 优秀
        B,  // 良好
        C,  // 一般
        D   // 待改进
    }

    /*//////////////////////////////////////////////////////////////
                                数据结构
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 信誉记录结构体
     * @param contractScore 合同履约分（0-10000，万分制）
     * @param endorsementScore 背书得分（0-10000）
     * @param disputeScore 争议得分（0-10000）
     * @param totalScore 综合信誉总分（0-10000）
     * @param tier 当前信誉等级
     * @param slashCount 累计 Slash 次数
     * @param lastUpdateTime 上次更新时间
     * @param lastSlashTime 上次 Slash 时间
     */
    struct Reputation {
        uint256 contractScore;     // 合同履约分
        uint256 endorsementScore;  // 背书得分
        uint256 disputeScore;      // 争议得分
        uint256 totalScore;        // 综合信誉总分
        ReputationTier tier;       // 当前信誉等级
        uint256 slashCount;        // 累计 Slash 次数
        uint256 lastUpdateTime;    // 上次更新时间
        uint256 lastSlashTime;     // 上次 Slash 时间
    }

    /**
     * @notice Slash 记录结构体
     * @param timestamp Slash 时间
     * @param amount 惩罚金额/分值
     * @param reason 惩罚原因
     * @param appliedBy 执行者地址
     */
    struct SlashRecord {
        uint256 timestamp;    // Slash 时间
        uint256 amount;       // 惩罚分值
        string reason;        // 惩罚原因
        address appliedBy;    // 执行者
    }

    /*//////////////////////////////////////////////////////////////
                                事件定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 信誉已更新
    event ReputationUpdated(
        address indexed target,
        uint256 oldScore,
        uint256 newScore,
        ReputationTier newTier
    );

    /// @notice Slash 已应用
    event SlashApplied(
        address indexed target,
        uint256 amount,
        string reason,
        address indexed appliedBy
    );

    /// @notice 评估者已批准
    event EvaluatorApproved(
        address indexed evaluator,
        address indexed approvedBy
    );

    /// @notice 评估者已撤销
    event EvaluatorRevoked(
        address indexed evaluator,
        address indexed revokedBy
    );

    /*//////////////////////////////////////////////////////////////
                                自定义错误
    //////////////////////////////////////////////////////////////*/

    /// @notice 非授权评估者
    error NotApprovedEvaluator(address caller);

    /// @notice 信誉记录不存在
    error ReputationNotFound(address target);

    /// @notice 分数超出有效范围
    error ScoreOutOfRange(uint256 provided);

    /// @notice Slash 冷却中
    error SlashCooldownActive(address target, uint256 remainingTime);

    /// @notice 已是评估者
    error AlreadyEvaluator(address evaluator);

    /// @notice 非评估者
    error NotEvaluator(address evaluator);

    /// @notice 无法恢复信誉
    error RecoveryNotAllowed(address target);

    /// @notice 计算权重总和无效
    error InvalidWeights();

    /*//////////////////////////////////////////////////////////////
                                核心函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 更新信誉分
     * @param target 目标用户地址
     * @param contractScore 合同履约分（0-10000）
     * @param endorsementScore 背书得分（0-10000）
     * @param disputeScore 争议得分（0-10000）
     */
    function updateReputation(
        address target,
        uint256 contractScore,
        uint256 endorsementScore,
        uint256 disputeScore
    ) external;

    /**
     * @notice 对目标用户应用 Slash
     * @param target 目标用户地址
     * @param amount 惩罚分值
     * @param reason 惩罚原因
     */
    function applySlash(
        address target,
        uint256 amount,
        string calldata reason
    ) external;

    /**
     * @notice 恢复信誉分（时间衰减机制）
     * @param target 目标用户地址
     */
    function recoverReputation(address target) external;

    /**
     * @notice 批准评估者
     * @param evaluator 评估者地址
     */
    function approveEvaluator(address evaluator) external;

    /**
     * @notice 撤销评估者资格
     * @param evaluator 评估者地址
     */
    function revokeEvaluator(address evaluator) external;

    /**
     * @notice 获取用户信誉分详情
     * @param target 目标用户地址
     * @return 信誉记录
     */
    function getReputationScore(address target) external view returns (Reputation memory);

    /**
     * @notice 获取用户信誉等级
     * @param target 目标用户地址
     * @return 信誉等级
     */
    function getReputationTier(address target) external view returns (ReputationTier);

    /**
     * @notice 获取用户的 Slash 记录
     * @param target 目标用户地址
     * @return Slash 记录数组
     */
    function getSlashRecords(address target) external view returns (SlashRecord[] memory);

    /**
     * @notice 检查地址是否为已批准评估者
     * @param evaluator 待检查地址
     * @return 是否为已批准评估者
     */
    function isApprovedEvaluator(address evaluator) external view returns (bool);
}
