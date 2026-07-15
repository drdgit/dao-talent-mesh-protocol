/**
 * @module protocol/__tests__/matching/similarity
 * @description 匹配引擎 - 加权余弦相似度 单元测试
 *
 * 覆盖场景:
 * a. 完全相同的两个向量 -> 返回 100
 * b. 正交向量 -> 返回 0
 * c. 真实人才-岗位匹配 -> 验证分数在合理范围 (70-95)
 * d. 权重调整后分数变化
 * e. 空向量防御 -> 抛出错误或返回 0
 */

import { describe, it, expect } from "vitest";
import {
  computeWeightedCosineSimilarity,
  cosineSimilarity,
  l2Norm,
  dotProduct,
  normalizeWeights,
  DEFAULT_WEIGHTS,
  DIMENSION_COUNT,
  type DimensionVector,
  type WeightVector,
} from "../../core/matching/similarity";

// ---------------------------------------------------------------------------
// 辅助数据
// ---------------------------------------------------------------------------

/** 全 100 向量 —— 代表满分能力 */
const PERFECT_VECTOR: DimensionVector = [100, 100, 100, 100, 100, 100];

/** 全零向量 —— 代表空能力 */
const ZERO_VECTOR: DimensionVector = [0, 0, 0, 0, 0, 0];

/**
 * 真实人才画像向量 (模拟一位资深 Solidity 开发者)
 * - technical: 92  (精通 Solidity/Rust，审计经验丰富)
 * - collaboration: 78 (跨团队协作良好，但偏好异步)
 * - output: 88  (交付稳定，多次主网部署)
 * - onchain: 70  (有链上交互但不算极度活跃)
 * - growth: 85  (持续学习 ZK、新协议)
 * - reliability: 90 (高履约率，无 slash 记录)
 */
const TALENT_VECTOR: DimensionVector = [92, 78, 88, 70, 85, 90];

/**
 * 真实岗位需求向量 (模拟一个 Senior Solidity Developer 岗位)
 * - technical: 88  (高技术门槛)
 * - collaboration: 75 (需要团队协作)
 * - output: 85  (期望高产交付)
 * - onchain: 60  (链上经验有一定要求但不是核心)
 * - growth: 80  (看重学习能力)
 * - reliability: 85 (需要稳定可靠)
 */
const JOB_VECTOR: DimensionVector = [88, 75, 85, 60, 80, 85];

/**
 * 正交风格向量 —— 与 TALENT_VECTOR 几乎正交的极端向量
 * 在高维空间中构造：technical 极高，其他维度极低
 */
const ORTHOGONAL_VECTOR: DimensionVector = [100, 1, 1, 1, 1, 1];

// ---------------------------------------------------------------------------
// 测试套件
// ---------------------------------------------------------------------------

