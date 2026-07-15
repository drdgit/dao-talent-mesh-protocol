/**
 * @module protocol/core/radar/compute
 * @description AI 评估引擎 —— 从验证履历与作品集计算六维能力雷达分数
 *
 * 本模块是 DAO 人才匹配系统的"评估核心"，负责将非结构化的候选人信息
 * （履历、项目、作品集）转化为可计算的六维向量分数。
 *
 * 评估流程:
 * 1. 解析履历条目，提取各维度信号
 * 2. 解析作品集/Portfolio，提取量化指标
 * 3. 应用权重矩阵（验证过的履历权重更高）
 * 4. 聚合计算各维度原始分数
 * 5. 归一化输出 0-100 的六维雷达向量
 *
 * 设计原则:
 * - 验证过的履历默认获得 1.5x 权重加成
 * - 时间衰减因子防止陈旧履历过度影响评分
 * - 各维度独立计算，避免单维度短板污染全局
 */

import type { DimensionKey, DimensionVector } from "../matching/similarity";

// ---------------------------------------------------------------------------
// 类型定义
// ---------------------------------------------------------------------------

/**
 * 履历验证状态
 */
export enum VerificationStatus {
  /** 未验证: 来自用户自填 */
  UNVERIFIED = "unverified",
  /** 平台验证: 经过基础信息核实 */
  PLATFORM_VERIFIED = "platform_verified",
  /** 链上验证: 通过链上凭证/交互记录确认 */
  ONCHAIN_VERIFIED = "onchain_verified",
  /** DAO 共识验证: 经 DAO 治理投票确认 */
  DAO_CONSENSUS = "dao_consensus",
}

/**
 * 履历条目
 */
export interface ResumeEntry {
  /** 履历唯一标识 */
  readonly id: string;
  /** 公司名称 */
  readonly organization: string;
  /** 职位/角色 */
  readonly role: string;
  /** 开始时间 (ISO 8601) */
  readonly startDate: string;
  /** 结束时间 (ISO 8601)，null 表示在职 */
  readonly endDate: string | null;
  /** 验证状态 */
  readonly verification: VerificationStatus;
  /** 六维能力信号 (0-100, 可选) */
  readonly signals?: Partial<Record<DimensionKey, number>>;
  /** 职位描述/关键词标签 */
  readonly tags?: readonly string[];
  /** 履历描述文本 */
  readonly description?: string;
}

/**
 * 作品集条目
 */
export interface PortfolioEntry {
  /** 作品唯一标识 */
  readonly id: string;
  /** 作品名称 */
  readonly title: string;
  /** 作品类型 */
  readonly type: PortfolioType;
  /** 链接/URL */
  readonly url?: string;
  /** 链上交易哈希 (如有) */
  readonly txHash?: string;
  /** 六维能力信号 (0-100, 可选) */
  readonly signals?: Partial<Record<DimensionKey, number>>;
  /** 作品标签 */
  readonly tags?: readonly string[];
  /** 完成时间 (ISO 8601) */
  readonly completedAt?: string;
  /** 收到的评价分数 (0-100) */
  readonly rating?: number;
  /** 是否公开 */
  readonly isPublic: boolean;
}

/**
 * 作品类型
 */
export enum PortfolioType {
  /** 开源项目 */
  OPEN_SOURCE = "open_source",
  /** 智能合约 */
  SMART_CONTRACT = "smart_contract",
  /** 研究论文 */
  RESEARCH = "research",
  /** 设计作品 */
  DESIGN = "design",
  /** 写作/博客 */
  WRITING = "writing",
  /** DAO 治理提案 */
  GOVERNANCE = "governance",
  /** 其他 */
  OTHER = "other",
}

/**
 * 评估配置
 */
