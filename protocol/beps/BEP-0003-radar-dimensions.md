---
BEP: 0003
Title: 六维雷达定义规范
Author: DAO-HR Matcher 核心贡献者
Status: 草案
Type: 数据标准（Schema Track）
Created: 2026-07-14
Requires: BEP-0001
---

## 摘要

本提案（BEP-0003）定义了 DAO-HR Matcher 协议的核心评估模型 -- **六维雷达（6-Dimension Radar）**。六维雷达是人才能力评估和岗位需求表达的基础数据结构，由六个标准化维度组成：技术能力（Technical）、协作能力（Collaboration）、产出效率（Output）、链上活跃度（On-chain）、成长潜力（Growth）和可靠性（Reliability）。本规范详细定义了每个维度的语义含义、数据来源、计算公式、验证机制和更新策略。

---

## 动机

去中心化组织的招聘场景具有与传统 Web2 招聘显著不同的特征：

1. **匿名性**：贡献者往往以钱包地址或 DID 为标识，传统简历和面试参考有限；
2. **异步协作**：DAO 成员可能分布在全球各地，跨时区异步工作是常态；
3. **链上可验证**：大量贡献行为记录在区块链上，可被程序化地量化和验证；
4. **多维度评估**：优秀的链上贡献者需要同时具备技术能力和社区参与能力。

传统的单维度评分（如"工作经验年限"）无法有效刻画 DAO 贡献者的能力画像。需要一个多维度的、标准化的、可程序化计算的评估框架。

六维雷达模型的设计原则：
- **可量化**：每个维度都基于可获取的链上/链下数据计算；
- **标准化**：所有维度统一使用 0-100 的整数刻度，便于可视化和比较；
- **可解释**：每个维度的含义清晰明确，人才和企业都能理解；
- **可组合**：六个维度可被匹配算法（BEP-0002）灵活组合和加权；
- **防操纵**：每个维度的计算包含多重数据源和衰减机制，降低单点操纵风险。

---

## 技术规格

### 1. 维度总览

| 编号 | 维度英文名 | 维度中文名 | 英文缩写 | 取值范围 | 核心语义 |
|:----:|:----------:|:----------:|:--------:|:-------:|:--------:|
| D1 | Technical | 技术能力 | TEC | [0, 100] | 技术深度、代码质量、架构能力 |
| D2 | Collaboration | 协作能力 | COL | [0, 100] | 团队合作、沟通效率、社区参与 |
| D3 | Output | 产出效率 | OUT | [0, 100] | 交付速度、产出量、里程碑达成率 |
| D4 | On-chain | 链上活跃度 | ONC | [0, 100] | 链上交互频率、治理参与、DeFi 活跃度 |
| D5 | Growth | 成长潜力 | GRW | [0, 100] | 学习曲线、技能演进、技术跟进速度 |
| D6 | Reliability | 可靠性 | REL | [0, 100] | 承诺兑现率、稳定性、响应及时性 |

---

### 2. 各维度详细定义

#### D1 -- 技术能力（Technical）

**语义**：评估人才在所从事领域的技术深度、广度和实践能力。

**数据来源**（按权重排序）：

| 数据源 | 权重 | 说明 |
|:------:|:----:|:----:|
| 代码贡献 | 0.35 | GitHub/GitLab PR 数量、代码行数、Review 通过率 |
| 安全审计 | 0.20 | 参与的安全审计报告、发现漏洞数量和严重程度 |
| 技术写作 | 0.15 | 技术博客文章、RFC 提案、技术文档贡献 |
| 技术认证 | 0.15 | 链上技能凭证（SBT - Soulbound Token）持有情况 |
| 同行评议 | 0.15 | 来自其他技术人员的技能评价 |

**计算公式**：

$$
\text{TEC} = \min\left(100, \lfloor 0.35 \cdot S_{code} + 0.20 \cdot S_{audit} + 0.15 \cdot S_{writing} + 0.15 \cdot S_{cert} + 0.15 \cdot S_{peer} \rfloor \right)
$$

其中各子分数的计算：

**代码贡献子分 $S_{code}$**：

