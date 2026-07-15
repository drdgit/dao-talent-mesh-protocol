# DAO Talent Mesh Protocol

> 去中心化人才匹配协议 —— 能力存储在链上，信任通过验证建立。

[![AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![BEP Governance](https://img.shields.io/badge/Governance-BEP-orange.svg)](./beps/BEP-0001-process.md)
[![Test Coverage](https://img.shields.io/badge/Coverage-82%25-green.svg)](./tests)

---

## 什么是 DAO Talent Mesh？

DAO Talent Mesh 是一个**去中心化人才匹配协议**，灵感来源于 BitTorrent 协议的去中心化设计。

### 核心问题

- 大学教的技能落后市场需求 3-5 年
- 简历自我报告，造假成本低
- 大厂 PUA，小厂找不到人
- 灵活就业者缺乏基础设施和信用积累

### 解决方案

- **六维雷达**：AI 评估 + 社区背书 + 链上验证 = 可信能力画像
- **加权匹配**：可调节权重的余弦相似度算法，匹配精度远超关键词搜索
- **社区验证**：前同事/客户/用户的多元背书，虚假背书 Slash 惩罚
- **资源经济**：算力点（GPU/API/工具）作为质押和激励，规避监管风险
- **双轨结算**：法币 + 算力资源并行，智能合约自动执行

---

## 开源范围

### 🟢 开源（AGPL v3）

| 模块 | 说明 |
|------|------|
| `core/matching` | 加权余弦相似度匹配引擎 |
| `core/radar` | 六维雷达计算引擎 |
| `core/reputation` | 信誉评分与 Slash 系统 |
| `schemas/` | 数据标准（JSON Schema） |
| `contracts/abi` | 智能合约接口定义 |
| `sdks/` | JavaScript / Python SDK |
| `reference/` | 轻量级匹配节点参考实现 |
| `beps/` | 协议增强提案 |

### 🟡 闭源（官方服务）

- 企业认证服务
- 反作弊引擎
- 市场数据分析
- UI/前端界面

---

## 快速开始

### 安装 SDK

```bash
# JavaScript/TypeScript
npm install @daotalentmesh/sdk

# Python
pip install daotalentmesh
```

### 基础用法

```typescript
import { TalentMatcher } from '@daotalentmesh/sdk';

const matcher = new TalentMatcher({
  network: 'testnet',
  apiKey: 'your-api-key'
});

// 匹配人才与岗位
const results = await matcher.match({
  jobId: 'j1',
  options: {
    minSimilarity: 70,
    computeBoost: 50 // 消耗 50 算力点提升优先级
  }
});

console.log(results[0].similarity); // 91.2
```

### 运行本地节点

```bash
git clone https://github.com/daotalentmesh/protocol.git
cd protocol/reference/node
docker-compose up
```

---

## BEP 提案

协议演进通过 **BEP（协议增强提案）** 治理：

| BEP | 标题 | 状态 |
|-----|------|------|
| [BEP-0001](./beps/BEP-0001-process.md) | BEP 流程规范 | Active |
| [BEP-0002](./beps/BEP-0002-matching-algo.md) | 匹配算法规范 | Active |
| [BEP-0003](./beps/BEP-0003-radar-dimensions.md) | 六维雷达定义 | Active |
| [BEP-0004](./beps/BEP-0004-reputation.md) | 信誉系统规范 | Active |
| [BEP-0005](./beps/BEP-0005-endorsement.md) | 社区背书流程 | Active |
| [BEP-0006](./beps/BEP-0006-resource-economy.md) | 资源经济模型 | Active |

[查看全部 BEP →](./beps/)

---

## 贡献

我们欢迎所有形式的贡献！

- 🐛 [报告 Bug](https://github.com/.../issues)
- 💡 [提交功能请求](https://github.com/.../discussions)
- 📝 [改进文档](./docs/)
- 💻 [提交代码](./CONTRIBUTING.md)
- 🔒 [报告安全漏洞](./SECURITY.md)

详见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

---

## 文档

- [开源计划书](./open-source-plan.html) — 完整的开源战略文档
- [架构文档](./docs/architecture.md) — 系统设计说明
- [API 参考](./docs/api-reference.md) — GraphQL + REST API 手册
- [部署指南](./docs/deployment.md) — 节点部署教程
- [术语表](./docs/glossary.md) — 项目术语解释

---

## 社区

| 渠道 | 链接 |
|------|------|
| GitHub Discussions | [加入讨论](...) |
| Discord | [邀请链接](...) |
| Twitter | [@daotalentmesh](...) |
| 邮件列表 | [订阅](...) |

---

## 许可证

本项目采用 [GNU Affero General Public License v3.0](https://www.gnu.org/licenses/agpl-3.0.html)。

**核心原则**：
- 协议层完全开源，任何人可自由使用、修改、分发
- 衍生作品必须以 AGPL 开源（包括网络服务）
- 商业授权可作为替代方案，请联系 [business@daotalentmesh.org](mailto:business@daotalentmesh.org)

---

## 致谢

灵感来源：
- [BitTorrent Protocol](https://www.bittorrent.org/) — 去中心化网络设计的典范
- [Gitcoin](https://gitcoin.co/) — 链上人才匹配的先驱
- [Lens Protocol](https://www.lens.xyz/) — 社交图谱协议设计

---

<p align="center">
  <sub>Built with 💚 by the DAO Talent Mesh community</sub>
</p>
