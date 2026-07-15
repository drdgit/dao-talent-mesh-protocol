/**
 * @module protocol/core/reputation/score
 * @description 信誉评分系统
 *
 * 本模块实现了 DAO 人才匹配系统的信誉评分引擎。信誉分数是候选人画像
 * 中 reliability 维度的核心数据来源，直接影响匹配结果与排序优先级。
 *
 * 信誉评分由三大维度综合计算:
 * 1. 合同履约 (Contract Fulfillment): 历史合同完成率、按时交付率
 * 2. 背书质量 (Endorsement Quality): 收到的背书数量与背书者信誉
 * 3. 争议记录 (Dispute Record): 参与争议的频率与严重程度
 *
 * 设计原则:
 * - 信誉分数是累积性的，随时间增长
 * - 负面事件有衰减效果，但不会完全消失
 * - 信誉分数影响 slash 触发阈值
 * - 高信誉用户享有优先匹配与降低质押要求
 */

// ---------------------------------------------------------------------------
// 类型定义
// ---------------------------------------------------------------------------

/**
 * 合同履约记录
 */
export interface ContractRecord {
  /** 合同唯一标识 */
  readonly contractId: string;
  /** 合同状态 */
  readonly status: ContractStatus;
  /** 合同金额 (代币单位) */
  readonly amount: number;
  /** 计划开始时间 (ISO 8601) */
  readonly plannedStart: string;
  /** 实际开始时间 (ISO 8601) */
  readonly actualStart?: string;
  /** 计划结束时间 (ISO 8601) */
  readonly plannedEnd: string;
  /** 实际结束时间 (ISO 8601) */
  readonly actualEnd?: string;
  /** 交付质量评分 (0-100) */
  readonly qualityScore?: number;
  /** 是否有争议 */
  readonly hasDispute: boolean;
  /** 争议结果 */
  readonly disputeOutcome?: DisputeOutcome;
}

/**
 * 合同状态
 */
export enum ContractStatus {
  /** 履约完成 */
  COMPLETED = "completed",
  /** 双方同意终止 */
  MUTUAL_TERMINATED = "mutual_terminated",
  /** 单方违约终止 */
  BREACH_TERMINATED = "breach_terminated",
  /** 超时未完成 */
  TIMEOUT = "timeout",
  /** 进行中 */
  IN_PROGRESS = "in_progress",
  /** 待启动 */
  PENDING = "pending",
}

/**
 * 争议结果
 */
export enum DisputeOutcome {
  /** 无争议 */
  NONE = "none",
  /** 争议驳回（被告胜诉） */
  DISMISSED = "dismissed",
  /** 部分裁定 */
  PARTIAL = "partial",
  /** 全部支持（被告败诉） */
  UPHELD = "upheld",
}

/**
 * 背书记录
 */
export interface Endorsement {
  /** 背书唯一标识 */
  readonly id: string;
  /** 背书者地址/标识 */
  readonly endorser: string;
  /** 背书者的信誉分数 (0-100) */
  readonly endorserReputation: number;
  /** 背书分数 (0-100) */
  readonly score: number;
  /** 背书时间 (ISO 8601) */
  readonly timestamp: string;
  /** 背书维度 (可选) */
  readonly dimension?: string;
  /** 背书者是否经过验证 */
  readonly isEndorserVerified: boolean;
}

/**
 * 争议记录
 */
export interface DisputeRecord {
  /** 争议唯一标识 */
  readonly id: string;
  /** 争议类型 */
  readonly type: DisputeType;
  /** 争议结果 */
  readonly outcome: DisputeOutcome;
  /** 严重程度 (1-10) */
  readonly severity: number;
  /** 发生时间 (ISO 8601) */
  readonly timestamp: string;
  /** 涉及金额 */
  readonly amount?: number;
  /** 是否已解决 */
  readonly resolved: boolean;
}

/**
 * 争议类型
 */
export enum DisputeType {
  /** 交付质量不达标 */
  QUALITY = "quality",
  /** 延期交付 */
  DELAY = "delay",
  /** 擅离职守 */
  ABANDONMENT = "abandonment",
  /** 数据造假 */
  FRAUD = "fraud",
  /** 恶意行为 */
  MALICIOUS = "malicious",
  /** 其他 */
  OTHER = "other",
}

/**
 * 履约历史统计
 */
export interface ContractHistory {
  /** 所有合同记录 */
  readonly records: readonly ContractRecord[];
  /** 总合同数 */
  readonly total: number;
  /** 已完成合同数 */
  readonly completed: number;
  /** 违约合同数 */
  readonly breached: number;
  /** 超时合同数 */
  readonly timedOut: number;
  /** 有争议合同数 */
  readonly disputed: number;
}