export interface RadarComputeConfig {
  /** 验证履历权重加成倍数 */
  readonly verificationMultiplier: Record<VerificationStatus, number>;
  /** 时间衰减半衰期 (天) */
  readonly timeDecayHalfLifeDays: number;
  /** 最短履历有效期 (天)，低于此值不再衰减 */
  readonly minExperienceAgeDays: number;
  /** 作品集评分权重 (相对于履历) */
  readonly portfolioWeight: number;
  /** 履历评分权重 (相对于作品集) */
  readonly resumeWeight: number;
  /** 最低有效条目数（低于此数返回零向量） */
  readonly minEntries: number;
}

/**
 * 雷达计算结果
 */
export interface RadarResult {
  /** 六维能力雷达向量 */
  readonly vector: DimensionVector;
  /** 各维度详细评分明细 */
  readonly details: Record<DimensionKey, DimensionDetail>;
  /** 参与计算的履历条目数 */
  readonly resumeEntryCount: number;
  /** 参与计算的作品条目数 */
  readonly portfolioEntryCount: number;
  /** 总条目数 */
  readonly totalEntryCount: number;
  /** 计算时间戳 */
  readonly computedAt: string;
}

/**
 * 单维度计算详情
 */
export interface DimensionDetail {
  /** 原始分数 (归一化前) */
  readonly rawScore: number;
  /** 最终分数 (归一化后 0-100) */
  readonly finalScore: number;
  /** 简历贡献 */
  readonly resumeContribution: number;
  /** 作品集贡献 */
  readonly portfolioContribution: number;
  /** 参与计算的信号数 */
  readonly signalCount: number;
}

// ---------------------------------------------------------------------------
// 常量与默认配置
// ---------------------------------------------------------------------------

/**
 * 默认验证权重加成
 */
export const DEFAULT_VERIFICATION_MULTIPLIER: Record<VerificationStatus, number> = {
  [VerificationStatus.UNVERIFIED]: 1.0,
  [VerificationStatus.PLATFORM_VERIFIED]: 1.3,
  [VerificationStatus.ONCHAIN_VERIFIED]: 1.5,
  [VerificationStatus.DAO_CONSENSUS]: 2.0,
} as const;

/**
 * 默认计算配置
 */
export const DEFAULT_RADAR_CONFIG: RadarComputeConfig = {
  verificationMultiplier: DEFAULT_VERIFICATION_MULTIPLIER,
  /** 180 天半衰期: 6 个月前的履历权重减半 */
  timeDecayHalfLifeDays: 180,
  /** 30 天内完成的履历不衰减 */
  minExperienceAgeDays: 30,
  /** 作品集占 40% 权重 */
  portfolioWeight: 0.4,
  /** 履历占 60% 权重 */
  resumeWeight: 0.6,
  /** 至少需要 1 个有效条目 */
  minEntries: 1,
} as const;

/**
 * 浮点数精度 epsilon
 */
const EPSILON: number = 1e-10;

/**
 * 维度键列表 (local alias for convenience)
 */
const DIMENSION_KEYS: readonly DimensionKey[] = [
  "technical",
  "collaboration",
  "output",
  "onchain",
  "growth",
  "reliability",
] as const;

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

/**
 * 计算时间衰减因子
 *
 * 使用指数衰减模型: factor = 2^(-age / halfLife)
 * 在半衰期时权重降为原始值的一半。
 *
 * @param dateString - ISO 8601 日期字符串
 * @param referenceDate - 参考时间，默认当前时间
 * @param halfLifeDays - 半衰期天数
 * @param minAgeDays - 最小衰减天数
 * @returns 衰减因子 [0, 1]
 */
export function computeTimeDecay(
  dateString: string,
  referenceDate: Date = new Date(),
  halfLifeDays: number = DEFAULT_RADAR_CONFIG.timeDecayHalfLifeDays,
  minAgeDays: number = DEFAULT_RADAR_CONFIG.minExperienceAgeDays
): number {
  const entryDate: Date = new Date(dateString);
  const ageMs: number = referenceDate.getTime() - entryDate.getTime();
  const ageDays: number = ageMs / (1000 * 60 * 60 * 24);

  if (ageDays < minAgeDays) {
    return 1.0;
  }

  const effectiveAge: number = ageDays - minAgeDays;
  return Math.pow(2, -effectiveAge / halfLifeDays);
}