$$
S_{code} = \min\left(100, 20 \cdot \ln(1 + N_{merged\_prs}) + 15 \cdot \text{avg\_quality} + 10 \cdot \min(1, \frac{L_{total}}{10000})\right)
$$

- $N_{merged\_prs}$：已合并 PR 总数
- $\text{avg\_quality}$：PR 平均质量分（0-1，基于 Review 通过率和 CI 通过率计算）
- $L_{total}$：有效代码行数贡献总量

**安全审计子分 $S_{audit}$**：

$$
S_{audit} = \min\left(100, 25 \cdot N_{critical} + 15 \cdot N_{high} + 5 \cdot N_{medium} + N_{low}\right)
$$

- $N_{critical/high/medium/low}$：各严重级别的漏洞发现数量

**同行评议子分 $S_{peer}$**：

$$
S_{peer} = \frac{\sum_{i=1}^{N} w_i \cdot score_i}{\sum_{i=1}^{N} w_i} \times 20
$$

- $w_i$：评审者 $i$ 的声誉权重
- $score_i$：评审者 $i$ 给出的技术评分（1-5 分制）

**时间衰减**：

$$
\text{TEC}_{adjusted} = \text{TEC} \cdot \lambda_{age}
$$

$$
\lambda_{age} = e^{-\frac{t_{inactive}}{T_{half}}}
$$

- $t_{inactive}$：距最后一次技术贡献的天数
- $T_{half}$：半衰期，默认 **180 天**（技术能力的衰减周期较长）

---

#### D2 -- 协作能力（Collaboration）

**语义**：评估人才在团队协作、异步沟通、跨文化协调和社区参与方面的能力。

**数据来源**：

| 数据源 | 权重 | 说明 |
|:------:|:----:|:----:|
| 社区互动 | 0.30 | Discord/论坛发言数量、回复速度、建设性讨论比例 |
| 团队项目 | 0.25 | 参与团队项目的数量和规模、角色多样性 |
| 跨组织协作 | 0.20 | 跨 DAO/跨项目协作经历、社区组织角色 |
| 知识分享 | 0.15 | 帮助他人解决问题、导师行为、AMA/Workshop 参与 |
| 冲突解决 | 0.10 | 在治理讨论中的调和行为、建设性反对意见 |

**计算公式**：

$$
\text{COL} = \min\left(100, \lfloor 0.30 \cdot S_{community} + 0.25 \cdot S_{team} + 0.20 \cdot S_{cross} + 0.15 \cdot S_{mentor} + 0.10 \cdot S_{conflict} \rfloor \right)
$$

**社区互动子分 $S_{community}$**：

$$
S_{community} = \min\left(100, 15 \cdot \ln(1 + N_{messages}) + 10 \cdot R_{response} + 5 \cdot \frac{N_{constructive}}{N_{messages} + 1} \cdot 100\right)
$$

- $N_{messages}$：近 180 天内有效发言数
- $R_{response}$：回复响应率（已回复的提及/引用数 / 总被提及数）
- $N_{constructive}$：被评为建设性的发言数（基于社区投票机制）

**时间衰减**：

$$
T_{half} = 90 \text{ 天}
$$

协作能力衰减较快，持续参与是维持高分的关键。

---

#### D3 -- 产出效率（Output）

**语义**：评估人才的任务交付速度、产出稳定性、里程碑达成率和整体产出量。

**数据来源**：

| 数据源 | 权重 | 说明 |
|:------:|:----:|:----:|
| 任务完成率 | 0.35 | Dework/Gitcoin/链上 Bounties 任务完成情况 |
| 交付速度 | 0.25 | 任务从认领到交付的平均时长 |
| 里程碑达成 | 0.20 | 项目里程碑按期完成率 |
| 产出一致性 | 0.20 | 产出频率的方差（越稳定越高分） |

**计算公式**：

$$
\text{OUT} = \min\left(100, \lfloor 0.35 \cdot S_{completion} + 0.25 \cdot S_{speed} + 0.20 \cdot S_{milestone} + 0.20 \cdot S_{consistency} \rfloor \right)
$$

**任务完成率子分 $S_{completion}$**：

$$
S_{completion} = \frac{N_{completed}}{N_{accepted} + N_{completed}} \times 100
$$