/**
 * 信誉评分结果
 */
export interface ReputationScoreResult {
  /** 总信誉分数 (0-100) */
  readonly score: number;
  /** 合同履约子分 (0-100) */
  readonly contractFulfillmentScore: number;
  /** 背书质量子分 (0-100) */
  readonly endorsementScore: number;
  /** 争议惩罚子分 (0-100，100 = 无惩罚) */
  readonly disputePenaltyScore: number;
  /** 信誉等级 */
  readonly grade: ReputationGrade;
  /** 评分明细 */
  readonly breakdown: ReputationBreakdown;
  /** 计算时间戳 */
  readonly computedAt: string;
}

/**
 * 信誉等级
 */
export enum ReputationGrade {
  /** S 级: 95+ 分，顶级信誉 */
  S = "S",
  /** A 级: 85-94 分，优秀信誉 */
  A = "A",
  /** B 级: 70-84 分，良好信誉 */
  B = "B",
  /** C 级: 50-69 分，一般信誉 */
  C = "C",
  /** D 级: 0-49 分，低信誉 */
  D = "D",
}

/**
 * 信誉评分明细
 */
export interface ReputationBreakdown {
  /** 完成率 (0-1) */
  readonly completionRate: number;
  /** 按时交付率 (0-1) */
  readonly onTimeRate: number;
  /** 平均交付质量 (0-100) */
  readonly avgQuality: number;
  /** 有效背书数 */
  readonly endorsementCount: number;
  /** 加权背书分数 (0-100) */
  readonly weightedEndorsement: number;
  /** 争议数量 */
  readonly disputeCount: number;
  /** 争议惩罚系数 (0-1, 1 = 无惩罚) */
  readonly disputePenaltyFactor: number;
}

/**
 * 信誉评分权重配置
 */
export interface ReputationWeightConfig {
  /** 合同履约权重 */
  readonly contractWeight: number;
  /** 背书质量权重 */
  readonly endorsementWeight: number;
  /** 争议惩罚权重 */
  readonly disputeWeight: number;
  /** 争议时间衰减半衰期 (天) */
  readonly disputeDecayHalfLifeDays: number;
  /** 背书时间衰减半衰期 (天) */
  readonly endorsementDecayHalfLifeDays: number;
}

// ---------------------------------------------------------------------------
// 常量与默认配置
// ---------------------------------------------------------------------------

/**
 * 默认信誉权重配置
 */
export const DEFAULT_REPUTATION_WEIGHTS: ReputationWeightConfig = {
  /** 合同履约占 50% — 实际交付能力是信誉的核心 */
  contractWeight: 0.50,
  /** 背书质量占 30% — 社会认可度的量化 */
  endorsementWeight: 0.30,
  /** 争议惩罚占 20% — 负面记录的影响 */
  disputeWeight: 0.20,
  /** 争议记录 365 天半衰期: 一年前的争议影响减半 */
  disputeDecayHalfLifeDays: 365,
  /** 背书记录 180 天半衰期: 6 个月前的背书权重减半 */
  endorsementDecayHalfLifeDays: 180,
} as const;

/**
 * 浮点精度 epsilon
 */
const EPSILON: number = 1e-10;

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

/**
 * 计算合同履约统计
 *
 * @param records - 合同记录列表
 * @returns ContractHistory 统计结果
 */
export function computeContractHistory(
  records: readonly ContractRecord[]
): ContractHistory {
  let completed = 0;
  let breached = 0;
  let timedOut = 0;
  let disputed = 0;

  for (const record of records) {
    switch (record.status) {
      case ContractStatus.COMPLETED:
        completed++;
        break;
      case ContractStatus.BREACH_TERMINATED:
        breached++;
        break;
      case ContractStatus.TIMEOUT:
        timedOut++;
        break;
    }

    if (record.hasDispute) {
      disputed++;
    }
  }

  return {
    records,
    total: records.length,
    completed,
    breached,
    timedOut,
    disputed,
  };
}

/**
 * 计算合同履约子分
 *
 * 评分公式:
 * - 完成率贡献: (完成数 / 总数) * 40
 * - 按时率贡献: (按时数 / 完成数) * 30
 * - 质量贡献: (平均质量) * 0.3
 *
 * @param history - 合同履约统计
 * @returns 合同履约分数 (0-100)
 */
