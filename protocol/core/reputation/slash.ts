/**
 * @module protocol/core/reputation/slash
 * @description Slash 惩罚逻辑
 *
 * 本模块实现了 DAO 人才匹配系统中的经济惩罚机制。
 * Slash 是一种链上可验证的惩罚手段，当成员违反协议规则时，
 * 系统会自动扣除其质押的代币或降低其信誉分数。
 *
 * Slash 触发场景:
 * - 合同违约: 未按约定完成交付
 * - 擅离职守: 合同期内无故消失
 * - 数据造假: 提交虚假履历或作品
 * - 恶意行为: 攻击系统或伤害其他成员
 * - 争议败诉: 经 DAO 仲裁判定败诉
 *
 * 设计原则:
 * - Slash 规则透明可查，所有参数上链
 * - 惩罚力度与违规严重程度成正比
 * - 累积惩罚有上限，防止过度惩罚
 * - 支持治理委员会自定义扩展
 */

// ---------------------------------------------------------------------------
// 类型定义
// ---------------------------------------------------------------------------

/**
 * Slash 事件类型
 */
export enum SlashType {
  /** 合同违约: 未按约定完成交付 */
  CONTRACT_BREACH = "contract_breach",
  /** 擅离职守: 合同期内无故消失 */
  ABANDONMENT = "abandonment",
  /** 数据造假: 提交虚假履历或作品 */
  FRAUD = "fraud",
  /** 恶意行为: 攻击系统或伤害其他成员 */
  MALICIOUS_BEHAVIOR = "malicious_behavior",
  /** 争议败诉: 经 DAO 仲裁判定败诉 */
  DISPUTE_LOSS = "dispute_loss",
  /** 重复违规: 短期内多次违反同一规则 */
  REPEATED_VIOLATION = "repeated_violation",
  /** 自定义: 由 DAO 治理投票设定的惩罚类型 */
  CUSTOM = "custom",
}

/**
 * 单条 Slash 规则
 */
export interface SlashRule {
  /** 惩罚类型 */
  readonly type: SlashType;
  /** 基础惩罚比例 (0-1), 即被惩罚金额占总质押的比例 */
  readonly basePenaltyRate: number;
  /** 最小惩罚金额 (代币单位) */
  readonly minPenalty: number;
  /** 最大惩罚比例 (0-1), 防止单次惩罚过高 */
  readonly maxPenaltyRate: number;
  /** 信誉分数惩罚值 (0-100) */
  readonly reputationPenalty: number;
  /** 冷却期 (天): 同一类型 Slash 的最小间隔 */
  readonly cooldownDays: number;
  /** 严重程度描述 */
  readonly description: string;
  /** 是否累犯加重 */
  readonly escalateOnRepeat: boolean;
  /** 累犯加重系数 */
  readonly escalationFactor: number;
}

/**
 * Slash 事件
 */
export interface SlashEvent {
  /** 事件唯一标识 */
  readonly id: string;
  /** 被惩罚者地址/标识 */
  readonly target: string;
  /** 惩罚类型 */
  readonly type: SlashType;
  /** 惩罚金额 (代币单位) */
  readonly penaltyAmount: number;
  /** 信誉分数惩罚 */
  readonly reputationPenalty: number;
  /** 触发原因描述 */
  readonly reason: string;
  /** 触发时间 (ISO 8601) */
  readonly timestamp: string;
  /** 该类型的历史惩罚次数 (用于累犯计算) */
  readonly offenseCount: number;
  /** 仲裁提案 ID (如有) */
  readonly proposalId?: string;
  /** 执行者/触发源 */
  readonly executor: string;
}

/**
 * Slash 执行结果
 */
export interface SlashResult {
  /** Slash 事件记录 */
  readonly event: SlashEvent;
  /** 惩罚后的质押余额 */
  readonly remainingStake: number;
  /** 惩罚后的信誉分数 */
  readonly newReputationScore: number;
  /** 信誉分数下降量 */
  readonly reputationDrop: number;
  /** 是否触发降级 */
  readonly isDowngraded: boolean;
  /** 剩余信誉分数对应的等级 */
  readonly newGrade: string;
}

/**
 * Slash 配置
 */
export interface SlashConfig {
  /** 所有 Slash 规则 */
  readonly rules: ReadonlyMap<SlashType, SlashRule>;
  /** 最大累计惩罚比例 (0-1) */
  readonly maxCumulativePenaltyRate: number;
  /** 信誉分数最低值 */
  readonly minReputationScore: number;
  /** 信誉分数恢复速率 (分/天) */
  readonly reputationRecoveryRatePerDay: number;
}