- $N_{completed}$：已完成任务数
- $N_{accepted}$：已认领但未完成任务数

**交付速度子分 $S_{speed}$**：

$$
S_{speed} = \max\left(0, 100 - \frac{avg\_duration}{SLA\_baseline} \times 50\right)
$$

- $avg\_duration$：平均任务交付时长（天）
- $SLA\_baseline$：基准交付周期，默认 **7 天**

**产出一致性子分 $S_{consistency}$**：

$$
S_{consistency} = \max\left(0, 100 - 10 \cdot \sigma_{output\_interval}\right)
$$

- $\sigma_{output\_interval}$：产出间隔的标准差（周）

**时间衰减**：

$$
T_{half} = 60 \text{ 天}
$$

产出效率的衰减较快，强调持续稳定的产出。

---

#### D4 -- 链上活跃度（On-chain）

**语义**：基于链上数据量化评估人才的 Web3 原生程度和链上参与度。这是 DAO-HR Matcher 协议区别于传统 HR 系统的核心差异化维度。

**数据来源**：

| 数据源 | 权重 | 说明 |
|:------:|:----:|:----:|
| 治理参与 | 0.30 | DAO 提案投票频率、委托投票、Snapshot/Governor 参与 |
| 合约交互 | 0.25 | 与协议合约的直接交互次数和类型多样性 |
| DeFi 活跃度 | 0.15 | DeFi 协议使用深度（AMM、借贷、质押等） |
| NFT/POAP | 0.15 | 链上身份凭证持有（NFT、POAP、SBT 等） |
| 跨链活动 | 0.15 | 多链操作经历、桥接使用、跨链治理参与 |

**计算公式**：

$$
\text{ONC} = \min\left(100, \lfloor 0.30 \cdot S_{gov} + 0.25 \cdot S_{contract} + 0.15 \cdot S_{defi} + 0.15 \cdot S_{nft} + 0.15 \cdot S_{xchain} \rfloor \right)
$$

**治理参与子分 $S_{gov}$**：

$$
S_{gov} = \min\left(100, 10 \cdot N_{votes} + 20 \cdot N_{proposals} + 15 \cdot N_{delegated} + 5 \cdot R_{participation}\right)
$$

- $N_{votes}$：参与的链上投票数
- $N_{proposals}$：提交的提案数
- $N_{delegated}$：委托他人投票的次数
- $R_{participation}$：参与率（参与投票数 / 总投票轮次）

**合约交互子分 $S_{contract}$**：

$$
S_{contract} = \min\left(100, 5 \cdot N_{unique\_contracts} + 3 \cdot N_{tx\_types}\right)
$$

- $N_{unique\_contracts}$：交互过的独立合约数量
- $N_{tx\_types}$：不同交易类型的数量（transfer, approve, swap, stake 等）

**跨链活动子分 $S_{xchain}$**：

$$
S_{xchain} = \min\left(100, 20 \cdot N_{chains}\right)
$$

- $N_{chains}$：活跃过的链数量（最多计 5 条链）

**时间衰减**：

$$
T_{half} = 120 \text{ 天}
$$

链上活跃度的衰减适中，反映链上行为的持续性。

---

#### D5 -- 成长潜力（Growth）

**语义**：评估人才的学习曲线、技能演进速度和对新技术的适应能力。这是一个面向未来的维度，关注趋势而非绝对值。

**数据来源**：

| 数据源 | 权重 | 说明 |
|:------:|:----:|:----:|
| 技能演进 | 0.35 | 技术栈的扩展速度、新语言/框架的学习频率 |
| 项目复杂度递增 | 0.25 | 参与项目的复杂度和影响力是否呈上升趋势 |
| 学习信号 | 0.20 | 参加的课程/Workshop、学习凭证、技术会议参与 |
| 导师评价 | 0.20 | 来自高级贡献者/导师对成长速度的评价 |

**计算公式**：

$$
\text{GRW} = \min\left(100, \lfloor 0.35 \cdot S_{evolution} + 0.25 \cdot S_{complexity} + 0.20 \cdot S_{learning} + 0.20 \cdot S_{mentor} \rfloor \right)
$$

**技能演进子分 $S_{evolution}$**：