/**
 * 将信号分数聚合到维度累加器
 *
 * @param signals - 信号映射 (可能不完整)
 * @param weights - 各信号对应的权重
 * @param accumulators - 维度累加器 (会被就地修改)
 */
function accumulateSignals(
  signals: Partial<Record<DimensionKey, number>>,
  weights: readonly number[],
  accumulators: number[],
  counts: number[]
): void {
  for (let i = 0; i < DIMENSION_KEYS.length; i++) {
    const key: DimensionKey = DIMENSION_KEYS[i];
    const signal = signals[key];
    if (signal !== undefined && signal > 0) {
      accumulators[i] += signal * weights[i];
      counts[i] += 1;
    }
  }
}

// ---------------------------------------------------------------------------
// 核心函数
// ---------------------------------------------------------------------------

/**
 * 从履历与作品集计算六维雷达分数
 *
 * 这是协议层的核心评估入口。将候选人的非结构化信息转化为
 * 可量化、可比较的六维能力向量。
 *
 * 算法步骤:
 * 1. 对每条履历计算验证加成与时间衰减
 * 2. 对每件作品计算类型权重与评价加成
 * 3. 按维度聚合所有信号
 * 4. 应用履历/作品集的全局权重比
 * 5. 归一化到 0-100 并输出
 *
 * @param resume - 验证履历列表
 * @param portfolio - 作品集列表
 * @param config - 计算配置，默认使用 DEFAULT_RADAR_CONFIG
 * @returns RadarResult 六维雷达计算结果
 *
 * @example
 * ```ts
 * const resume: ResumeEntry[] = [
 *   {
 *     id: "exp-1",
 *     organization: "DAO Corp",
 *     role: "Senior Solidity Dev",
 *     startDate: "2024-01-01",
 *     endDate: null,
 *     verification: VerificationStatus.ONCHAIN_VERIFIED,
 *     signals: { technical: 85, onchain: 90, reliability: 80 },
 *   },
 * ];
 *
 * const portfolio: PortfolioEntry[] = [
 *   {
 *     id: "pf-1",
 *     title: "Uniswap V4 Plugin",
 *     type: PortfolioType.SMART_CONTRACT,
 *     isPublic: true,
 *     signals: { technical: 88, output: 92 },
 *     rating: 85,
 *   },
 * ];
 *
 * const result = computeRadarFromResume(resume, portfolio);
 * console.log(result.vector); // [86, 0, 88, 90, 0, 80] (示意)
 * ```
 */
