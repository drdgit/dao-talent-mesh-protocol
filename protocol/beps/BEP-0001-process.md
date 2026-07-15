---
BEP: 0001
Title: DAO-HR Matcher BEP 流程规范
Author: DAO-HR Matcher 核心贡献者
Status: 草案
Type: 流程（Process Track）
Created: 2026-07-14
---

## 摘要

本提案（BEP-0001）定义了 DAO-HR Matcher 协议的 **BEP（Builder Enhancement Proposal）** 提案流程规范。BEP 是协议治理和迭代演进的核心机制，任何协议层面的变更 -- 包括数据标准定义、匹配算法修改、经济模型调整、新功能引入等 -- 均需通过标准化的 BEP 流程进行提出、评审、批准和实施。

本文档作为 **元提案（Meta-BEP）**，确立了 BEP 本身的运作规则，包括提案的分类体系、生命周期状态机、评审流程、治理投票机制和版本管理规范。

---

## 动机

在去中心化组织中，协议的演进需要透明、可追溯、可审计的决策流程。DAO-HR Matcher 作为一个链上人力资源匹配协议，其协议规则的变更直接影响：

1. **数据完整性**：Schema 的变更可能导致已有数据不兼容；
2. **匹配准确性**：算法参数的调整直接影响人才-岗位的匹配质量；
3. **经济安全**：质押机制和声誉模型的修改涉及参与者切身利益；
4. **协议可信度**：规则的透明变更流程增强社区对协议的信任。

没有标准化的提案流程，协议将面临以下风险：
- 变更缺乏社区共识，导致分叉；
- 技术决策缺乏文档化，增加后续维护成本；
- 重大变更未经充分审计即上线，引入安全漏洞；
- 治理过程不透明，降低参与者的信任和参与意愿。

因此，建立一套完善的 BEP 流程规范是 DAO-HR Matcher 协议治理的基础设施。

---

## 技术规格

### 1. BEP 编号规则

每个 BEP 被分配一个唯一的编号，格式为 `BEP-NNNN`：

- **NNNN**：四位数字，从 `0001` 开始递增；
- 编号由协议治理合约在提案提交时自动分配，确保唯一性和时序性；
- 已废弃或被替代的 BEP 编号不会被复用。

### 2. BEP 分类体系（Track）

| Track 编号 | Track 名称 | 适用范围 | 示例 |
|:----------:|:----------:|:--------:|:----:|
| 1 | 核心协议（Core） | 协议核心逻辑、智能合约、匹配算法 | 共识机制变更、质押模型调整 |
| 2 | 数据标准（Schema） | 数据结构、Schema 定义、字段变更 | 人才档案 Schema 新增字段 |
| 3 | 经济模型（Economic） | 代币经济学、激励机制、费用结构 | 声誉计算公式变更 |
| 4 | 治理流程（Governance） | 治理规则、投票机制、BEP 流程本身 | 投票门槛调整 |
| 5 | 接口规范（Interface） | API、SDK、前端交互规范 | RESTful API 新增端点 |
| 6 | 信息类（Informational） | 社区标准、指南、最佳实践 | 贡献者行为准则 |

### 3. BEP 生命周期状态机

```
                    ┌──────────┐
                    │  草案     │  (Draft)
                    │  (DRAFT) │
                    └────┬─────┘
                         │ 提交至协议
                         ▼
                    ┌──────────┐
                    │  评审     │  (Review)
                    │  (REVIEW)│
                    └────┬─────┘
                         │
                    ┌────┴──────────────────────┐
                    │                            │
                    ▼                            ▼
             ┌──────────┐                 ┌──────────┐
             │  最终评审 │  (Last Call)   │  已撤回  │  (Withdrawn)
             │ (LASTCALL)│                │(WITHDRAWN)│
             └────┬─────┘                 └──────────┘
                  │
                  ▼
             ┌──────────┐
             │  投票     │  (Vote)
             │  (VOTE)  │
             └────┬─────┘
                  │
             ┌────┴──────────────────────┐
             │                            │
             ▼                            ▼
      ┌──────────┐                 ┌──────────┐
      │  已批准   │  (Accepted)    │  已拒绝  │  (Rejected)
      │(ACCEPTED)│                 │(REJECTED)│
      └────┬─────┘                 └──────────┘
           │
           ▼
      ┌──────────┐
      │  已实施   │  (Implemented)
      │(IMPLEMENTED)│
      └────┬─────┘
           │
           ▼
      ┌──────────┐
      │  已激活   │  (Active)
      │  (ACTIVE)│
      └──────────┘
```

**状态说明：**

