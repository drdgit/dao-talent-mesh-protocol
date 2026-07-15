/**
 * @module protocol/core/matching/similarity
 * @description 加权余弦相似度匹配引擎
 *
 * 本模块实现了 DAO 人才匹配系统的核心相似度计算逻辑。
 * 采用六维度加权余弦相似度算法，将人才画像与岗位需求映射到
 * 统一向量空间中进行量化匹配，输出 0-100 的标准化匹配分数。
 *
 * 维度说明:
 * - technical:      技术能力匹配度
 * - collaboration:  协作与沟通匹配度
 * - output:         产出质量匹配度
 * - onchain:        链上活动匹配度
 * - growth:         成长潜力匹配度
 * - reliability:    可靠性与信誉匹配度
 */

// ---------------------------------------------------------------------------
// 类型定义
// ---------------------------------------------------------------------------

/**
 * 六维评估维度标签
 */
export type DimensionKey =
  | "technical"
  | "collaboration"
  | "output"
  | "onchain"
  | "growth"
  | "reliability";

/**
 * 六维向量类型 —— 使用具名元组提升可读性
 */
export type DimensionVector = readonly [
  technical: number,
  collaboration: number,
  output: number,
  onchain: number,
  growth: number,
  reliability: number
];

/**
 * 六维权重向量 —— 各维度权重之和必须为 1
 */
export type WeightVector = readonly [
  technical: number,
  collaboration: number,
  output: number,
  onchain: number,
  growth: number,
  reliability: number
];

/**
 * 相似度计算结果
 */
export interface SimilarityResult {
  /** 0-100 的最终加权相似度分数 */
  readonly score: number;
  /** 各维度未加权的余弦相似度明细 */
  readonly perDimension: Record<DimensionKey, number>;
  /** 原始余弦相似度（0-1 范围） */
  readonly rawCosine: number;
  /** 加权后归一化结果（0-1 范围） */
  readonly weightedCosine: number;
  /** 参与计算的向量维度数 */
  readonly dimensions: number;
}

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

/**
 * 默认权重向量
 *
 * 分配策略:
 * - technical (0.25):    技术能力是硬门槛，权重最高
 * - output (0.20):        产出质量直接影响交付
 * - collaboration (0.15): 协作能力在现代远程/DAO 团队中至关重要
 * - onchain (0.15):       链上活动反映真实参与度
 * - growth (0.15):        成长潜力决定长期价值
 * - reliability (0.10):  可靠性有独立信誉模块兜底
 */
export const DEFAULT_WEIGHTS: WeightVector = [
  0.25, // technical
  0.15, // collaboration
  0.20, // output
  0.15, // onchain
  0.15, // growth
  0.10, // reliability
] as const;

/**
 * 维度键列表，用于遍历
 */
export const DIMENSION_KEYS: readonly DimensionKey[] = [
  "technical",
  "collaboration",
  "output",
  "onchain",
  "growth",
  "reliability",
] as const;

/**
 * 维度数量
 */
export const DIMENSION_COUNT: number = DIMENSION_KEYS.length;

/**
 * 分数归一化因子（原始余弦值 0-1 → 输出 0-100）
 */
const SCORE_SCALE: number = 100;

/**
 * 浮点数精度 epsilon，用于除零保护
 */
const EPSILON: number = 1e-10;

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

/**
 * 计算向量的 L2 范数（欧几里得长度）
 *
 * @param vector - 输入向量
 * @returns 向量的 L2 范数，零向量返回 0
 */
export function l2Norm(vector: readonly number[]): number {
  const sum = vector.reduce((acc: number, val: number): number => acc + val * val, 0);
  return Math.sqrt(sum);
}

/**
 * 计算两个向量的点积
 *
 * @param a - 向量 A
 * @param b - 向量 B
 * @returns 点积结果
 */
export function dotProduct(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new TypeError(
      `Vector dimension mismatch: a.length=${a.length}, b.length=${b.length}`
    );
  }
  return a.reduce((acc: number, val: number, i: number): number => acc + val * b[i], 0);
}

