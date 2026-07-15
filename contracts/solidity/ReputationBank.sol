// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IReputationBank} from "./interfaces/IReputationBank.sol";

/**
 * @title ReputationBank
 * @notice 信誉银行合约
 * @dev 实现信誉分计算、等级管理、Slash 记录、信誉恢复及评估者准入管理
 */
contract ReputationBank is IReputationBank {
    /*//////////////////////////////////////////////////////////////
                                常量定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 分数精度（万分制）
    uint256 public constant SCORE_PRECISION = 10000;

    /// @notice 合同履约权重：50%
    uint256 public constant WEIGHT_CONTRACT = 50;

    /// @notice 背书得分权重：30%
    uint256 public constant WEIGHT_ENDORSEMENT = 30;

    /// @notice 争议得分权重：20%
    uint256 public constant WEIGHT_DISPUTE = 20;

    /// @notice 权重总和
    uint256 public constant TOTAL_WEIGHT = 100;

    /// @notice Slash 冷却期（30 天）
    uint256 public constant SLASH_COOLDOWN = 30 days;

    /// @notice 信誉恢复周期（90 天）
    uint256 public constant RECOVERY_PERIOD = 90 days;

    /// @notice 每次最大恢复分值
    uint256 public constant MAX_RECOVERY_AMOUNT = 500;

    /// @notice S 级阈值
    uint256 public constant TIER_S_THRESHOLD = 9000;

    /// @notice A 级阈值
    uint256 public constant TIER_A_THRESHOLD = 7500;

    /// @notice B 级阈值
    uint256 public constant TIER_B_THRESHOLD = 6000;

    /// @notice C 级阈值
    uint256 public constant TIER_C_THRESHOLD = 4000;

    /*//////////////////////////////////////////////////////////////
                                状态变量
    //////////////////////////////////////////////////////////////*/

    /// @notice 合约所有者
    address public owner;

    /// @notice 用户信誉记录映射
    mapping(address => Reputation) private _reputations;

    /// @notice 用户 Slash 记录映射
    mapping(address => SlashRecord[]) private _slashRecords;

    /// @notice 已批准评估者集合
    mapping(address => bool) public approvedEvaluators;

    /// @notice 用户是否已有信誉记录
    mapping(address => bool) public hasReputation;

    /*//////////////////////////////////////////////////////////////
                                修饰器
    //////////////////////////////////////////////////////////////*/

    /// @notice 仅所有者
    modifier onlyOwner() {
        if (msg.sender != owner) {
            revert NotApprovedEvaluator(msg.sender);
        }
        _;
    }

    /// @notice 仅已批准评估者或所有者
    modifier onlyEvaluator() {
        if (!approvedEvaluators[msg.sender] && msg.sender != owner) {
            revert NotApprovedEvaluator(msg.sender);
        }
        _;
    }

    /*//////////////////////////////////////////////////////////////
                                构造函数
    //////////////////////////////////////////////////////////////*/

    constructor() {
        owner = msg.sender;

        // 验证权重配置
        if (WEIGHT_CONTRACT + WEIGHT_ENDORSEMENT + WEIGHT_DISPUTE != TOTAL_WEIGHT) {
            revert InvalidWeights();
        }
    }

    /*//////////////////////////////////////////////////////////////
                            管理员函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 转移合约所有权
     * @param newOwner 新所有者地址
     */
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert NotApprovedEvaluator(newOwner);
        owner = newOwner;
    }

    /*//////////////////////////////////////////////////////////////
                            评估者管理函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IReputationBank
     * @notice 批准评估者（仅所有者）
     */
    function approveEvaluator(address evaluator) external override onlyOwner {
        if (approvedEvaluators[evaluator]) {
            revert AlreadyEvaluator(evaluator);
        }
        approvedEvaluators[evaluator] = true;
        emit EvaluatorApproved(evaluator, msg.sender);
    }

    /**
     * @inheritdoc IReputationBank
     * @notice 撤销评估者资格（仅所有者）
     */
    function revokeEvaluator(address evaluator) external override onlyOwner {
        if (!approvedEvaluators[evaluator]) {
            revert NotEvaluator(evaluator);
        }
        approvedEvaluators[evaluator] = false;
        emit EvaluatorRevoked(evaluator, msg.sender);
    }

    /*//////////////////////////////////////////////////////////////
                            核心功能函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IReputationBank
     * @notice 更新信誉分（合同履约50% + 背书30% + 争议20%）
     */
    function updateReputation(
        address target,
        uint256 contractScore,
        uint256 endorsementScore,
        uint256 disputeScore
    ) external override onlyEvaluator {
        // 校验分数范围（0-10000）
        if (contractScore > SCORE_PRECISION) {
            revert ScoreOutOfRange(contractScore);
        }
        if (endorsementScore > SCORE_PRECISION) {
            revert ScoreOutOfRange(endorsementScore);
        }
        if (disputeScore > SCORE_PRECISION) {
            revert ScoreOutOfRange(disputeScore);
        }

        // 计算加权总分
        uint256 totalScore = (
            contractScore * WEIGHT_CONTRACT +
            endorsementScore * WEIGHT_ENDORSEMENT +
            disputeScore * WEIGHT_DISPUTE
        ) / TOTAL_WEIGHT;

        // 获取旧记录
        uint256 oldScore = 0;
        if (hasReputation[target]) {
            oldScore = _reputations[target].totalScore;
        }

        // 更新记录
        Reputation storage r = _reputations[target];
        r.contractScore = contractScore;
        r.endorsementScore = endorsementScore;
        r.disputeScore = disputeScore;
        r.totalScore = totalScore;
        r.tier = _calculateTier(totalScore);
        r.lastUpdateTime = block.timestamp;

        if (!hasReputation[target]) {
            r.slashCount = 0;
            r.lastSlashTime = 0;
            hasReputation[target] = true;
        }

        emit ReputationUpdated(target, oldScore, totalScore, r.tier);
    }

    /**
     * @inheritdoc IReputationBank
     * @notice 对目标用户应用 Slash
     */
    function applySlash(
        address target,
        uint256 amount,
        string calldata reason
    ) external override onlyEvaluator {
        if (!hasReputation[target]) {
            revert ReputationNotFound(target);
        }

        // 检查 Slash 冷却期
        Reputation storage r = _reputations[target];
        if (r.lastSlashTime > 0 && block.timestamp < r.lastSlashTime + SLASH_COOLDOWN) {
            uint256 remaining = r.lastSlashTime + SLASH_COOLDOWN - block.timestamp;
            revert SlashCooldownActive(target, remaining);
        }

        // 记录 Slash
        r.slashCount++;
        r.lastSlashTime = block.timestamp;

        // 扣除信誉分（不低于 0）
        uint256 oldScore = r.totalScore;
        if (amount >= r.totalScore) {
            r.totalScore = 0;
        } else {
            r.totalScore -= amount;
        }

        // 更新等级
        r.tier = _calculateTier(r.totalScore);
        r.lastUpdateTime = block.timestamp;

        // 保存 Slash 记录
        _slashRecords[target].push(
            SlashRecord({
                timestamp: block.timestamp,
                amount: amount,
                reason: reason,
                appliedBy: msg.sender
            })
        );

        emit SlashApplied(target, amount, reason, msg.sender);
        emit ReputationUpdated(target, oldScore, r.totalScore, r.tier);
    }

    /**
     * @inheritdoc IReputationBank
     * @notice 恢复信誉分（基于时间衰减机制）
     */
    function recoverReputation(address target) external override {
        if (!hasReputation[target]) {
            revert ReputationNotFound(target);
        }

        Reputation storage r = _reputations[target];

        // 需要至少有过一次 Slash 才能恢复
        if (r.slashCount == 0) {
            revert RecoveryNotAllowed(target);
        }

        // 计算距离上次更新/Slash 的时间
        uint256 referenceTime = r.lastSlashTime > r.lastUpdateTime
            ? r.lastSlashTime
            : r.lastUpdateTime;

        uint256 elapsed = block.timestamp - referenceTime;
        if (elapsed < RECOVERY_PERIOD) {
            revert RecoveryNotAllowed(target);
        }

        // 计算恢复周期数
        uint256 periods = elapsed / RECOVERY_PERIOD;
        uint256 recoveryAmount = periods * MAX_RECOVERY_AMOUNT;
        if (recoveryAmount == 0) {
            revert RecoveryNotAllowed(target);
        }

        uint256 oldScore = r.totalScore;

        // 恢复分值（不超过满分）
        r.totalScore = _min(r.totalScore + recoveryAmount, SCORE_PRECISION);
        r.tier = _calculateTier(r.totalScore);
        r.lastUpdateTime = block.timestamp;

        emit ReputationUpdated(target, oldScore, r.totalScore, r.tier);
    }

    /*//////////////////////////////////////////////////////////////
                            查询函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IReputationBank
     */
    function getReputationScore(address target) external view override returns (Reputation memory) {
        if (!hasReputation[target]) {
            revert ReputationNotFound(target);
        }
        return _reputations[target];
    }

    /**
     * @inheritdoc IReputationBank
     */
    function getReputationTier(address target) external view override returns (ReputationTier) {
        if (!hasReputation[target]) {
            revert ReputationNotFound(target);
        }
        return _reputations[target].tier;
    }

    /**
     * @inheritdoc IReputationBank
     */
    function getSlashRecords(address target) external view override returns (SlashRecord[] memory) {
        return _slashRecords[target];
    }

    /**
     * @inheritdoc IReputationBank
     */
    function isApprovedEvaluator(address evaluator) external view override returns (bool) {
        return approvedEvaluators[evaluator] || evaluator == owner;
    }

    /**
     * @notice 获取用户的累计 Slash 次数
     * @param target 目标用户地址
     * @return Slash 次数
     */
    function getSlashCount(address target) external view returns (uint256) {
        if (!hasReputation[target]) {
            revert ReputationNotFound(target);
        }
        return _reputations[target].slashCount;
    }

    /**
     * @notice 计算给定分数对应的信誉等级
     * @param score 信誉分数（0-10000）
     * @return 信誉等级
     */
    function previewTier(uint256 score) external pure returns (ReputationTier) {
        return _calculateTier(score);
    }

    /**
     * @notice 预览信誉分计算结果
     * @param contractScore 合同履约分
     * @param endorsementScore 背书得分
     * @param disputeScore 争议得分
     * @return totalScore 综合总分
     * @return tier 对应等级
     */
    function previewReputation(
        uint256 contractScore,
        uint256 endorsementScore,
        uint256 disputeScore
    ) external pure returns (uint256 totalScore, ReputationTier tier) {
        totalScore = (
            contractScore * WEIGHT_CONTRACT +
            endorsementScore * WEIGHT_ENDORSEMENT +
            disputeScore * WEIGHT_DISPUTE
        ) / TOTAL_WEIGHT;
        tier = _calculateTier(totalScore);
        return (totalScore, tier);
    }

    /*//////////////////////////////////////////////////////////////
                            内部函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 根据总分计算信誉等级
     * @param score 综合信誉分（0-10000）
     * @return 信誉等级
     */
    function _calculateTier(uint256 score) internal pure returns (ReputationTier) {
        if (score >= TIER_S_THRESHOLD) {
            return ReputationTier.S;
        } else if (score >= TIER_A_THRESHOLD) {
            return ReputationTier.A;
        } else if (score >= TIER_B_THRESHOLD) {
            return ReputationTier.B;
        } else if (score >= TIER_C_THRESHOLD) {
            return ReputationTier.C;
        } else {
            return ReputationTier.D;
        }
    }

    /**
     * @notice 返回两个数中的较小值
     * @param a 第一个数
     * @param b 第二个数
     * @return 较小值
     */
    function _min(uint256 a, uint256 b) internal pure returns (uint256) {
        return a < b ? a : b;
    }
}