// ---------------------------------------------------------------------------
// 常量与默认配置
// ---------------------------------------------------------------------------

/**
 * 默认 Slash 规则配置
 */
export const DEFAULT_SLASH_RULES: Map<SlashType, SlashRule> = new Map([
  [
    SlashType.CONTRACT_BREACH,
    {
      type: SlashType.CONTRACT_BREACH,
      basePenaltyRate: 0.10,  // 扣除 10% 质押
      minPenalty: 100,        // 最少 100 代币
      maxPenaltyRate: 0.30,   // 最多扣除 30%
      reputationPenalty: 15,  // 信誉 -15
      cooldownDays: 7,        // 7 天冷却
      description: "合同违约: 未按约定完成交付任务",
      escalateOnRepeat: true,
      escalationFactor: 1.5, // 累犯加重 1.5x
    },
  ],
  [
    SlashType.ABANDONMENT,
    {
      type: SlashType.ABANDONMENT,
      basePenaltyRate: 0.15,  // 扣除 15% 质押
      minPenalty: 200,
      maxPenaltyRate: 0.40,
      reputationPenalty: 20,  // 信誉 -20
      cooldownDays: 14,
      description: "擅离职守: 合同期内无故消失超过约定时间",
      escalateOnRepeat: true,
      escalationFactor: 1.8,
    },
  ],
  [
    SlashType.FRAUD,
    {
      type: SlashType.FRAUD,
      basePenaltyRate: 0.30,  // 扣除 30% 质押
      minPenalty: 500,
      maxPenaltyRate: 0.80,
      reputationPenalty: 40,  // 信誉 -40
      cooldownDays: 30,
      description: "数据造假: 提交虚假履历、作品或评价",
      escalateOnRepeat: true,
      escalationFactor: 2.0,
    },
  ],
  [
    SlashType.MALICIOUS_BEHAVIOR,
    {
      type: SlashType.MALICIOUS_BEHAVIOR,
      basePenaltyRate: 0.40,  // 扣除 40% 质押
      minPenalty: 1000,
      maxPenaltyRate: 0.90,
      reputationPenalty: 50,  // 信誉 -50
      cooldownDays: 30,
      description: "恶意行为: 攻击系统、诈骗或其他恶意行为",
      escalateOnRepeat: true,
      escalationFactor: 2.5,
    },
  ],
  [
    SlashType.DISPUTE_LOSS,
    {
      type: SlashType.DISPUTE_LOSS,
      basePenaltyRate: 0.05,  // 扣除 5% 质押
      minPenalty: 50,
      maxPenaltyRate: 0.20,
      reputationPenalty: 10,  // 信誉 -10
      cooldownDays: 3,
      description: "争议败诉: 经 DAO 仲裁判定败诉",
      escalateOnRepeat: false,
      escalationFactor: 1.0,
    },
  ],
  [
    SlashType.REPEATED_VIOLATION,
    {
      type: SlashType.REPEATED_VIOLATION,
      basePenaltyRate: 0.20,  // 扣除 20% 质押
      minPenalty: 300,
      maxPenaltyRate: 0.50,
      reputationPenalty: 25,  // 信誉 -25
      cooldownDays: 14,
      description: "重复违规: 短期内多次违反相同规则",
      escalateOnRepeat: true,
      escalationFactor: 1.3,
    },
  ],
  [
    SlashType.CUSTOM,
    {
      type: SlashType.CUSTOM,
      basePenaltyRate: 0.10,  // 默认 10%
      minPenalty: 100,
      maxPenaltyRate: 0.50,
      reputationPenalty: 15,  // 默认 -15
      cooldownDays: 7,
      description: "自定义惩罚: 由 DAO 治理投票设定",
      escalateOnRepeat: false,
      escalationFactor: 1.0,
    },
  ],
]);

/**
 * 默认 Slash 配置
 */
export const DEFAULT_SLASH_CONFIG: SlashConfig = {
  rules: DEFAULT_SLASH_RULES,
  /** 最大累计惩罚不超过质押的 90% */
  maxCumulativePenaltyRate: 0.90,
  /** 信誉分数最低为 0 */
  minReputationScore: 0,
  /** 信誉恢复速率: 每天恢复 0.5 分 */
  reputationRecoveryRatePerDay: 0.5,
} as const;

// ---------------------------------------------------------------------------
// 核心函数
// ---------------------------------------------------------------------------