| 状态 | 说明 | 可转入状态 |
|:----:|:----:|:----------:|
| Draft | 作者编写提案阶段，非正式状态 | Review, Withdrawn |
| Review | 已提交至协议仓库，社区评审中 | Last Call, Withdrawn |
| Last Call | 最终评审窗口（7 天），无重大异议后进入投票 | Vote, Review |
| Vote | DAO 治理投票阶段（14 天） | Accepted, Rejected |
| Accepted | 投票通过，进入实施队列 | Implemented |
| Rejected | 投票未通过 | -（终态） |
| Implemented | 代码/数据变更已合入主分支 | Active |
| Active | 变更已部署至主网 | -（终态，或被后续 BEP 更新） |

### 4. 提案模板

每个 BEP 必须包含以下 YAML 前置元数据：

```yaml
---
BEP: <编号>
Title: <提案标题>
Author: <作者/贡献者 DID 或名称>
Status: <Draft | Review | Last Call | Vote | Accepted | Rejected | Withdrawn | Implemented | Active>
Type: <Core | Schema | Economic | Governance | Interface | Informational>
Created: <创建日期 YYYY-MM-DD>
Updated: <最后更新日期 YYYY-MM-DD>（可选）
Requires: <所依赖的其他 BEP 编号>（可选）
Replaces: <被本 BEP 替代的旧 BEP 编号>（可选）
---
```

### 5. 提案正文结构

```markdown
## 摘要
（一句话概述本提案的核心变更内容，不超过 200 字）

## 动机
（详细说明为什么需要本提案，当前存在什么问题，变更的必要性和紧迫性）

## 技术规格
（核心章节，包含详细的技术方案、数据结构定义、算法伪代码、接口设计等）

## 向后兼容性
（说明本提案对现有数据和合约的兼容性影响及迁移策略）

## 安全考量
（分析本提案可能引入的安全风险和缓解措施）

## 参考
（引用的相关文献、标准、代码仓库等）
```

### 6. 评审与投票规则

#### 评审阶段（Review）
- 时长：最少 **14 天**，可延长；
- 社区成员可在协议论坛或治理面板提交评审意见；
- 作者须在 7 日内回应所有实质性评审意见；
- 至少 **2 名核心贡献者（Core Contributor）** 审核后方可进入 Last Call。

#### 最终评审（Last Call）
- 时长：**7 天**，不可缩短；
- 仅接受针对最终版本的微小修正；
- 如发现重大问题，退回 Review 阶段。

#### 投票阶段（Vote）
- 时长：**14 天**；
- 投票权重 = 投票者的 `reputation` 评分；
- 通过阈值：
  - Core / Economic / Governance Track：需要 **>= 67%** 赞成票，且参与投票的声誉总量 >= 协议总声誉的 **15%**；
  - Schema / Interface Track：需要 **>= 60%** 赞成票，且参与投票的声誉总量 >= 协议总声誉的 **10%**；
  - Informational Track：无需投票，社区共识后直接 Accepted。

### 7. 版本管理

- BEP 文档以 Markdown 格式存储于协议仓库的 `protocol/beps/` 目录下；
- 文件命名规范：`BEP-NNNN-<kebab-case-title>.md`；
- 所有 BEP 的变更均通过 Git 提交记录追踪，每个状态转换对应一次提交；
- 已 Accepted 或 Active 的 BEP 不可修改正文内容，仅可通过后续 BEP 进行更新或替代。

---

## 向后兼容性

本 BEP 作为元提案，自协议创世区块起生效，无向后兼容性问题。

对于后续 BEP 中引入的数据结构变更，必须遵循以下兼容性原则：

1. **Schema 变更**：新增字段必须有默认值或标记为 optional，确保旧数据仍可通过验证；
2. **合约升级**：使用代理模式（Proxy Pattern），确保升级不中断现有业务；
3. **算法变更**：新旧算法需有并行的过渡期（至少 30 天），允许数据双重验证；
4. **废弃流程**：任何字段的废弃必须经过至少一个版本周期的 Deprecation Notice。

---

## 安全考量

1. **Sybil 攻击防御**：投票权重基于链上声誉评分，恶意创建多个身份的成本远高于可能的投票收益；
2. **提案审查**：Core / Economic Track 的提案必须经过至少一次外部安全审计后方可进入 Vote 阶段；
3. **紧急暂停**：治理合约内置紧急暂停机制（Timelock + Multisig），任何已 Accept 但发现安全问题的 BEP 可被紧急冻结实施；
4. **提案质押**：提案提交者需质押一定数量的协议代币，恶意提案（如spam、重复提案）将被罚没质押物；
5. **评审者激励**：参与评审的贡献者可获得协议代币奖励，激励高质量评审并防止审查懒惰。

---

## 参考

- [EIP-1: EIP Purpose and Guidelines](https://eips.ethereum.org/EIPS/eip-1)
- [BIP-2: BIP Process](https://github.com/bitcoin/bips/blob/master/bip-0002.mediawiki)
- [TIP-1: TIP Purpose and Guidelines](https://github.com/ethereum/tips/blob/master/tip-1.md)
- [Compound Governor Alpha](https://docs.comp.finance/contracts/governance/)
