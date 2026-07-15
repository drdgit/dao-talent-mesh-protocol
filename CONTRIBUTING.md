# DAO Talent Mesh 贡献者指南

> 感谢你对 DAO Talent Mesh 的兴趣！本指南帮助你快速成为社区贡献者。

## 🚀 快速开始

### 1. 环境准备

```bash
# 克隆仓库
git clone https://github.com/daotalentmesh/protocol.git
cd protocol

# 安装依赖
npm install

# 运行测试
npm test

# 启动本地开发服务器
npm run dev
```

### 2. 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 核心逻辑 | TypeScript | 匹配引擎、雷达计算、信誉系统 |
| 智能合约接口 | Solidity (OpenZeppelin) | 合约 ABI、事件定义 |
| 测试 | Jest + ts-jest | 单元测试、集成测试 |
| 文档 | Markdown + Mermaid | BEP 提案、API 文档 |
| 参考节点 | Node.js / Rust | 轻量级匹配节点 |

---

## 📝 如何贡献

### 报告 Bug

1. 先搜索现有 Issues，确认未被报告
2. 使用 [Bug 报告模板](.github/ISSUE_TEMPLATE/bug_report.md) 创建 Issue
3. 包含：复现步骤、期望行为、实际行为、环境信息

### 提交功能请求