/**
 * 执行 Slash 惩罚
 *
 * 根据违规类型和严重程度，计算并应用质押扣除与信誉惩罚。
 * 支持累犯加重机制，同一违规类型多次触发时惩罚力度递增。
 *
 * 算法步骤:
 * 1. 查找对应 Slash 规则
 * 2. 检查冷却期（防止频繁惩罚）
 * 3. 计算基础惩罚金额
 * 4. 应用累犯加重系数
 * 5. 应用上限约束（最大惩罚比例）
 * 6. 扣除质押与信誉分数
 * 7. 生成 Slash 事件记录
 *
 * @param type - 违规/惩罚类型
 * @param currentStake - 当前质押金额
 * @param currentReputation - 当前信誉分数
 * @param offenseCount - 该类型的历史违规次数
 * @param targetId - 被惩罚者标识
 * @param reason - 惩罚原因描述
 * @param lastSlashTimestamp - 上次同类 Slash 的时间戳（用于冷却期检查）
 * @param config - Slash 配置，默认使用 DEFAULT_SLASH_CONFIG
 * @returns SlashResult 惩罚执行结果
 * @throws {Error} 规则不存在、冷却期未过时抛出
 *
 * @example
 * ```ts
 * const result = applySlash(
 *   SlashType.CONTRACT_BREACH,
 *   5000,    // currentStake
 *   85,      // currentReputation
 *   2,       // offenseCount (第二次违约)
 *   "user-0x123",
 *   "未交付 Sprint 3 任务",
 *   "2025-12-01T00:00:00Z"
 * );
 * console.log(result.event.penaltyAmount);  // 750 (5000 * 0.10 * 1.5)
 * console.log(result.newReputationScore);     // 55 (85 - 15 * 2)
 * ```
 */
