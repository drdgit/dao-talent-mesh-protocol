---
BEP: 0002
Title: 人才-岗位匹配算法规范 -- 加权余弦相似度
Author: DAO-HR Matcher 核心贡献者
Status: 草案
Type: 核心协议（Core Track）
Created: 2026-07-14
Requires: BEP-0001, BEP-0003
---

## 摘要

本提案（BEP-0002）定义了 DAO-HR Matcher 协议中人才与岗位匹配的核心算法：**加权余弦相似度（Weighted Cosine Similarity, WCS）**。该算法以六维雷达（BEP-0003 定义）为基础向量，引入岗位维度权重、声誉系数和质押加成因子，计算出一个 0-1 区间的标准化匹配分数。本规范详细定义了算法的数学公式、参数默认值、计算流程和边界条件处理。

---

## 动机

传统 HR 匹配系统通常依赖关键词匹配或简单的布尔筛选（如"要求 3 年以上经验"），这类方法存在以下问题：

1. **维度单一**：无法量化评估候选人的综合能力，容易遗漏跨领域人才；
2. **缺乏权重**：不同岗位对各项能力的重视程度不同，但传统系统难以灵活调整；
3. **无视声誉**：在去中心化环境中，链上声誉是信任的核心信号，传统系统无法纳入；
4. **无诚意证明**：企业发布的岗位是否真实有效缺乏经济约束，导致大量"僵尸岗位"。

DAO-HR Matcher 需要一个能够同时满足以下要求的匹配算法：
- **多维量化**：基于六维雷达向量化表示人才能力和岗位需求；
- **灵活加权**：不同岗位可为各维度赋予不同权重；
- **声誉增强**：链上声誉作为辅助信号提升匹配可信度；
- **经济激励**：质押机制提供双向诚意证明。

加权余弦相似度算法能够优雅地满足上述全部要求，且具有良好的数学性质（标准化输出、可组合、可解释）。

---

## 技术规格

### 1. 数学定义

#### 1.1 六维雷达向量

设人才 $T$ 的六维雷达向量为：

$$
\vec{R}_T = (r_{T,1}, r_{T,2}, r_{T,3}, r_{T,4}, r_{T,5}, r_{T,6})
$$

设岗位 $J$ 的六维需求向量为：

$$
\vec{R}_J = (r_{J,1}, r_{J,2}, r_{J,3}, r_{J,4}, r_{J,5}, r_{J,6})
$$

其中六个维度按顺序分别为：`technical`, `collaboration`, `output`, `onchain`, `growth`, `reliability`，各维度取值范围为 $[0, 100]$。

#### 1.2 岗位维度权重

岗位可针对每个维度设定权重向量：

$$
\vec{W}_J = (w_{J,1}, w_{J,2}, w_{J,3}, w_{J,4}, w_{J,5}, w_{J,6})
$$

满足约束：

$$
\sum_{i=1}^{6} w_{J,i} = 1.0, \quad w_{J,i} \geq 0 \quad \forall i \in [1, 6]
$$

**默认权重**：若岗位未显式指定权重，则采用等权重：

$$
\vec{W}_{default} = (\frac{1}{6}, \frac{1}{6}, \frac{1}{6}, \frac{1}{6}, \frac{1}{6}, \frac{1}{6})
$$

#### 1.3 加权向量

构造加权后的人才能力向量和岗位需求向量：

$$
\vec{R}_T' = (\sqrt{w_{J,1}} \cdot r_{T,1}, \sqrt{w_{J,2}} \cdot r_{T,2}, \cdots, \sqrt{w_{J,6}} \cdot r_{T,6})
$$

$$
\vec{R}_J' = (\sqrt{w_{J,1}} \cdot r_{J,1}, \sqrt{w_{J,2}} \cdot r_{J,2}, \cdots, \sqrt{w_{J,6}} \cdot r_{J,6})
$$

使用平方根权重的原因：直接加权等价于对向量进行缩放，不改变余弦相似度值；而平方根权重能够在保持余弦相似度几何意义的同时，让高权重维度的差异对最终结果产生更大影响。

#### 1.4 核心余弦相似度

加权余弦相似度的核心计算：

$$
\text{WCS}(\vec{R}_T, \vec{R}_J) = \frac{\vec{R}_T' \cdot \vec{R}_J'}{|\vec{R}_T'| \cdot |\vec{R}_J'|}
$$