export function computeContractFulfillment(history: ContractHistory): number {
  if (history.total === 0) {
    return 50; // 无历史记录给中性分
  }

  // ---- 完成率 (40% 权重) ----
  const completionRate: number = history.completed / history.total;
  const completionScore: number = completionRate * 40;

  // ---- 按时交付率 (30% 权重) ----
  let onTimeCount = 0;
  let qualitySum = 0;
  let qualityCount = 0;

  for (const record of history.records) {
    if (record.actualEnd && record.plannedEnd && record.status === ContractStatus.COMPLETED) {
      const actualTime = new Date(record.actualEnd).getTime();
      const plannedTime = new Date(record.plannedEnd).getTime();
      if (actualTime <= plannedTime) {
        onTimeCount++;
      }
    }

    if (record.qualityScore !== undefined) {
      qualitySum += record.qualityScore;
      qualityCount++;
    }
  }

  const onTimeRate: number = history.completed > 0 ? onTimeCount / history.completed : 0.5;
  const onTimeScore: number = onTimeRate * 30;

  // ---- 平均交付质量 (30% 权重) ----
  const avgQuality: number = qualityCount > 0 ? qualitySum / qualityCount : 50;
  const qualityScore: number = avgQuality * 0.3;

  const rawScore: number = completionScore + onTimeScore + qualityScore;

  return Math.round(Math.max(0, Math.min(100, rawScore)) * 100) / 100;
}

/**
 * 计算加权背书分数
 *
 * 背书者信誉越高，其背书的权重越大。
 * 同时应用时间衰减使旧背书的影响逐渐减弱。
 *
 * @param endorsements - 背书列表
 * @param decayHalfLifeDays - 时间衰减半衰期
 * @returns 加权背书分数 (0-100)
 */
export function computeEndorsementScore(
  endorsements: readonly Endorsement[],
  decayHalfLifeDays: number = DEFAULT_REPUTATION_WEIGHTS.endorsementDecayHalfLifeDays
): number {
  if (endorsements.length === 0) {
    return 50; // 无背书记录给中性分
  }

  const now: Date = new Date();
  let weightedSum = 0;
  let totalWeight = 0;

  for (const endorsement of endorsements) {
    // 背书者信誉权重: 信誉越高权重越大
    const endorserWeight: number = 0.5 + 0.5 * (endorsement.endorserReputation / 100);

    // 验证加成
    const verifiedBoost: number = endorsement.isEndorserVerified ? 1.2 : 1.0;

    // 时间衰减
    const ageMs: number = now.getTime() - new Date(endorsement.timestamp).getTime();
    const ageDays: number = ageMs / (1000 * 60 * 60 * 24);
    const decay: number = ageDays > 0 ? Math.pow(2, -ageDays / decayHalfLifeDays) : 1.0;

    const effectiveWeight: number = endorserWeight * verifiedBoost * decay;
    weightedSum += endorsement.score * effectiveWeight;
    totalWeight += effectiveWeight;
  }

  if (totalWeight < EPSILON) {
    return 50;
  }

  const rawScore: number = weightedSum / totalWeight;
  return Math.round(Math.max(0, Math.min(100, rawScore)) * 100) / 100;
}

/**
 * 计算争议惩罚系数
 *
 * 争议记录会降低信誉分数，惩罚程度取决于:
 * - 争议数量
 * - 争议严重程度
 * - 争议结果 (败诉惩罚更重)
 * - 时间衰减
 *
 * @param disputes - 争议记录列表
 * @param decayHalfLifeDays - 时间衰减半衰期
 * @returns 惩罚后的信誉修正分数 (0-100, 100 = 无惩罚)
 */
export function computeDisputePenalty(
  disputes: readonly DisputeRecord[],
  decayHalfLifeDays: number = DEFAULT_REPUTATION_WEIGHTS.disputeDecayHalfLifeDays
): number {
  if (disputes.length === 0) {
    return 100; // 无争议，满分
  }

  const now: Date = new Date();
  let totalPenalty = 0;

  for (const dispute of disputes) {
    // 基础惩罚系数
    const basePenalty: number = dispute.severity * 5;

    // 结果修正
    const outcomeMultiplier: number = (() => {
      switch (dispute.outcome) {
        case DisputeOutcome.UPHELD:
          return 1.0; // 败诉: 全额惩罚
        case DisputeOutcome.PARTIAL:
          return 0.5; // 部分裁定: 半额惩罚
        case DisputeOutcome.DISMISSED:
          return 0.1; // 驳回: 轻微惩罚（被诬告也有成本）
        case DisputeOutcome.NONE:
        default:
          return 0.2; // 无结果: 少量惩罚
      }
    })();

    // 时间衰减
    const ageMs: number = now.getTime() - new Date(dispute.timestamp).getTime();
    const ageDays: number = ageMs / (1000 * 60 * 60 * 24);
    const decay: number = ageDays > 0 ? Math.pow(2, -ageDays / decayHalfLifeDays) : 1.0;

    totalPenalty += basePenalty * outcomeMultiplier * decay;
  }

  // 将惩罚转化为分数: 惩罚越多，分数越低
  // 使用 sigmoid 函数平滑衰减
  const penaltyFactor: number = 100 / (1 + totalPenalty);

  return Math.round(Math.max(0, Math.min(100, penaltyFactor)) * 100) / 100;
}