export function applySlash(
  type: SlashType,
  currentStake: number,
  currentReputation: number,
  offenseCount: number,
  targetId: string,
  reason: string,
  lastSlashTimestamp?: string,
  config: SlashConfig = DEFAULT_SLASH_CONFIG
): SlashResult {
  // ---- 查找规则 ----
  const rule: SlashRule | undefined = config.rules.get(type);

  if (!rule) {
    throw new Error(
      `No slash rule defined for type: ${type}. ` +
      `Register a rule in the slashRules configuration.`
    );
  }

  // ---- 冷却期检查 ----
  if (lastSlashTimestamp) {
    const lastTime: number = new Date(lastSlashTimestamp).getTime();
    const now: number = Date.now();
    const elapsedMs: number = now - lastTime;
    const elapsedDays: number = elapsedMs / (1000 * 60 * 60 * 24);

    if (elapsedDays < rule.cooldownDays) {
      throw new Error(
        `Cooldown period not elapsed for ${type}. ` +
        `Required: ${rule.cooldownDays} days, ` +
        `Elapsed: ${Math.floor(elapsedDays)} days. ` +
        `Remaining: ${Math.ceil(rule.cooldownDays - elapsedDays)} days.`
      );
    }
  }

  // ---- 计算基础惩罚比例 ----
  let penaltyRate: number = rule.basePenaltyRate;

  // ---- 累犯加重 ----
  if (rule.escalateOnRepeat && offenseCount > 1) {
    penaltyRate *= Math.pow(rule.escalationFactor, offenseCount - 1);
  }

  // ---- 应用上限约束 ----
  penaltyRate = Math.min(penaltyRate, rule.maxPenaltyRate);
  penaltyRate = Math.min(
    penaltyRate,
    config.maxCumulativePenaltyRate
  );

  // ---- 计算惩罚金额 ----
  const rawPenaltyAmount: number = currentStake * penaltyRate;
  const penaltyAmount: number = Math.max(
    rule.minPenalty,
    Math.round(rawPenaltyAmount * 100) / 100
  );

  // 确保惩罚不超过当前质押
  const finalPenaltyAmount: number = Math.min(penaltyAmount, currentStake);
  const remainingStake: number = Math.max(0, currentStake - finalPenaltyAmount);

  // ---- 计算信誉惩罚 ----
  let reputationPenalty: number = rule.reputationPenalty;

  if (rule.escalateOnRepeat && offenseCount > 1) {
    reputationPenalty = Math.round(
      reputationPenalty * Math.pow(rule.escalationFactor, offenseCount - 1)
    );
  }

  const newReputationScore: number = Math.max(
    config.minReputationScore,
    currentReputation - reputationPenalty
  );
  const reputationDrop: number = currentReputation - newReputationScore;

  // ---- 判断是否降级 ----
  const isDowngraded: boolean = reputationDrop >= 10;

  // ---- 确定新等级 ----
  const newGrade: string = computeSimpleGrade(newReputationScore);

  // ---- 生成 Slash 事件 ----
  const event: SlashEvent = {
    id: `slash-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    target: targetId,
    type,
    penaltyAmount: finalPenaltyAmount,
    reputationPenalty: reputationDrop,
    reason,
    timestamp: new Date().toISOString(),
    offenseCount,
    executor: "protocol",
  };

  return {
    event,
    remainingStake: Math.round(remainingStake * 100) / 100,
    newReputationScore: Math.round(newReputationScore * 100) / 100,
    reputationDrop: Math.round(reputationDrop * 100) / 100,
    isDowngraded,
    newGrade,
  } as const satisfies SlashResult;
}

/**
 * 计算信誉恢复分数
 *
 * 信誉分数在 Slash 后会随时间缓慢恢复。
 * 恢复速率由配置决定，可通过优质行为加速。
 *
 * @param currentScore - 当前信誉分数
 * @param daysSinceSlash - 自上次惩罚以来的天数
 * @param config - Slash 配置
 * @returns 恢复后的信誉分数
 */
export function computeReputationRecovery(
  currentScore: number,
  daysSinceSlash: number,
  config: SlashConfig = DEFAULT_SLASH_CONFIG
): number {
  if (daysSinceSlash <= 0 || currentScore >= 100) {
    return currentScore;
  }

  const recovery: number = daysSinceSlash * config.reputationRecoveryRatePerDay;
  const newScore: number = Math.min(100, currentScore + recovery);

  return Math.round(newScore * 100) / 100;
}

/**
 * 计算预估惩罚金额（不执行惩罚）
 *
 * 用于前端展示预估信息，让用户了解违规后果。
 *
 * @param type - 惩罚类型
 * @param currentStake - 当前质押金额
 * @param offenseCount - 历史违规次数
 * @param config - Slash 配置
 * @returns 预估的质押扣除金额
 */
export function estimatePenalty(
  type: SlashType,
  currentStake: number,
  offenseCount: number,
  config: SlashConfig = DEFAULT_SLASH_CONFIG
): number {
  const rule: SlashRule | undefined = config.rules.get(type);

  if (!rule) {
    return 0;
  }

  let penaltyRate: number = rule.basePenaltyRate;

  if (rule.escalateOnRepeat && offenseCount > 1) {
    penaltyRate *= Math.pow(rule.escalationFactor, offenseCount - 1);
  }

  penaltyRate = Math.min(penaltyRate, rule.maxPenaltyRate);
  penaltyRate = Math.min(penaltyRate, config.maxCumulativePenaltyRate);

  const rawPenalty: number = currentStake * penaltyRate;
  const penalty: number = Math.max(rule.minPenalty, rawPenalty);

  return Math.round(Math.min(penalty, currentStake) * 100) / 100;
}

/**
 * 检查是否满足冷却期要求
 *
 * @param type - 惩罚类型
 * @param lastSlashTimestamp - 上次惩罚时间
 * @param config - Slash 配置
 * @returns 是否已过冷却期
 */
export function isCooldownElapsed(
  type: SlashType,
  lastSlashTimestamp: string,
  config: SlashConfig = DEFAULT_SLASH_CONFIG
): boolean {
  const rule: SlashRule | undefined = config.rules.get(type);

  if (!rule) {
    return false;
  }

  const lastTime: number = new Date(lastSlashTimestamp).getTime();
  const now: number = Date.now();
  const elapsedDays: number = (now - lastTime) / (1000 * 60 * 60 * 24);

  return elapsedDays >= rule.cooldownDays;
}

/**
 * 获取某类型规则的剩余冷却天数
 *
 * @param type - 惩罚类型
 * @param lastSlashTimestamp - 上次惩罚时间
 * @param config - Slash 配置
 * @returns 剩余冷却天数，负数表示已过冷却期
 */
export function getRemainingCooldownDays(
  type: SlashType,
  lastSlashTimestamp: string,
  config: SlashConfig = DEFAULT_SLASH_CONFIG
): number {
  const rule: SlashRule | undefined = config.rules.get(type);

  if (!rule) {
    return 0;
  }

  const lastTime: number = new Date(lastSlashTimestamp).getTime();
  const now: number = Date.now();
  const elapsedDays: number = (now - lastTime) / (1000 * 60 * 60 * 24);

  return Math.ceil(rule.cooldownDays - elapsedDays);
}

// ---------------------------------------------------------------------------
// 内部工具
// ---------------------------------------------------------------------------

/**
 * 简易信誉等级计算
 *
 * @param score - 信誉分数
 * @returns 等级字符串
 */
function computeSimpleGrade(score: number): string {
  if (score >= 95) return "S";
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 50) return "C";
  return "D";
}