/**
 * 计算基础余弦相似度（0-1 范围）
 *
 * @param a - 向量 A
 * @param b - 向量 B
 * @returns 余弦相似度，范围 [0, 1]
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new TypeError(
      `Vector dimension mismatch: a.length=${a.length}, b.length=${b.length}`
    );
  }

  const dot: number = dotProduct(a, b);
  const normA: number = l2Norm(a);
  const normB: number = l2Norm(b);

  if (normA < EPSILON || normB < EPSILON) {
    return 0;
  }

  return Math.max(0, Math.min(1, dot / (normA * normB)));
}

// ---------------------------------------------------------------------------
// 核心函数
// ---------------------------------------------------------------------------

/**
 * 计算加权余弦相似度分数
 *
 * 算法步骤:
 * 1. 验证向量维度一致性（必须为 6 维）
 * 2. 验证权重合法性（非负、总和为 1）
 * 3. 计算原始余弦相似度
 * 4. 对每个维度独立计算相似度贡献
 * 5. 应用加权求和
 * 6. 归一化到 0-100 分数区间
 *
 * @param a - 人才/候选人六维向量，每维 0-100
 * @param b - 岗位/需求六维向量，每维 0-100
 * @param weights - 六维权重向量，默认使用 DEFAULT_WEIGHTS
 * @returns SimilarityResult 包含总分与明细
 * @throws {TypeError} 维度不匹配、权重非法时抛出
 *
 * @example
 * ```ts
 * const candidate = [85, 70, 90, 60, 75, 80];
 * const role = [90, 80, 85, 70, 65, 75];
 * const result = computeWeightedCosineSimilarity(candidate, role);
 * console.log(result.score); // e.g. 82.5
 * ```
 */
export function computeWeightedCosineSimilarity(
  a: DimensionVector,
  b: DimensionVector,
  weights: WeightVector = DEFAULT_WEIGHTS
): SimilarityResult {
  // ---- 维度校验 ----
  if (a.length !== DIMENSION_COUNT || b.length !== DIMENSION_COUNT) {
    throw new TypeError(
      `Both vectors must have exactly ${DIMENSION_COUNT} dimensions. ` +
      `Got a.length=${a.length}, b.length=${b.length}`
    );
  }

  if (weights.length !== DIMENSION_COUNT) {
    throw new TypeError(
      `Weight vector must have exactly ${DIMENSION_COUNT} dimensions. ` +
      `Got weights.length=${weights.length}`
    );
  }

  // ---- 权重校验 ----
  const weightSum: number = weights.reduce(
    (acc: number, w: number): number => acc + w,
    0
  );

  if (Math.abs(weightSum - 1) > 1e-6) {
    throw new TypeError(
      `Weight vector must sum to 1.0 (got ${weightSum}). ` +
      `Consider normalizing with normalizeWeights().`
    );
  }

  for (const w of weights) {
    if (w < 0) {
      throw new TypeError(
        `All weights must be non-negative. Found weight=${w}`
      );
    }
  }

  // ---- 原始余弦相似度 ----
  const rawCosine: number = cosineSimilarity(a, b);

  // ---- 逐维度加权贡献计算 ----
  const perDimension: Record<DimensionKey, number> = {} as Record<DimensionKey, number>;

  let weightedSum = 0;
  for (let i = 0; i < DIMENSION_COUNT; i++) {
    const key = DIMENSION_KEYS[i];
    // 每个维度独立计算相似度分量：两个标量的归一化距离
    const dimA = a[i];
    const dimB = b[i];
    const dimScore = dimA + dimB > 0
      ? (2 * Math.min(dimA, dimB)) / (dimA + dimB + EPSILON)
      : 0;

    perDimension[key] = dimScore;
    weightedSum += dimScore * weights[i];
  }

  const weightedCosine: number = Math.max(0, Math.min(1, weightedSum));

  // ---- 最终分数 ----
  const score: number = Math.round(weightedCosine * SCORE_SCALE * 100) / 100;

  return {
    score,
    perDimension,
    rawCosine: Math.round(rawCosine * 10000) / 10000,
    weightedCosine: Math.round(weightedCosine * 10000) / 10000,
    dimensions: DIMENSION_COUNT,
  } as const satisfies SimilarityResult;
}

/**
 * 归一化权重向量，使其总和为 1.0
 *
 * @param weights - 原始权重向量
 * @returns 归一化后的权重向量
 * @throws {TypeError} 输入为空或所有权重为零
 */
export function normalizeWeights(weights: readonly number[]): WeightVector {
  if (weights.length === 0) {
    throw new TypeError("Cannot normalize an empty weight vector");
  }

  const sum: number = weights.reduce((acc: number, w: number): number => acc + w, 0);

  if (sum < EPSILON) {
    throw new TypeError(
      "Cannot normalize weight vector: all weights are zero or negative sum"
    );
  }

  const normalized = weights.map((w: number): number => w / sum);

  return normalized as unknown as WeightVector;
}

/**
 * 计算两个匹配结果的差异矩阵（用于调试与可视化）
 *
 * @param result - 相似度计算结果
 * @param weights - 使用的权重向量
 * @returns 每个维度的权重影响明细
 */
export function getDimensionBreakdown(
  result: SimilarityResult,
  weights: WeightVector = DEFAULT_WEIGHTS
): Array<{
  dimension: DimensionKey;
  similarity: number;
  weight: number;
  contribution: number;
}> {
  return DIMENSION_KEYS.map((key: DimensionKey, i: number) => ({
    dimension: key,
    similarity: result.perDimension[key],
    weight: weights[i],
    contribution: result.perDimension[key] * weights[i],
  }));
}