export function computeRadarFromResume(
  resume: readonly ResumeEntry[],
  portfolio: readonly PortfolioEntry[],
  config: RadarComputeConfig = DEFAULT_RADAR_CONFIG
): RadarResult {
  const now: Date = new Date();

  // 初始化各维度的累加器与计数器
  const resumeAccum = new Array<number>(6).fill(0);
  const resumeCounts = new Array<number>(6).fill(0);
  const portfolioAccum = new Array<number>(6).fill(0);
  const portfolioCounts = new Array<number>(6).fill(0);

  // 归一化权重向量 (履历/作品集内部信号权重)
  const signalWeights: readonly number[] = [1, 1, 1, 1, 1, 1];

  // ---- 处理履历条目 ----
  for (const entry of resume) {
    const signals: Partial<Record<DimensionKey, number>> = entry.signals ?? {};

    // 验证权重加成
    const verifyMult: number =
      config.verificationMultiplier[entry.verification] ?? 1.0;

    // 时间衰减
    const endDateStr: string = entry.endDate ?? now.toISOString();
    const decay: number = computeTimeDecay(
      endDateStr,
      now,
      config.timeDecayHalfLifeDays,
      config.minExperienceAgeDays
    );

    // 应用权重: 每个信号 = 原始分数 * 验证加成 * 时间衰减
    const weightedSignals: Partial<Record<DimensionKey, number>> = {};
    for (const key of DIMENSION_KEYS) {
      const raw = signals[key];
      if (raw !== undefined && raw > 0) {
        weightedSignals[key] = raw * verifyMult * decay;
      }
    }

    accumulateSignals(weightedSignals, signalWeights, resumeAccum, resumeCounts);
  }

  // ---- 处理作品集条目 ----
  for (const entry of portfolio) {
    const signals: Partial<Record<DimensionKey, number>> = entry.signals ?? {};

    // 作品评价加成
    const ratingBoost: number = entry.rating
      ? 0.7 + 0.3 * (entry.rating / 100)
      : 0.7;

    // 公开作品权重更高
    const publicBoost: number = entry.isPublic ? 1.2 : 1.0;

    // 作品集类型权重
    const typeBoost: number = computePortfolioTypeWeight(entry.type);

    const weightedSignals: Partial<Record<DimensionKey, number>> = {};
    for (const key of DIMENSION_KEYS) {
      const raw = signals[key];
      if (raw !== undefined && raw > 0) {
        weightedSignals[key] = raw * ratingBoost * publicBoost * typeBoost;
      }
    }

    accumulateSignals(weightedSignals, signalWeights, portfolioAccum, portfolioCounts);
  }

  // ---- 聚合与归一化 ----
  const vector: number[] = [];
  const details: Record<string, DimensionDetail> = {};

  for (let i = 0; i < DIMENSION_KEYS.length; i++) {
    const key: DimensionKey = DIMENSION_KEYS[i];

    // 计算平均值（避免除零）
    const resumeAvg: number =
      resumeCounts[i] > 0 ? resumeAccum[i] / resumeCounts[i] : 0;
    const portfolioAvg: number =
      portfolioCounts[i] > 0 ? portfolioAccum[i] / portfolioCounts[i] : 0;

    // 加权合成
    const rawScore: number =
      resumeAvg * config.resumeWeight + portfolioAvg * config.portfolioWeight;

    // 归一化到 0-100
    const finalScore: number = Math.round(
      Math.max(0, Math.min(100, rawScore)) * 100
    ) / 100;

    vector.push(finalScore);

    details[key] = {
      rawScore: Math.round(rawScore * 100) / 100,
      finalScore,
      resumeContribution: Math.round(resumeAvg * 100) / 100,
      portfolioContribution: Math.round(portfolioAvg * 100) / 100,
      signalCount: resumeCounts[i] + portfolioCounts[i],
    };
  }

  const totalEntries: number = resume.length + portfolio.length;

  // 低于最少条目数时返回零向量
  if (totalEntries < config.minEntries) {
    const zeroVector: DimensionVector = [0, 0, 0, 0, 0, 0];
    return {
      vector: zeroVector,
      details: Object.fromEntries(
        DIMENSION_KEYS.map((key) => [
          key,
          {
            rawScore: 0,
            finalScore: 0,
            resumeContribution: 0,
            portfolioContribution: 0,
            signalCount: 0,
          },
        ])
      ) as unknown as Record<DimensionKey, DimensionDetail>,
      resumeEntryCount: resume.length,
      portfolioEntryCount: portfolio.length,
      totalEntryCount: totalEntries,
      computedAt: now.toISOString(),
    };
  }

  return {
    vector: vector as DimensionVector,
    details: details as unknown as Record<DimensionKey, DimensionDetail>,
    resumeEntryCount: resume.length,
    portfolioEntryCount: portfolio.length,
    totalEntryCount: totalEntries,
    computedAt: now.toISOString(),
  } as const satisfies RadarResult;
}

/**
 * 作品类型对应的权重因子
 *
 * 不同类型的作品在不同维度上有不同的信号强度。
 *
 * @param type - 作品类型
 * @returns 权重因子 [0.5, 1.5]
 */
