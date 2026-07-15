/**
 * @module protocol/core/matching/threshold
 * @description 阈值与激活逻辑
 *
 * 本模块定义了 DAO 人才匹配系统中的阈值判定规则与算力消耗提升机制。
 * 匹配结果不是简单的二值判定，而是通过多层阈值系统实现精细化的分级处理:
 *
 * - 匹配阈值 (MATCH_THRESHOLD):     达到此分数即视为有效匹配
 * - 错配触发线 (MISMATCH_TRIGGER):    低于此分数将标记为潜在错配并触发警告
 * - 算力提升 (computeBoost):         消耗算力点来提升匹配优先级，突破默认排序
 *
 * 设计原则:
 * - 阈值硬编码为常量，确保链上验证的一致性
 * - Boost 消耗有上限，防止算力垄断
 * - 所有状态变更可追溯、可审计
 */

// ---------------------------------------------------------------------------
// 类型定义
// ---------------------------------------------------------------------------

/**
 * 匹配判定等级
 */
export enum MatchLevel {
  /** 高度匹配: 分数 >= 85 */
  EXCELLENT = "excellent",
  /** 达标匹配: 分数 >= MATCH_THRESHOLD */
  QUALIFIED = "qualified",
  /** 边缘匹配: 分数在 MISMATCH_TRIGGER 与 MATCH_THRESHOLD 之间 */
  MARGINAL = "marginal",
  /** 错配: 分数 < MISMATCH_TRIGGER */
  MISMATCH = "mismatch",
}

/**
 * 匹配判定结果
 */
export interface ThresholdResult {
  /** 匹配等级 */
  readonly level: MatchLevel;
  /** 原始分数 (0-100) */
  readonly score: number;
  /** 是否达到有效匹配阈值 */
  readonly isMatch: boolean;
  /** 是否触发错配警告 */
  readonly isMismatchWarning: boolean;
  /** 是否属于优秀匹配区间 */
  readonly isExcellent: boolean;
  /** 应用的 Boost 数量 */
  readonly boostApplied: number;
  /** Boost 消耗的算力点 */
  readonly computeCost: number;
}

/**
 * Boost 配置参数
 */
export interface BoostConfig {
  /** 单次 Boost 消耗的算力点 */
  readonly costPerBoost: number;
  /** 单次 Boost 提升的分数 */
  readonly scorePerBoost: number;
  /** 最大允许的 Boost 次数 */
  readonly maxBoosts: number;
  /** 最低允许 Boost 的分数阈值 */
  readonly minBoostScore: number;
}

/**
 * 阈值配置参数
 */
export interface ThresholdConfig {
  /** 匹配阈值 (0-100) */
  readonly matchThreshold: number;
  /** 错配触发线 (0-100) */
  readonly mismatchTrigger: number;
  /** 优秀匹配线 (0-100) */
  readonly excellentThreshold: number;
  /** Boost 配置 */
  readonly boostConfig: BoostConfig;
}

// ---------------------------------------------------------------------------
// 常量与默认配置
// ---------------------------------------------------------------------------

/**
 * 默认匹配阈值
 *
 * 设定依据: 经验上 70 分以上的匹配在六维模型中具有实际推荐价值。
 * 低于此分数的匹配往往在某些关键维度存在明显短板。
 */
export const MATCH_THRESHOLD: number = 70;

/**
 * 错配指数触发线
 *
 * 设定依据: 低于 65 分意味着候选人与岗位需求存在结构性偏差。
 * 此分数以下的匹配应额外标记并通知 DAO 治理委员会审查。
 */
export const MISMATCH_TRIGGER: number = 65;

/**
 * 优秀匹配阈值
 *
 * 超过此分数的匹配将被标记为优先推荐。
 */
export const EXCELLENT_THRESHOLD: number = 85;

/**
 * 默认 Boost 配置
 */
