/**
 * @module protocol
 * @description DAO 人才匹配协议层统一导出入口
 *
 * 本文件汇总导出所有协议层公共 API，提供单一入口点供上层应用引用。
 *
 * 模块结构:
 * - protocol/core/matching/similarity  - 加权余弦相似度匹配引擎
 * - protocol/core/matching/threshold  - 阈值与激活逻辑
 * - protocol/core/radar/compute      - AI 评估引擎
 * - protocol/core/reputation/score    - 信誉评分系统
 * - protocol/core/reputation/slash    - Slash 惩罚逻辑
 */

// ---------------------------------------------------------------------------
// Matching: 相似度匹配引擎
// ---------------------------------------------------------------------------

export {
  // 类型
  type DimensionKey,
  type DimensionVector,
  type WeightVector,
  type SimilarityResult,
  // 常量
  DEFAULT_WEIGHTS,
  DIMENSION_KEYS,
  DIMENSION_COUNT,
  // 工具函数
  l2Norm,
  dotProduct,
  cosineSimilarity,
  // 核心函数
  computeWeightedCosineSimilarity,
  normalizeWeights,
  getDimensionBreakdown,
} from "./core/matching/similarity";

// ---------------------------------------------------------------------------
// Matching: 阈值与激活逻辑
// ---------------------------------------------------------------------------

export {
  // 枚举
  MatchLevel,
  // 类型
  type ThresholdResult,
  type BoostConfig,
  type ThresholdConfig,
  // 常量
  MATCH_THRESHOLD,
  MISMATCH_TRIGGER,
  EXCELLENT_THRESHOLD,
  DEFAULT_BOOST_CONFIG,
  DEFAULT_THRESHOLD_CONFIG,
  // 核心函数
  evaluateMatchLevel,
  evaluateThreshold,
  computeBoost,
  computeRequiredBoosts,
  validateThresholdConfig,
} from "./core/matching/threshold";

// ---------------------------------------------------------------------------
// Radar: AI 评估引擎
// ---------------------------------------------------------------------------

export {
  // 枚举
  VerificationStatus,
  PortfolioType,
  // 类型
  type ResumeEntry,
  type PortfolioEntry,
  type RadarComputeConfig,
  type RadarResult,
  type DimensionDetail,
  // 常量
  DEFAULT_VERIFICATION_MULTIPLIER,
  DEFAULT_RADAR_CONFIG,
  // 工具函数
  computeTimeDecay,
  computePortfolioTypeWeight,
  inferSignalsFromText,
  // 核心函数
  computeRadarFromResume,
} from "./core/radar/compute";

// ---------------------------------------------------------------------------
// Reputation: 信誉评分系统
// ---------------------------------------------------------------------------

export {
  // 枚举
  ContractStatus,
  DisputeOutcome,
  DisputeType,
  ReputationGrade,
  // 类型
  type ContractRecord,
  type Endorsement,
  type DisputeRecord,
  type ContractHistory,
  type ReputationScoreResult,
  type ReputationBreakdown,
  type ReputationWeightConfig,
  // 常量
  DEFAULT_REPUTATION_WEIGHTS,
  // 工具函数
  computeContractHistory,
  computeContractFulfillment,
  computeEndorsementScore,
  computeDisputePenalty,
  computeGrade,
  // 核心函数
  computeReputationScore,
} from "./core/reputation/score";

// ---------------------------------------------------------------------------
// Reputation: Slash 惩罚逻辑
// ---------------------------------------------------------------------------

export {
  // 枚举
  SlashType,
  // 类型
  type SlashRule,
  type SlashEvent,
  type SlashResult,
  type SlashConfig,
  // 常量
  DEFAULT_SLASH_RULES,
  DEFAULT_SLASH_CONFIG,
  // 核心函数
  applySlash,
  computeReputationRecovery,
  estimatePenalty,
  isCooldownElapsed,
  getRemainingCooldownDays,
} from "./core/reputation/slash";