1. 在 [Discussions](https://github.com/.../discussions) 发起讨论
2. 获得社区支持后，创建 BEP 提案（见下方 BEP 流程）
3. BEP 被接受后，开始编码

### 提交代码

```bash
# 1. Fork 仓库

# 2. 创建功能分支
git checkout -b feature/bep-XXX-short-description

# 3. 编码（遵循下方代码规范）

# 4. 提交前检查
npm run lint
npm run test
npm run build

# 5. 提交 Commit（遵循 Conventional Commits）
git commit -m "feat(matching): add cross-chain skill dimension

- 新增 cross_chain 维度到雷达计算
- 支持 Ethereum、Solana、Cosmos 经验值映射
- 更新 BEP-0003 文档

Closes #456"

# 6. 推送到 Fork
git push origin feature/bep-XXX-short-description

# 7. 创建 Pull Request
```

---

## 🏛️ BEP 提案流程

任何对核心协议的修改都必须通过 BEP（协议增强提案）。

### BEP 类型

| 类型 | 编号范围 | 说明 |
|------|----------|------|
| Core | 1-99 | 核心协议变更 |
| Interface | 100-199 | API/SDK 接口变更 |
| Standard | 200-299 | 数据标准变更 |
| Process | 300-399 | 治理流程变更 |
| Economic | 400-499 | 经济模型变更 |
| Informational | 500+ | 信息性文档 |

### 提交流程

1. **前置讨论**：在 Discussions 发起非正式讨论，收集反馈
2. **创建草案**：复制 [BEP-template.md](BEP-template.md)，填写后提交 PR 到 `beps/` 目录
3. **社区审议**：PR 进入 Review 状态，至少开放 14 天讨论
4. **投票表决**：社区通过质押算力点进行加权投票（阈值：60% 支持）
5. **实施开发**：投票通过后，提交代码实现
6. **安全审核**：Core/Economic 类型需额外 7-30 天安全审核期
7. **合并生效**：审核通过后合并至主分支，30 天内全网节点升级

---

## 🎨 代码规范

### TypeScript 规范

- 使用 **strict mode**
- 所有公共函数必须有 JSDoc 注释
- 类型定义优先使用 `interface` 而非 `type`
- 避免 `any`，必须使用 `unknown` + 类型守卫

```typescript
/**
 * 计算两个雷达向量之间的加权余弦相似度
 * @param a - 人才雷达向量
 * @param b - 岗位雷达向量
 * @param weights - 维度权重配置
 * @returns 相似度分数 (0-100)
 */
function computeWeightedCosineSimilarity(
  a: RadarVector,
  b: RadarVector,
  weights: DimensionWeights
): number {
  // implementation
}
```

### Commit 规范（Conventional Commits）

```
<type>(<scope>): <subject>

<body>

<footer>
```

**Type**：
- `feat`：新功能
- `fix`：Bug 修复
- `docs`：文档变更
- `style`：代码格式（不影响功能）
- `refactor`：重构
- `test`：测试相关
- `chore`：构建/工具变更

**Scope**：`matching` | `radar` | `reputation` | `sdk` | `contracts` | `docs`

**示例**：
```
feat(matching): add on-chain activity weight adjustment

- 链上活跃度权重根据网络总活跃度动态调整
- 当网络活跃度 > 80% 时，权重降低 20%
- 新增 unit test 覆盖 3 个边界场景

Refs: BEP-0003
```

### 测试规范

- 核心模块覆盖率必须 >= 80%
- 所有 Bug 修复必须包含回归测试
- 使用 Given-When-Then 格式命名测试

```typescript
describe('computeWeightedCosineSimilarity', () => {
  it('given identical vectors when computing similarity then returns 100', () => {
    // ...
  });

  it('given orthogonal vectors when computing similarity then returns 0', () => {
    // ...
  });
});
```

---

## 🏆 贡献者激励

| 贡献类型 | 激励 | 说明 |
|----------|------|------|
| BEP 被采纳（Core/Interface） | 5,000 算力点 | 对协议有实质影响 |
| BEP 被采纳（Standard/Process） | 2,000 算力点 | 标准和流程类 |
| 代码合并（核心模块） | 1,000-3,000 算力点 | 按复杂度评估 |
| 代码合并（SDK/工具） | 500-1,500 算力点 | 按影响范围评估 |
| 安全漏洞（Critical） | 10,000 算力点 | 可导致资金损失 |
| 安全漏洞（High） | 5,000 算力点 | 可导致数据泄露 |
| 文档改进 | 100-500 算力点 | 按质量评估 |
| 测试用例补充 | 200-800 算力点 | 提高覆盖率 |

### 等级制度

| 等级 | 条件 | 权限 |
|------|------|------|
| Contributor | 任意 PR 被合并 | 提交 PR、参与讨论 |
| Core Contributor | 累计 >= 10,000 算力点 | PR Review 权限 |
| Maintainer | 累计 >= 50,000 算力点 | 合并权限、发布权限 |
| BEP Editor | 社区投票选出 | BEP 流程管理 |

---

## 🔒 安全披露

**请勿在公开 Issues 中披露安全漏洞！**

- 发送加密邮件至：`security@daotalentmesh.org`
- PGP 公钥：[SECURITY.md](SECURITY.md)
- 我们承诺 48 小时内确认 receipt
- 修复后公开致谢并发放赏金

---

## 💬 社区渠道

| 渠道 | 用途 | 链接 |
|------|------|------|
| GitHub Discussions | 技术讨论、BEP 前置讨论 | [讨论区](...) |
| Discord | 实时交流、开发者支持 | [邀请链接](...) |
| 论坛 | 长篇讨论、提案展示 | [论坛](...) |
| 邮件列表 | 重要公告、BEP 通知 | [订阅](...) |

---

## 📄 行为准则

本项目遵循 [Contributor Covenant](https://www.contributor-covenant.org/) 行为准则。

核心原则：
- 尊重每一位参与者，无论其经验水平
- 接受建设性批评，优雅地处理分歧
- 关注社区利益，而非个人利益
- 对骚扰、歧视、侮辱行为零容忍

违规举报：`conduct@daotalentmesh.org`

---

## 📚 推荐阅读

- [BEP-0001: BEP 流程规范](beps/BEP-0001-process.md)
- [BEP-0002: 匹配算法规范](beps/BEP-0002-matching-algo.md)
- [架构文档](docs/architecture.md)
- [API 参考手册](docs/api-reference.md)
- [术语表](docs/glossary.md)

---

## ❓ 常见问题

**Q: 我需要签署 CLA 吗？**
A: 是的。提交 PR 时，系统会自动要求你签署贡献者许可协议（CLA），将代码版权转让给 DAO Talent Mesh 基金会。

**Q: 我是学生/初学者，可以贡献吗？**
A: 当然可以！我们标记了 `good-first-issue` 的 Issue 特别适合新手。文档改进、测试补充也是极好的起点。

**Q: 贡献的代码会被用于商业产品吗？**
A: 是的。所有贡献的代码在 AGPL v3 下开源，基金会同时保留商业授权的权利。这是 Monorepo 模式的常见做法。

**Q: 我可以 Fork 后做闭源产品吗？**
A: 不可以（除非购买商业授权）。AGPL v3 要求所有衍生作品必须同样以 AGPL 开源。如果提供网络服务，也必须开源服务端代码。

---

**再次感谢你的贡献！** 🙏

如有问题，随时在 Discussions 中提问。