export const DEFAULT_BOOST_CONFIG: BoostConfig = {
  /** 每次消耗 10 算力点 */
  costPerBoost: 10,
  /** 每次提升 3 分 */
  scorePerBoost: 3,
  /** 最多提升 5 次 */
  maxBoosts: 5,
  /** 分数低于 50 不允许 Boost（避免资源浪费在无望的匹配上） */
  minBoostScore: 50,
} as const;

/**
 * 默认阈值配置
 */
export const DEFAULT_THRESHOLD_CONFIG: ThresholdConfig = {
  matchThreshold: MATCH_THRESHOLD,
  mismatchTrigger: MISMATCH_TRIGGER,
  excellentThreshold: EXCELLENT_THRESHOLD,
  boostConfig: DEFAULT_BOOST_CONFIG,
} as const;

// ---------------------------------------------------------------------------
// 核心函数
// ---------------------------------------------------------------------------

/**
 * 根据分数判定匹配等级
 *
 * @param score - 匹配分数 (0-100)
 * @param config - 阈值配置，默认使用 DEFAULT_THRESHOLD_CONFIG
 * @returns MatchLevel 枚举值
 *
 * @example
 * ```ts
 * evaluateMatchLevel(88); // MatchLevel.EXCELLENT
 * evaluateMatchLevel(72); // MatchLevel.QUALIFIED
 * evaluateMatchLevel(67); // MatchLevel.MARGINAL
 * evaluateMatchLevel(50); // MatchLevel.MISMATCH
 * ```
 */
export function evaluateMatchLevel(
  score: number,
  config: ThresholdConfig = DEFAULT_THRESHOLD_CONFIG
): MatchLevel {
  if (score >= config.excellentThreshold) {
    return MatchLevel.EXCELLENT;
  }
  if (score >= config.matchThreshold) {
    return MatchLevel.QUALIFIED;
  }
  if (score >= config.mismatchTrigger) {
    return MatchLevel.MARGINAL;
  }
  return MatchLevel.MISMATCH;
}

/**
 * 完整的阈值判定
 *
 * 对匹配分数执行完整的分级判定，返回结构化的判定结果。
 *
 * @param score - 原始匹配分数 (0-100)
 * @param config - 阈值配置，默认使用 DEFAULT_THRESHOLD_CONFIG
 * @returns ThresholdResult 判定结果
 */
export function evaluateThreshold(
  score: number,
  config: ThresholdConfig = DEFAULT_THRESHOLD_CONFIG
): ThresholdResult {
  const clampedScore: number = Math.max(0, Math.min(100, score));
  const level: MatchLevel = evaluateMatchLevel(clampedScore, config);

  return {
    level,
    score: clampedScore,
    isMatch: level === MatchLevel.EXCELLENT || level === MatchLevel.QUALIFIED,
    isMismatchWarning: level === MatchLevel.MARGINAL || level === MatchLevel.MISMATCH,
    isExcellent: level === MatchLevel.EXCELLENT,
    boostApplied: 0,
    computeCost: 0,
  } as const satisfies ThresholdResult;
}

/**
 * 消耗算力点提升匹配分数（Boost 机制）
 *
 * 设计要点:
 * - 每次调用消耗固定算力点，换取固定分数提升
 * - 不可突破分数上限 100
 * - 不可在过低分数上使用（避免无效消耗）
 * - 有最大使用次数限制
 *
 * @param score - 原始匹配分数
 * @param computePoints - 用户可用的算力点余额
 * @param boostCount - 期望使用的 Boost 次数
 * @param config - 阈值配置
 * @returns 带有 Boost 信息的判定结果
 * @throws {RangeError} 算力点不足、Boost 次数超限或分数过低
 *
 * @example
 * ```ts
 * const result = computeBoost(68, 30, 2);
 * // score 提升到 68 + 2*3 = 74, 消耗 2*10 = 20 算力点
 * console.log(result.score);         // 74
 * console.log(result.computeCost);   // 20
 * ```
 */
