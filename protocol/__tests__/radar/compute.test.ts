/**
 * @module protocol/__tests__/radar/compute
 * @description 雷达计算引擎 - 六维能力评估 单元测试
 *
 * 覆盖场景:
 * a. 只有 self 声明的简历 -> 基础分数较低
 * b. 有链上验证的简历 -> 分数明显更高
 * c. 有作品集的简历 -> 综合分数提升
 * d. 时间衰减: 旧履历分数降低
 */

import { describe, it, expect } from "vitest";
import {
  computeRadarFromResume,
  computeTimeDecay,
  computePortfolioTypeWeight,
  inferSignalsFromText,
  VerificationStatus,
  PortfolioType,
  DEFAULT_RADAR_CONFIG,
  DEFAULT_VERIFICATION_MULTIPLIER,
  type ResumeEntry,
  type PortfolioEntry,
  type RadarComputeConfig,
} from "../../core/radar/compute";

// ---------------------------------------------------------------------------
// 辅助: 固定参考时间（避免测试结果受真实时间影响）
// ---------------------------------------------------------------------------

const FIXED_NOW = new Date("2025-06-01T00:00:00.000Z");

/** 创建一个 30 天前结束的履历条目 */
function makeRecentResume(overrides: Partial<ResumeEntry> = {}): ResumeEntry {
  return {
    id: "exp-recent",
    organization: "Test DAO",
    role: "Solidity Developer",
    startDate: "2024-06-01T00:00:00Z",
    endDate: "2025-05-02T00:00:00Z", // 30 天前
    verification: VerificationStatus.UNVERIFIED,
    signals: { technical: 80, output: 75, reliability: 70 },
    ...overrides,
  };
}

/** 创建一个 1 年前的履历条目 */
function makeOldResume(overrides: Partial<ResumeEntry> = {}): ResumeEntry {
  return {
    id: "exp-old",
    organization: "Old Corp",
    role: "Backend Developer",
    startDate: "2022-01-01T00:00:00Z",
    endDate: "2024-06-01T00:00:00Z", // 约 1 年前
    verification: VerificationStatus.UNVERIFIED,
    signals: { technical: 80, output: 75, reliability: 70 },
    ...overrides,
  };
}