$$
S_{evolution} = \min\left(100, \frac{N_{new\_skills\_12m}}{N_{total\_skills}} \times 50 + \text{tech\_recency} \times 50\right)
$$

- $N_{new\_skills\_12m}$：近 12 个月内新增的技术栈/技能数量
- $N_{total\_skills}$：累计技能总数
- $\text{tech\_recency}$：最近一次使用/学习新技术的时效性（0-1）

**项目复杂度递增子分 $S_{complexity}$**：

$$
S_{complexity} = \min\left(100, 30 \cdot \frac{C_{recent} - C_{past}}{C_{past} + 1} + 50\right)
$$

- $C_{recent}$：近 6 个月参与项目的平均复杂度评分
- $C_{past}$：此前 6 个月参与项目的平均复杂度评分
- 复杂度评分基于项目 star 数、合约代码行数、TVL 等指标综合计算

**时间衰减**：

$$
T_{half} = 365 \text{ 天}
$$

成长潜力的衰减周期最长，因为成长趋势是一个长期信号。

---

#### D6 -- 可靠性（Reliability）

**语义**：评估人才的承诺兑现率、合作稳定性和响应及时性。这是衡量长期合作价值的关键维度。

**数据来源**：

| 数据源 | 权重 | 说明 |
|:------:|:----:|:----:|
| 承诺兑现率 | 0.35 | 已完成承诺 / 总承诺数（含 Bounties、Retroactive Funding） |
| 合作稳定性 | 0.25 | 平均合作持续时间、连续参与项目的数量 |
| 响应及时性 | 0.20 | 消息回复速度、紧急事件的响应率 |
| 声誉记录 | 0.20 | 是否存在声誉惩罚记录（Slashing、争议仲裁结果） |

**计算公式**：

$$
\text{REL} = \min\left(100, \lfloor 0.35 \cdot S_{promise} + 0.25 \cdot S_{stability} + 0.20 \cdot S_{response} + 0.20 \cdot S_{reputation} \rfloor \right)
$$

**承诺兑现率子分 $S_{promise}$**：

$$
S_{promise} = \frac{N_{fulfilled}}{N_{committed}} \times 100
$$

- $N_{fulfilled}$：已兑现的承诺数量（按时完成且通过验收）
- $N_{committed}$：总承诺数量（认领但未完成的不计入分子）

**合作稳定性子分 $S_{stability}**：

$$
S_{stability} = \min\left(100, \frac{avg\_duration_{months}}{6} \times 40 + \frac{N_{consecutive\_projects}}{5} \times 60\right)
$$

- $avg\_duration_{months}$：平均单次合作持续时长（月）
- $N_{consecutive\_projects}$：连续参与的项目数量

**响应及时性子分 $S_{response}$**：

$$
S_{response} = \min\left(100, 50 \cdot e^{-\frac{avg\_response\_hours}{24}} + 25 \cdot R_{emergency})
$$

- $avg\_response\_hours$：平均响应时间（小时）
- $R_{emergency}$：紧急事件响应率

**声誉记录子分 $S_{reputation}$**：

$$
S_{reputation} = \max\left(0, 100 - N_{slashing} \times 25 - N_{disputes\_lost} \times 15\right)
$$

- $N_{slashing}$：历史被 Slashing 的次数
- $N_{disputes\_lost}$：在争议仲裁中败诉的次数

**时间衰减**：

$$
T_{half} = 270 \text{ 天}
$$

可靠性的衰减周期较长，反映长期合作信誉的稳定性。

---

### 3. 综合更新策略

#### 3.1 更新频率

| 维度 | 建议更新频率 | 数据新鲜度要求 |
|:----:|:------------:|:-------------:|
| Technical | 每 30 天 | 90 天内有效 |
| Collaboration | 每 14 天 | 30 天内有效 |
| Output | 每 14 天 | 30 天内有效 |
| On-chain | 每 7 天 | 14 天内有效（链上数据实时性高） |
| Growth | 每 90 天 | 180 天内有效 |
| Reliability | 每 30 天 | 90 天内有效 |

#### 3.2 数据聚合窗口

每个维度的计算使用 **滑动窗口** 聚合数据：