export function computeBoost(
  score: number,
  computePoints: number,
  boostCount: number,
  config: ThresholdConfig = DEFAULT_THRESHOLD_CONFIG
): ThresholdResult {
  const boost = config.boostConfig;

  // ---- 参数校验 ----

  if (boostCount <= 0) {
    // 无 Boost，直接返回原始判定
    return evaluateThreshold(score, config);
  }

  if (score < boost.minBoostScore) {
    throw new RangeError(
      `Score ${score} is below minimum boost threshold ${boost.minBoostScore}. ` +
      `Boost is not available for this match.`
    );
  }

  if (boostCount > boost.maxBoosts) {
    throw new RangeError(
      `Boost count ${boostCount} exceeds maximum allowed ${boost.maxBoosts}.`
    );
  }

  const totalCost: number = boostCount * boost.costPerBoost;

  if (totalCost > computePoints) {
    throw new RangeError(
      `Insufficient compute points: need ${totalCost}, have ${computePoints}.`
    );
  }

  // ---- 计算提升后的分数 ----
  const boostScoreGain: number = boostCount * boost.scorePerBoost;
  const boostedScore: number = Math.min(100, score + boostScoreGain);

  // ---- 返回带 Boost 信息的判定 ----
  const baseResult: ThresholdResult = evaluateThreshold(boostedScore, config);

  return {
    ...baseResult,
    score: boostedScore,
    boostApplied: boostCount,
    computeCost: totalCost,
  } as const satisfies ThresholdResult;
}

/**
 * 计算达到目标匹配等级所需的最少 Boost 次数
 *
 * @param currentScore - 当前分数
 * @param targetLevel - 目标匹配等级
 * @param config - 阈值配置
 * @returns 所需 Boost 次数，若当前分数已达标返回 0，若不可能达标返回 -1
 */
export function computeRequiredBoosts(
  currentScore: number,
  targetLevel: MatchLevel,
  config: ThresholdConfig = DEFAULT_THRESHOLD_CONFIG
): number {
  let targetScore: number;

  switch (targetLevel) {
    case MatchLevel.EXCELLENT:
      targetScore = config.excellentThreshold;
      break;
    case MatchLevel.QUALIFIED:
      targetScore = config.matchThreshold;
      break;
    case MatchLevel.MARGINAL:
      targetScore = config.mismatchTrigger;
      break;
    case MatchLevel.MISMATCH:
      return 0;
  }

  if (currentScore >= targetScore) {
    return 0;
  }

  const boost = config.boostConfig;

  if (currentScore < boost.minBoostScore) {
    return -1; // 无法通过 Boost 达标
  }

  const gap: number = targetScore - currentScore;
  const required: number = Math.ceil(gap / boost.scorePerBoost);

  return required > boost.maxBoosts ? -1 : required;
}

/**
 * 检查阈值配置的合法性
 *
 * @param config - 待验证的阈值配置
 * @returns 是否合法
 * @throws {RangeError} 配置非法时抛出详细错误
 */
export function validateThresholdConfig(config: ThresholdConfig): boolean {
  if (config.matchThreshold <= config.mismatchTrigger) {
    throw new RangeError(
      `matchThreshold (${config.matchThreshold}) must be > ` +
      `mismatchTrigger (${config.mismatchTrigger})`
    );
  }

  if (config.excellentThreshold <= config.matchThreshold) {
    throw new RangeError(
      `excellentThreshold (${config.excellentThreshold}) must be > ` +
      `matchThreshold (${config.matchThreshold})`
    );
  }

  if (
    config.matchThreshold < 0 || config.matchThreshold > 100 ||
    config.mismatchTrigger < 0 || config.mismatchTrigger > 100 ||
    config.excellentThreshold < 0 || config.excellentThreshold > 100
  ) {
    throw new RangeError("All threshold values must be in range [0, 100]");
  }

  if (config.boostConfig.costPerBoost <= 0) {
    throw new RangeError("costPerBoost must be positive");
  }

  if (config.boostConfig.scorePerBoost <= 0) {
    throw new RangeError("scorePerBoost must be positive");
  }

  if (config.boostConfig.maxBoosts < 0) {
    throw new RangeError("maxBoosts must be non-negative");
  }

  return true;
}