// ---------------------------------------------------------------------------
// 核心函数
// ---------------------------------------------------------------------------

/**
 * 计算综合信誉分数
 *
 * 这是信誉模块的主入口。综合合同履约、背书质量、争议记录三大维度，
 * 输出 0-100 的标准化信誉分数与对应等级。
 *
 * 算法公式:
 * score = contractScore * contractWeight
 *       + endorsementScore * endorsementWeight
 *       + disputePenaltyScore * disputeWeight
 *
 * @param history - 合同履约历史
 * @param endorsements - 背书记录列表
 * @param disputes - 争议记录列表
 * @param config - 权重配置，默认使用 DEFAULT_REPUTATION_WEIGHTS
 * @returns ReputationScoreResult 完整信誉评分结果
 *
 * @example
 * ```ts
 * const history = computeContractHistory(contractRecords);
 * const result = computeReputationScore(history, endorsements, disputes);
 * console.log(result.score);   // e.g. 78.5
 * console.log(result.grade);   // e.g. ReputationGrade.B
 * ```
 */
export function computeReputationScore(
  history: ContractHistory,
  endorsements: readonly Endorsement[],
  disputes: readonly DisputeRecord[],
  config: ReputationWeightConfig = DEFAULT_REPUTATION_WEIGHTS
): ReputationScoreResult {
  // ---- 计算各子维度分数 ----
  const contractFulfillmentScore: number = computeContractFulfillment(history);
  const endorsementScore: number = computeEndorsementScore(
    endorsements,
    config.endorsementDecayHalfLifeDays
  );
  const disputePenaltyScore: number = computeDisputePenalty(
    disputes,
    config.disputeDecayHalfLifeDays
  );

  // ---- 加权合成 ----
  const totalScore: number =
    contractFulfillmentScore * config.contractWeight +
    endorsementScore * config.endorsementWeight +
    disputePenaltyScore * config.disputeWeight;

  const finalScore: number = Math.round(
    Math.max(0, Math.min(100, totalScore)) * 100
  ) / 100;

  // ---- 确定信誉等级 ----
  const grade: ReputationGrade = computeGrade(finalScore);

  // ---- 构建明细 ----
  const completedRecords = history.records.filter(
    (r) => r.status === ContractStatus.COMPLETED
  );
  let onTimeRecords = 0;
  let qualitySum = 0;
  let qualityCount = 0;

  for (const record of completedRecords) {
    if (record.actualEnd && record.plannedEnd) {
      if (new Date(record.actualEnd).getTime() <= new Date(record.plannedEnd).getTime()) {
        onTimeRecords++;
      }
    }
    if (record.qualityScore !== undefined) {
      qualitySum += record.qualityScore;
      qualityCount++;
    }
  }

  const breakdown: ReputationBreakdown = {
    completionRate: history.total > 0 ? history.completed / history.total : 0,
    onTimeRate: completedRecords.length > 0 ? onTimeRecords / completedRecords.length : 0,
    avgQuality: qualityCount > 0 ? qualitySum / qualityCount : 0,
    endorsementCount: endorsements.length,
    weightedEndorsement: endorsementScore,
    disputeCount: disputes.length,
    disputePenaltyFactor: disputePenaltyScore / 100,
  };

  return {
    score: finalScore,
    contractFulfillmentScore: Math.round(contractFulfillmentScore * 100) / 100,
    endorsementScore: Math.round(endorsementScore * 100) / 100,
    disputePenaltyScore: Math.round(disputePenaltyScore * 100) / 100,
    grade,
    breakdown,
    computedAt: new Date().toISOString(),
  } as const satisfies ReputationScoreResult;
}

/**
 * 根据分数确定信誉等级
 *
 * @param score - 信誉分数 (0-100)
 * @returns ReputationGrade 信誉等级
 */
export function computeGrade(score: number): ReputationGrade {
  if (score >= 95) return ReputationGrade.S;
  if (score >= 85) return ReputationGrade.A;
  if (score >= 70) return ReputationGrade.B;
  if (score >= 50) return ReputationGrade.C;
  return ReputationGrade.D;
}