展开为：

$$
\text{WCS} = \frac{\sum_{i=1}^{6} w_{J,i} \cdot r_{T,i} \cdot r_{J,i}}{\sqrt{\sum_{i=1}^{6} w_{J,i} \cdot r_{T,i}^2} \cdot \sqrt{\sum_{i=1}^{6} w_{J,i} \cdot r_{J,i}^2}}
$$

输出范围：$\text{WCS} \in [0, 1]$，其中 1 表示完全匹配，0 表示完全不匹配。

#### 1.5 声誉系数

引入声誉增强系数 $\phi_R$：

$$
\phi_R = 1 + \alpha_R \cdot \left(\frac{\text{rep}_T}{1000} + \frac{\text{rep}_C}{1000}\right)
$$

其中：
- $\text{rep}_T$：人才的声誉评分（$0-1000$）
- $\text{rep}_C$：发布企业的声誉评分（$0-1000$）
- $\alpha_R$：声誉影响因子，默认值 **0.1**

声誉系数范围：$\phi_R \in [1, 1 + 2\alpha_R]$，即默认范围 $[1, 1.2]$。

#### 1.6 质押加成因子

引入质押诚意加成 $\phi_S$：

$$
\phi_S = 1 + \alpha_S \cdot \min\left(1, \frac{\text{stake}_J}{\text{stake}_{min}}\right)
$$

其中：
- $\text{stake}_J$：岗位的实际质押数量
- $\text{stake}_{min}$：协议设定的最低质押阈值
- $\alpha_S$：质押加成系数，默认值 **0.05**

质押加成范围：$\phi_S \in [1, 1 + \alpha_S]$，即默认范围 $[1, 1.05]$。

#### 1.7 最终匹配分数

$$
S_{final} = \text{WCS} \cdot \phi_R \cdot \phi_S
$$

由于 $\phi_R$ 和 $\phi_S$ 均大于等于 1，最终分数可能略大于 1。应用标准化裁剪：

$$
S_{final} = \min\left(1.0, \text{WCS} \cdot \phi_R \cdot \phi_S\right)
$$

### 2. 计算流程

```
function calculateMatchScore(talent, job, company):
    // Step 1: 提取六维雷达向量
    talentVector  = [talent.radar.technical, talent.radar.collaboration,
                     talent.radar.output,    talent.radar.onchain,
                     talent.radar.growth,    talent.radar.reliability]

    jobVector     = [job.radar.technical,    job.radar.collaboration,
                     job.radar.output,       job.radar.onchain,
                     job.radar.growth,       job.radar.reliability]

    // Step 2: 获取岗位权重（未指定则使用等权重）
    weights = job.weights ?? [1/6, 1/6, 1/6, 1/6, 1/6, 1/6]

    // Step 3: 计算加权余弦相似度
    numerator   = sum(weights[i] * talentVector[i] * jobVector[i] for i in 0..5)
    talentNorm  = sqrt(sum(weights[i] * talentVector[i]^2 for i in 0..5))
    jobNorm     = sqrt(sum(weights[i] * jobVector[i]^2 for i in 0..5))

    if talentNorm == 0 or jobNorm == 0:
        return 0  // 零向量防御

    wcs = numerator / (talentNorm * jobNorm)

    // Step 4: 计算声誉系数
    repT = talent.reputation  / 1000
    repC = company.reputation / 1000
    phiR = 1 + ALPHA_REPUTATION * (repT + repC)

    // Step 5: 计算质押加成
    stakeRatio = min(1.0, job.stakeRequired.amount / STAKE_THRESHOLD)
    phiS = 1 + ALPHA_STAKE * stakeRatio

    // Step 6: 最终分数（裁剪至 [0, 1]）
    finalScore = min(1.0, wcs * phiR * phiS)
    return finalScore
```

### 3. 参数配置