/** 创建一个作品集条目 */
function makePortfolio(overrides: Partial<PortfolioEntry> = {}): PortfolioEntry {
  return {
    id: "pf-1",
    title: "DeFi Protocol Implementation",
    type: PortfolioType.SMART_CONTRACT,
    isPublic: true,
    signals: { technical: 90, output: 85, onchain: 80 },
    rating: 80,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 测试套件
// ---------------------------------------------------------------------------

describe("雷达计算引擎", () => {
  // -------------------------------------------------------------------------
  // a. 只有 self 声明的简历 -> 基础分数较低
  // -------------------------------------------------------------------------
  describe("仅自声明简历 (UNVERIFIED)", () => {
    it("未验证的履历 -> 技术维度分数应低于原始信号值", () => {
      // 信号值 technical=80，未验证权重乘数=1.0，无时间衰减（近期）
      const resume: ResumeEntry[] = [makeRecentResume()];
      const result = computeRadarFromResume(resume, [], DEFAULT_RADAR_CONFIG);

      // 未验证履历乘数为 1.0，所以分数应接近原始信号值
      // 但经过履历/作品集权重 (0.6) 归一化后，分数 = 80 * 1.0 * 0.6 = 48
      expect(result.vector[0]).toBeLessThanOrEqual(80); // 不会超过信号值
      expect(result.vector[0]).toBeGreaterThan(0);       // 应有正向分数
    });

    it("未验证简历的综合分数低于同等条件的链上验证简历", () => {
      const unverifiedResume: ResumeEntry[] = [
        makeRecentResume({ verification: VerificationStatus.UNVERIFIED }),
      ];
      const onchainResume: ResumeEntry[] = [
        makeRecentResume({ verification: VerificationStatus.ONCHAIN_VERIFIED }),
      ];

      const unverifiedResult = computeRadarFromResume(unverifiedResume, [], DEFAULT_RADAR_CONFIG);
      const onchainResult = computeRadarFromResume(onchainResume, [], DEFAULT_RADAR_CONFIG);

      // 链上验证乘数为 1.5，未验证为 1.0
      // 所以链上验证的 technical 分数应显著更高
      expect(onchainResult.vector[0]).toBeGreaterThan(unverifiedResult.vector[0]);
    });

    it("只有自声明简历时 -> 作品集贡献为 0", () => {
      const resume: ResumeEntry[] = [makeRecentResume()];
      const result = computeRadarFromResume(resume, [], DEFAULT_RADAR_CONFIG);

      expect(result.portfolioEntryCount).toBe(0);
      // 没有作品集输入，各维度的 portfolioContribution 应为 0
      for (const key of Object.keys(result.details)) {
        const detail = result.details[key as keyof typeof result.details];
        expect(detail.portfolioContribution).toBe(0);
      }
    });

    it("空履历和空作品集 -> 返回零向量", () => {
      const result = computeRadarFromResume([], []);
      expect(result.vector).toEqual([0, 0, 0, 0, 0, 0]);
      expect(result.totalEntryCount).toBe(0);
    });
  });

  // -------------------------------------------------------------------------
  // b. 有链上验证的简历 -> 分数明显更高
  // -------------------------------------------------------------------------
  describe("链上验证简历 (ONCHAIN_VERIFIED)", () => {
    it("ONCHAIN_VERIFIED 乘数为 1.5 -> 分数高于 PLATFORM_VERIFIED (1.3)", () => {
      const platformResume: ResumeEntry[] = [
        makeRecentResume({ verification: VerificationStatus.PLATFORM_VERIFIED }),
      ];
      const onchainResume: ResumeEntry[] = [
        makeRecentResume({ verification: VerificationStatus.ONCHAIN_VERIFIED }),
      ];

      const platformResult = computeRadarFromResume(platformResume, [], DEFAULT_RADAR_CONFIG);
      const onchainResult = computeRadarFromResume(onchainResume, [], DEFAULT_RADAR_CONFIG);

      // 各维度均应有提升
      for (let i = 0; i < 6; i++) {
        if (platformResult.vector[i] > 0) {
          expect(onchainResult.vector[i]).toBeGreaterThan(platformResult.vector[i]);
        }
      }
    });

    it("DAO 共识验证 (DAO_CONSENSUS) 乘数最高 (2.0)", () => {
      const onchainResume: ResumeEntry[] = [
        makeRecentResume({ verification: VerificationStatus.ONCHAIN_VERIFIED }),
      ];
      const daoConsensusResume: ResumeEntry[] = [
        makeRecentResume({ verification: VerificationStatus.DAO_CONSENSUS }),
      ];

      const onchainResult = computeRadarFromResume(onchainResume, [], DEFAULT_RADAR_CONFIG);
      const daoResult = computeRadarFromResume(daoConsensusResume, [], DEFAULT_RADAR_CONFIG);

      // DAO 共识验证 (2.0x) > 链上验证 (1.5x)
      expect(daoResult.vector[0]).toBeGreaterThan(onchainResult.vector[0]);
    });

    it("验证乘数梯度: UNVERIFIED < PLATFORM < ONCHAIN < DAO_CONSENSUS", () => {
      const statuses = [
        VerificationStatus.UNVERIFIED,
        VerificationStatus.PLATFORM_VERIFIED,
        VerificationStatus.ONCHAIN_VERIFIED,
        VerificationStatus.DAO_CONSENSUS,
      ];

      const scores = statuses.map((status) => {
        const resume: ResumeEntry[] = [makeRecentResume({ verification: status })];
        const result = computeRadarFromResume(resume, [], DEFAULT_RADAR_CONFIG);
        return result.vector[0]; // technical 维度
      });

      // 分数应严格递增
      for (let i = 1; i < scores.length; i++) {
        expect(scores[i]).toBeGreaterThan(scores[i - 1]);
      }
    });
  });

  // -------------------------------------------------------------------------
  // c. 有作品集的简历 -> 综合分数提升
  // -------------------------------------------------------------------------
  describe("作品集对综合分数的提升", () => {
    it("添加作品集后 -> 技术维度分数提升", () => {
      const resume: ResumeEntry[] = [makeRecentResume()];
      const portfolio: PortfolioEntry[] = [makePortfolio()];

      const withoutPortfolio = computeRadarFromResume(resume, []);
      const withPortfolio = computeRadarFromResume(resume, portfolio);

      // 有作品集时 technical 分数应更高
      expect(withPortfolio.vector[0]).toBeGreaterThan(withoutPortfolio.vector[0]);
    });

    it("智能合约类型作品权重最高 (1.5)", () => {
      const contractPf: PortfolioEntry[] = [
        makePortfolio({ type: PortfolioType.SMART_CONTRACT }),
      ];
      const otherPf: PortfolioEntry[] = [
        makePortfolio({ type: PortfolioType.OTHER }),
      ];

      const contractResult = computeRadarFromResume([], contractPf);
      const otherResult = computeRadarFromResume([], otherPf);

      // 智能合约权重 1.5 > Other 权重 0.8
      expect(contractResult.vector[0]).toBeGreaterThan(otherResult.vector[0]);
    });

    it("公开作品权重高于私有作品 (1.2 vs 1.0)", () => {
      const publicPf: PortfolioEntry[] = [
        makePortfolio({ isPublic: true }),
      ];
      const privatePf: PortfolioEntry[] = [
        makePortfolio({ isPublic: false }),
      ];

      const publicResult = computeRadarFromResume([], publicPf);
      const privateResult = computeRadarFromResume([], privatePf);

      expect(publicResult.vector[0]).toBeGreaterThan(privateResult.vector[0]);
    });

    it("有评分的作品集分数高于无评分的", () => {
      const withRating: PortfolioEntry[] = [
        makePortfolio({ rating: 90 }),
      ];
      const withoutRating: PortfolioEntry[] = [
        makePortfolio({ rating: undefined }),
      ];

      const ratedResult = computeRadarFromResume([], withRating);
      const unratedResult = computeRadarFromResume([], withoutRating);

      // 有评分: ratingBoost = 0.7 + 0.3 * (90/100) = 0.97
      // 无评分: ratingBoost = 0.7
      expect(ratedResult.vector[0]).toBeGreaterThan(unratedResult.vector[0]);
    });

    it("结果中作品集贡献 > 0", () => {
      const portfolio: PortfolioEntry[] = [makePortfolio()];
      const result = computeRadarFromResume([], portfolio);

      expect(result.portfolioEntryCount).toBe(1);
      // technical 有信号，其 portfolioContribution > 0
      expect(result.details.technical.portfolioContribution).toBeGreaterThan(0);
    });
  });

  // -------------------------------------------------------------------------
  // d. 时间衰减: 旧履历分数降低
  // -------------------------------------------------------------------------
  describe("时间衰减机制", () => {
    it("近期履历 (< minExperienceAgeDays) 无衰减", () => {
      // 30 天前结束的履历，minExperienceAgeDays 默认 30
      const decay = computeTimeDecay("2025-05-02T00:00:00Z", FIXED_NOW);
      expect(decay).toBe(1.0);
    });

    it("超过半衰期的履历 -> 衰减到接近 0.5", () => {
      // 半衰期默认 180 天，minExperienceAgeDays=30
      // 210 天前的履历: effectiveAge = 210 - 30 = 180 -> 刚好一个半衰期
      const oldDate = new Date(FIXED_NOW);
      oldDate.setDate(oldDate.getDate() - 210);
      const decay = computeTimeDecay(oldDate.toISOString(), FIXED_NOW);

      expect(decay).toBeCloseTo(0.5, 1);
    });

    it("1 年前的履历 -> 衰减显著低于近期履历", () => {
      // 近期履历 (30 天前)
      const recentDecay = computeTimeDecay("2025-05-02T00:00:00Z", FIXED_NOW);

      // 1 年前 (365 天前)
      const oneYearAgo = new Date(FIXED_NOW);
      oneYearAgo.setDate(oneYearAgo.getDate() - 365);
      const oldDecay = computeTimeDecay(oneYearAgo.toISOString(), FIXED_NOW);

      expect(oldDecay).toBeLessThan(recentDecay);
    });

    it("旧履历计算出的雷达分数低于近期履历", () => {
      // 构造两份相同信号的履历，区别仅在时间
      const recentResume: ResumeEntry[] = [
        makeRecentResume(), // 30 天前结束
      ];
      const oldResume: ResumeEntry[] = [
        makeOldResume(), // 1 年前结束
      ];

      const recentResult = computeRadarFromResume(recentResume, [], DEFAULT_RADAR_CONFIG);
      const oldResult = computeRadarFromResume(oldResume, [], DEFAULT_RADAR_CONFIG);

      // 旧履历因时间衰减，分数应更低
      expect(oldResult.vector[0]).toBeLessThan(recentResult.vector[0]);
    });

    it("自定义半衰期影响衰减速度", () => {
      const dateStr = "2024-12-01T00:00:00Z"; // 约 182 天前

      // 半衰期 180 天 -> 衰减约 0.5
      const defaultDecay = computeTimeDecay(dateStr, FIXED_NOW, 180, 30);
      // 半衰期 360 天 -> 衰减较轻 (约 0.71)
      const longerDecay = computeTimeDecay(dateStr, FIXED_NOW, 360, 30);

      expect(longerDecay).toBeGreaterThan(defaultDecay);
    });

    it("未来日期 -> 衰减因子为 1.0 (无衰减)", () => {
      const futureDate = "2025-12-01T00:00:00Z"; // 未来
      const decay = computeTimeDecay(futureDate, FIXED_NOW);
      expect(decay).toBe(1.0);
    });
  });

  // -------------------------------------------------------------------------
  // 辅助函数测试
  // -------------------------------------------------------------------------
  describe("辅助函数", () => {
    it("computePortfolioTypeWeight 返回正确权重", () => {
      expect(computePortfolioTypeWeight(PortfolioType.SMART_CONTRACT)).toBe(1.5);
      expect(computePortfolioTypeWeight(PortfolioType.OPEN_SOURCE)).toBe(1.4);
      expect(computePortfolioTypeWeight(PortfolioType.GOVERNANCE)).toBe(1.3);
      expect(computePortfolioTypeWeight(PortfolioType.RESEARCH)).toBe(1.2);
      expect(computePortfolioTypeWeight(PortfolioType.DESIGN)).toBe(1.1);
      expect(computePortfolioTypeWeight(PortfolioType.WRITING)).toBe(1.0);
      expect(computePortfolioTypeWeight(PortfolioType.OTHER)).toBe(0.8);
    });

    it("inferSignalsFromText 能从描述中提取信号", () => {
      const text = "Shipped a smart contract for DeFi protocol on Ethereum mainnet";
      const signals = inferSignalsFromText(text);

      // 应包含 technical (smart contract), output (shipped), onchain (mainnet, defi)
      expect(signals.technical).toBeGreaterThan(0);
      expect(signals.output).toBeGreaterThan(0);
      expect(signals.onchain).toBeGreaterThan(0);
    });

    it("inferSignalsFromText 带标签增强信号", () => {
      const text = "Led the team";
      const tags = ["solidity", "governance", "dao"];
      const signals = inferSignalsFromText(text, tags);

      // "Led" -> collaboration, "solidity" -> technical, "governance" + "dao" -> onchain/collaboration
      expect(signals.technical).toBeGreaterThan(0);
      expect(signals.collaboration).toBeGreaterThan(0);
    });

    it("inferSignalsFromText 空文本返回空信号", () => {
      const signals = inferSignalsFromText("");
      expect(signals).toEqual({});
    });

    it("DEFAULT_VERIFICATION_MULTIPLIER 各验证等级权重递增", () => {
      const mult = DEFAULT_VERIFICATION_MULTIPLIER;
      expect(mult[VerificationStatus.UNVERIFIED]).toBeLessThan(
        mult[VerificationStatus.PLATFORM_VERIFIED]
      );
      expect(mult[VerificationStatus.PLATFORM_VERIFIED]).toBeLessThan(
        mult[VerificationStatus.ONCHAIN_VERIFIED]
      );
      expect(mult[VerificationStatus.ONCHAIN_VERIFIED]).toBeLessThan(
        mult[VerificationStatus.DAO_CONSENSUS]
      );
    });
  });

  // -------------------------------------------------------------------------
  // 边界情况
  // -------------------------------------------------------------------------
  describe("边界情况", () => {
    it("minEntries=0 -> 空输入返回零向量而非报错", () => {
      const config: RadarComputeConfig = {
        ...DEFAULT_RADAR_CONFIG,
        minEntries: 0,
      };
      const result = computeRadarFromResume([], [], config);
      expect(result.vector).toEqual([0, 0, 0, 0, 0, 0]);
    });

    it("信号值为 0 的维度不贡献分数", () => {
      const resume: ResumeEntry[] = [
        makeRecentResume({
          signals: { technical: 0, collaboration: 0, output: 0, onchain: 0, growth: 0, reliability: 0 },
        }),
      ];
      const result = computeRadarFromResume(resume, []);
      expect(result.vector).toEqual([0, 0, 0, 0, 0, 0]);
    });

    it("在职履历 (endDate=null) 使用当前时间作为结束时间", () => {
      // 在职履历不应抛错，时间衰减应接近 0（当前/近期）
      const activeResume: ResumeEntry[] = [
        makeRecentResume({ endDate: null }),
      ];
      const result = computeRadarFromResume(activeResume, []);
      // 在职意味着没有结束日期，应使用当前时间 -> 无衰减
      expect(result.vector[0]).toBeGreaterThan(0);
    });
  });
});