- 短期窗口（30 天）：近期行为的即时反映，权重 40%
- 中期窗口（180 天）：稳定表现的度量，权重 40%
- 长期窗口（365 天）：历史趋势的参考，权重 20%

$$
V_{final} = 0.4 \cdot V_{short} + 0.4 \cdot V_{medium} + 0.2 \cdot V_{long}
$$

#### 3.3 初始值策略

新加入协议的人才，尚未积累足够历史数据时：

- 所有维度初始值设为 **30**（非零基础分，反映注册即参与的态度）
- 随着数据积累，初始值逐渐被实际计算值替代
- 当有效数据点 >= 5 个时，完全使用计算值
- 当有效数据点 < 5 个时，使用混合公式：

$$
V_{hybrid} = \frac{N_{data}}{5} \cdot V_{calculated} + \frac{5 - N_{data}}{5} \times 30
$$

---

### 4. 可视化规范

六维雷达在 UI 中应以正六边形雷达图展示，遵循以下规范：

- **方向**：上方为 D1（Technical），顺时针依次为 D2-Col、D3-Out、D4-OnC、D5-Grw、D6-Rel
- **颜色**：每个维度使用固定颜色编码
  - D1 Technical: `#3B82F6`（蓝色）
  - D2 Collaboration: `#10B981`（绿色）
  - D3 Output: `#F59E0B`（琥珀色）
  - D4 On-chain: `#8B5CF6`（紫色）
  - D5 Growth: `#EF4444`（红色）
  - D6 Reliability: `#06B6D4`（青色）
- **刻度**：同心六边形标记 20、40、60、80、100 五个刻度线
- **标签**：维度名同时展示英文缩写和中文全称

---

## 向后兼容性

本 BEP 定义的是协议首次发布的六维雷达模型，无现有数据兼容问题。

未来可能的维度扩展（如从六维扩展到八维或更多）需遵循：

1. **新增维度**：新维度必须追加在第六维度之后，不可插入中间位置；
2. **维度废弃**：不建议废弃已有维度，但可将其权重设为 0；
3. **计算公式变更**：任何子分数公式或权重的修改需通过新 BEP 提出，且变更幅度不超过 20%；
4. **数据迁移**：旧数据结构仍可被解析为新结构（缺失维度默认值为 0 或继承最近的计算值）。

---

## 安全考量

1. **女巫攻击**：恶意用户可能通过创建多个钱包互相背书来提升各维度分数。缓解措施：
   - 背书权重与背书人声誉挂钩（声誉为 0 的钱包背书无效）；
   - 同一 IP/设备指纹下的多账户降权处理；
   - 链上交互的多样性和深度比总量更重要（防止单一链上行为刷分）；

2. **数据源篡改**：链下数据（如 GitHub PR 统计）可能被人为伪造。缓解措施：
   - 优先使用链上可验证数据源；
   - 链下数据需通过去中心化预言机（如 ENS、Gitcoin Passport）交叉验证；
   - 异常数据点自动标记并降权；

3. **隐私保护**：六维雷达数据的计算可能涉及敏感行为数据。缓解措施：
   - 计算过程使用零知识证明（ZKP）技术，仅暴露最终分数，不暴露原始数据；
   - 用户可选择性地展示/隐藏各维度分数；
   - 原始数据仅在用户授权范围内被访问；

4. **分数操纵（Targeting）**：人才可能针对特定岗位的需求定向刷分。缓解措施：
   - 维度分数的计算包含时间衰减，短期刷分效果有限；
   - 引入随机审计机制，定期验证高分数据的真实性；
   - 多维度综合评估降低单一维度操纵的收益。

---

## 参考

- [Gitcoin Passport Score](https://passport.gitcoin.co/)
- [POAP Attendance Tokens](https://poap.xyz/)
- [SBT (Soulbound Token) - EIP-5192](https://eips.ethereum.org/EIPS/eip-5192)
- [SourceCred: A credence system for open communities](https://sourcecred.io/)
- [Dework: Trello for DAOs](https://dework.xyz/)
- BEP-0001: DAO-HR Matcher BEP 流程规范
- BEP-0002: 人才-岗位匹配算法规范