export function computePortfolioTypeWeight(type: PortfolioType): number {
  switch (type) {
    case PortfolioType.SMART_CONTRACT:
      return 1.5; // 智能合约直接反映技术能力
    case PortfolioType.OPEN_SOURCE:
      return 1.4; // 开源项目有代码可验证
    case PortfolioType.GOVERNANCE:
      return 1.3; // 治理参与反映协作与链上能力
    case PortfolioType.RESEARCH:
      return 1.2; // 研究产出反映深度
    case PortfolioType.DESIGN:
      return 1.1; // 设计作品反映产出质量
    case PortfolioType.WRITING:
      return 1.0; // 写作反映沟通能力
    case PortfolioType.OTHER:
    default:
      return 0.8; // 未分类作品权重较低
  }
}

/**
 * 从文本描述推断维度信号
 *
 * 这是一个轻量级的关键词匹配实现，用于从职位描述或标签中
 * 提取初步的维度信号。生产环境中应替换为更精确的 NLP 模型。
 *
 * @param text - 待分析的文本
 * @param tags - 附加标签列表
 * @returns 维度信号映射
 */
export function inferSignalsFromText(
  text: string,
  tags?: readonly string[]
): Partial<Record<DimensionKey, number>> {
  const combined: string = `${text} ${(tags ?? []).join(" ")}`.toLowerCase();
  const signals: Partial<Record<DimensionKey, number>> = {};

  // 技术维度关键词
  const techKeywords = [
    "solidity", "rust", "typescript", "python", "smart contract",
    "defi", "nft", "web3", "blockchain", "ethereum", "evm",
    "zksnark", "zero-knowledge", "cryptography", "protocol",
  ];
  // 协作维度关键词
  const collabKeywords = [
    "team", "collaborate", "lead", "mentor", "agile", "cross-team",
    "dao", "governance", "community", "coordination",
  ];
  // 产出维度关键词
  const outputKeywords = [
    "shipped", "delivered", "launched", "deployed", "production",
    "audit", "review", "published", "released",
  ];
  // 链上维度关键词
  const onchainKeywords = [
    "on-chain", "onchain", "mainnet", "defi", "amm", "dex",
    "staking", "yield", "token", "governance", "proposal",
  ];
  // 成长维度关键词
  const growthKeywords = [
    "learned", "improved", "grew", "scaled", "architect",
    "mentor", "teach", "research", "innovation",
  ];
  // 可靠性维度关键词
  const reliabilityKeywords = [
    "reliable", "consistent", "deadline", "slashed", "penalty",
    "completion", "100%", "on-time", "punctual",
  ];

  const matchCount = (
    keywords: readonly string[],
    target: string
  ): number => {
    let count = 0;
    for (const kw of keywords) {
      if (target.includes(kw)) count++;
    }
    return count;
  };

  const techMatches = matchCount(techKeywords, combined);
  if (techMatches > 0) {
    signals.technical = Math.min(100, techMatches * 20);
  }

  const collabMatches = matchCount(collabKeywords, combined);
  if (collabMatches > 0) {
    signals.collaboration = Math.min(100, collabMatches * 20);
  }

  const outputMatches = matchCount(outputKeywords, combined);
  if (outputMatches > 0) {
    signals.output = Math.min(100, outputMatches * 20);
  }

  const onchainMatches = matchCount(onchainKeywords, combined);
  if (onchainMatches > 0) {
    signals.onchain = Math.min(100, onchainMatches * 20);
  }

  const growthMatches = matchCount(growthKeywords, combined);
  if (growthMatches > 0) {
    signals.growth = Math.min(100, growthMatches * 20);
  }

  const reliabilityMatches = matchCount(reliabilityKeywords, combined);
  if (reliabilityMatches > 0) {
    signals.reliability = Math.min(100, reliabilityMatches * 25);
  }

  return signals;
}