| 参数 | 符号 | 默认值 | 取值范围 | 说明 |
|:----:|:----:|:-----:|:-------:|:----:|
| 声誉影响因子 | $\alpha_R$ | 0.1 | [0, 0.5] | 控制声誉对匹配分数的增强程度 |
| 质押加成系数 | $\alpha_S$ | 0.05 | [0, 0.2] | 控制质押量对匹配分数的增强程度 |
| 最低质押阈值 | $\text{stake}_{min}$ | 100 | >= 0 | 质押加成计算的基准阈值 |
| 雷达维度数 | $n$ | 6 | 固定 | 六维雷达的维度数量 |
| 权重归一化精度 | - | 1e-6 | > 0 | 权重归一化时的容差 |
| 分数精度 | - | 4 | [1, 8] | 最终分数的小数位数 |

### 4. 边界条件处理

| 边界条件 | 处理方式 |
|:--------:|:--------:|
| 人才六维雷达全部为零 | 返回匹配分数 0（零向量防御） |
| 岗位六维雷达全部为零 | 返回匹配分数 0（零向量防御） |
| 岗位权重未指定 | 使用默认等权重 $(1/6, 1/6, 1/6, 1/6, 1/6, 1/6)$ |
| 岗位权重之和不等于 1 | 自动归一化：$w_i' = w_i / \sum w_j$ |
| 声誉评分为 0（新用户） | 声誉系数 $\phi_R = 1$，即不影响基础匹配分 |
| 岗位未设定质押 | 质押加成 $\phi_S = 1$，即不影响基础匹配分 |
| 人才能力向量中某维度远超岗位需求 | 余弦相似度天然处理超量维度（不会因此惩罚） |

### 5. 批量匹配排序

当需要对单个岗位进行批量人才匹配排序时：

```
function rankTalentsForJob(job, talents[], company):
    scored = []
    for talent in talents:
        score = calculateMatchScore(talent, job, company)
        scored.append((talent.id, score))

    // 按匹配分数降序排列
    sort(scored, by=desc(score))

    // 过滤低于最低阈值的候选人
    threshold = THRESHOLD_DEFAULT  // 默认 0.3
    return scored.filter(s => s.score >= threshold)
```

---

## 向后兼容性

本 BEP 定义的是协议首次发布的匹配算法，无现有数据兼容问题。

后续算法参数调整（如 $\alpha_R$、$\alpha_S$ 的修改）需通过新的 BEP 提出并遵循以下兼容性规则：

1. **参数调整**：调整后的匹配分数与原分数的偏差不应超过 **10%**，否则需经过 30 天过渡期；
2. **公式变更**：核心公式（余弦相似度部分）的修改需同时提供新旧算法的对照验证，确保不产生系统性偏差；
3. **新维度扩展**：若未来从六维扩展到更多维度，需保证六维向量子集仍可使用原算法计算，实现向后兼容。

---

## 安全考量

1. **零向量攻击**：恶意人才或企业可能提交全零雷达向量以触发边界条件。算法已内置零向量防御（返回分数 0），且全零雷达在数据录入时即被 Schema 验证拒绝（至少一个维度 > 0）；

2. **权重操纵**：恶意企业可能通过极端权重配置（如某维度权重设为 1.0，其余为 0）操纵匹配结果。建议设置单维度权重上限为 **0.4**（即任何单一维度权重不超过 40%），该限制可在 Schema 层面强制执行；

3. **声誉通胀**：恶意合谋者可能通过互相背书提升声誉分数以获取更高的 $\phi_R$。声誉计算（另见 BEP-0003）应引入时间衰减和背书去重机制来缓解此问题；

4. **精度溢出**：在链上实现时，浮点运算需转换为定点数（如 1e18 精度）。分子和分母的计算需注意中间值溢出问题，建议使用 SafeMath 库或 Solidity 0.8+ 的内置溢出保护；

5. **中心化风险**：参数默认值（$\alpha_R$、$\alpha_S$、阈值等）的修改权仅限于 DAO 治理合约，防止单方面篡改算法行为。

---

## 参考

- [Cosine Similarity - Wikipedia](https://en.wikipedia.org/wiki/Cosine_similarity)
- [TF-IDF Weighting Scheme](https://en.wikipedia.org/wiki/Tf%E2%80%93idf)
- [Compound Comptroller: Score Calculation](https://docs.comp.finance/contracts/comptroller/)
- [EIP-197: Precompiled contracts for optimal ate pairing check](https://eips.ethereum.org/EIPS/eip-197)
- BEP-0001: DAO-HR Matcher BEP 流程规范
- BEP-0003: 六维雷达定义规范