describe("加权余弦相似度匹配引擎", () => {
  // -------------------------------------------------------------------------
  // a. 完全相同的两个向量 -> 返回 100
  // -------------------------------------------------------------------------
  describe("完全相同向量", () => {
    it("满分向量自比较返回 100 分", () => {
      const result = computeWeightedCosineSimilarity(PERFECT_VECTOR, PERFECT_VECTOR);
      expect(result.score).toBe(100);
    });

    it("零向量自比较返回 100 分（零向量属于等价情况）", () => {
      // 注意: cosineSimilarity 对零向量返回 0，但加权逻辑中所有维度
      // 两个标量相等时 dimScore = 1，所以加权结果仍为 1.0 -> 100 分
      const result = computeWeightedCosineSimilarity(ZERO_VECTOR, ZERO_VECTOR);
      expect(result.score).toBe(100);
    });

    it("任意向量与自身比较返回 100 分", () => {
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, TALENT_VECTOR);
      expect(result.score).toBe(100);
    });

    it("各维度明细全部为 1.0", () => {
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, TALENT_VECTOR);
      for (const key of Object.keys(result.perDimension)) {
        expect(result.perDimension[key as keyof typeof result.perDimension]).toBe(1);
      }
    });
  });

  // -------------------------------------------------------------------------
  // b. 正交向量 -> 返回 0 (极端不匹配)
  // -------------------------------------------------------------------------
  describe("正交向量 (极端不匹配)", () => {
    it("全零向量与满分向量 -> 加权分数显著降低", () => {
      const result = computeWeightedCosineSimilarity(ZERO_VECTOR, PERFECT_VECTOR);
      // 每个维度 min(0, 100) / (0 + 100) = 0，加权求和仍为 0
      expect(result.score).toBe(0);
    });

    it("正交风格向量与零向量 -> 返回 0", () => {
      const result = computeWeightedCosineSimilarity(ORTHOGONAL_VECTOR, ZERO_VECTOR);
      expect(result.score).toBe(0);
    });

    it("极端不对称向量配对 -> 分数极低", () => {
      // 技术满分但协作/产出为零 vs 反过来
      const a: DimensionVector = [100, 0, 0, 0, 0, 0];
      const b: DimensionVector = [0, 100, 100, 100, 100, 100];
      const result = computeWeightedCosineSimilarity(a, b);
      // technical 维度: min(100,0)/(100+0) = 0，其他维度同理
      expect(result.score).toBe(0);
    });
  });

  // -------------------------------------------------------------------------
  // c. 真实人才-岗位匹配 -> 验证分数在合理范围 (70-95)
  // -------------------------------------------------------------------------
  describe("真实人才-岗位匹配", () => {
    it("资深 Solidity 开发者匹配高级岗位 -> 分数在 70-95 之间", () => {
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR);
      // 人才各维度均略高于或等于岗位需求，属于高度匹配
      expect(result.score).toBeGreaterThanOrEqual(70);
      expect(result.score).toBeLessThanOrEqual(95);
    });

    it("匹配结果包含完整的维度明细", () => {
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR);
      expect(result.perDimension).toHaveProperty("technical");
      expect(result.perDimension).toHaveProperty("collaboration");
      expect(result.perDimension).toHaveProperty("output");
      expect(result.perDimension).toHaveProperty("onchain");
      expect(result.perDimension).toHaveProperty("growth");
      expect(result.perDimension).toHaveProperty("reliability");
    });

    it("各维度明细分数在 0-1 范围内", () => {
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR);
      for (const key of Object.keys(result.perDimension)) {
        const val = result.perDimension[key as keyof typeof result.perDimension];
        expect(val).toBeGreaterThanOrEqual(0);
        expect(val).toBeLessThanOrEqual(1);
      }
    });

    it("结果包含原始余弦值与加权余弦值", () => {
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR);
      expect(result.rawCosine).toBeGreaterThanOrEqual(0);
      expect(result.rawCosine).toBeLessThanOrEqual(1);
      expect(result.weightedCosine).toBeGreaterThanOrEqual(0);
      expect(result.weightedCosine).toBeLessThanOrEqual(1);
    });

    it("维度数量为 6", () => {
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR);
      expect(result.dimensions).toBe(6);
    });
  });

  // -------------------------------------------------------------------------
  // d. 权重调整后分数变化
  // -------------------------------------------------------------------------
  describe("权重调整影响", () => {
    it("提高 technical 权重 -> 技术维度影响更大的结果", () => {
      // 基线: 默认权重
      const baseline = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR);

      // 调整: 技术权重提高到 0.5，其他均分剩余 0.5
      const customWeights: WeightVector = [0.5, 0.1, 0.1, 0.1, 0.1, 0.1];
      const adjusted = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR, customWeights);

      // 分数应该不同（因为权重分配改变）
      expect(adjusted.score).not.toBe(baseline.score);
    });

    it("将 reliability 权重设为 0 -> 该维度不再贡献分数", () => {
      const withReliability = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR);

      // 去掉 reliability 权重，均分到其他维度
      const noReliability: WeightVector = [
        0.28, // technical (增加)
        0.17, // collaboration (增加)
        0.22, // output (增加)
        0.17, // onchain (增加)
        0.16, // growth (增加)
        0,    // reliability (移除)
      ];
      const withoutReliability = computeWeightedCosineSimilarity(
        TALENT_VECTOR,
        JOB_VECTOR,
        noReliability
      );

      // reliability 不再贡献，分数应不同
      expect(withoutReliability.score).not.toBe(withReliability.score);
    });

    it("极端权重: 只看 technical 一个维度", () => {
      const extremeWeights: WeightVector = [1, 0, 0, 0, 0, 0];
      const result = computeWeightedCosineSimilarity(
        TALENT_VECTOR,
        JOB_VECTOR,
        extremeWeights
      );

      // 只有 technical 维度的相似度: min(92,88)/(92+88) = 88/180 ≈ 0.978
      // 精确计算: 2 * Math.min(92, 88) / (92 + 88) = 176 / 180 ≈ 0.9778
      expect(result.score).toBeCloseTo(97.78, 1);
    });

    it("normalizeWeights 可正确归一化非标准权重", () => {
      const rawWeights = [5, 3, 4, 2, 3, 1]; // 总和 = 18
      const normalized = normalizeWeights(rawWeights);

      // 验证总和为 1
      const sum = normalized.reduce((acc, w) => acc + w, 0);
      expect(sum).toBeCloseTo(1, 10);

      // 验证归一化后计算结果合法
      const result = computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR, normalized);
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
    });
  });

  // -------------------------------------------------------------------------
  // e. 空向量 / 非法输入防御
  // -------------------------------------------------------------------------
  describe("空向量与非法输入防御", () => {
    it("零向量与另一零向量 -> 返回 100 (等价情况)", () => {
      // 两个空向量被视为"等价"，dimScore = 1 for all dims
      const result = computeWeightedCosineSimilarity(ZERO_VECTOR, ZERO_VECTOR);
      expect(result.score).toBe(100);
    });

    it("零向量与非零向量 -> 返回 0 (完全不匹配)", () => {
      const result = computeWeightedCosineSimilarity(ZERO_VECTOR, TALENT_VECTOR);
      expect(result.score).toBe(0);
    });

    it("维度数量不匹配 -> 抛出 TypeError", () => {
      const short = [1, 2, 3] as unknown as DimensionVector;
      expect(() =>
        computeWeightedCosineSimilarity(short, TALENT_VECTOR)
      ).toThrow(TypeError);
    });

    it("权重总和不等于 1 -> 抛出 TypeError", () => {
      const badWeights = [1, 1, 1, 1, 1, 1] as unknown as WeightVector;
      expect(() =>
        computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR, badWeights)
      ).toThrow(TypeError);
    });

    it("权重包含负值 -> 抛出 TypeError", () => {
      const negativeWeights = [-0.5, 0.3, 0.2, 0.2, 0.5, 0.3] as unknown as WeightVector;
      expect(() =>
        computeWeightedCosineSimilarity(TALENT_VECTOR, JOB_VECTOR, negativeWeights)
      ).toThrow(TypeError);
    });

    it("cosineSimilarity 对零向量返回 0 (原始余弦)", () => {
      // 原始余弦相似度 API 的零向量行为
      const result = cosineSimilarity(ZERO_VECTOR, TALENT_VECTOR);
      expect(result).toBe(0);
    });
  });

  // -------------------------------------------------------------------------
  // 工具函数测试
  // -------------------------------------------------------------------------
  describe("工具函数", () => {
    it("l2Norm 计算正确", () => {
      expect(l2Norm([3, 4])).toBe(5);
      expect(l2Norm([1, 0, 0])).toBe(1);
      expect(l2Norm(ZERO_VECTOR)).toBe(0);
    });

    it("dotProduct 计算正确", () => {
      expect(dotProduct([1, 2, 3], [4, 5, 6])).toBe(32); // 1*4 + 2*5 + 3*6
    });

    it("dotProduct 维度不匹配抛出错误", () => {
      expect(() => dotProduct([1, 2], [1, 2, 3])).toThrow(TypeError);
    });

    it("normalizeWeights 空数组抛出错误", () => {
      expect(() => normalizeWeights([])).toThrow(TypeError);
    });

    it("DEFAULT_WEIGHTS 总和为 1", () => {
      const sum = DEFAULT_WEIGHTS.reduce((acc, w) => acc + w, 0);
      expect(sum).toBeCloseTo(1, 10);
    });

    it("DIMENSION_COUNT 为 6", () => {
      expect(DIMENSION_COUNT).toBe(6);
    });
  });
});
