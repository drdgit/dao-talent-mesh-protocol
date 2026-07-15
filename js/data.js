const AppData = {
    resourceUnit: '算力点',
    resourceTypes: {
        gpu: { label: 'GPU 小时', icon: '🖥️', desc: '企业提供的 GPU 算力时长' },
        api: { label: 'API 额度', icon: '🔌', desc: '大模型 API 调用额度' },
        tool: { label: '工具订阅', icon: '🛠️', desc: '即梦/设计工具等订阅额度' }
    },
    totalResources: '8,450,000',
    resourcesBurned: '1,230,000',
    resourcesStaked: '3,670,000',

    userResources: 12500,

    dimensions: [
        { key: 'technical', label: '专业技能', weight: 0.25 },
        { key: 'collaboration', label: '协作能力', weight: 0.15 },
        { key: 'output', label: '产出质量', weight: 0.20 },
        { key: 'onchain', label: '链上活跃度', weight: 0.15 },
        { key: 'growth', label: '学习能力', weight: 0.15 },
        { key: 'reliability', label: '可靠性', weight: 0.10 }
    ],

    // ==================== 社区背书数据 ====================
    endorsementTypes: {
        ex_colleague: { label: '前同事', desc: '曾与目标有直接工作合作关系', icon: '🤝' },
        client: { label: '客户', desc: '曾作为客户/甲方与目标合作', icon: '💼' },
        friend: { label: '同行/朋友', desc: '行业内有交集但无直接利益关系', icon: '👥' },
        user: { label: '产品用户', desc: '使用过目标参与的产品或服务', icon: '📱' }
    },

    // 利益冲突规则
    endorsementRules: {
        conflict_period: 6,
        min_interaction: 3,
        min_stake: 200,               // 提交背书需质押 200 算力点（防刷）
        slash_amount: 800,             // 被证实虚假背书 → slash 800 算力点
        accuracy_weight: 0.3,
        max_per_target: 20,
        cooldown_days: 90
    },

    // 社区背书样本数据
    endorsements: [
        {
            id: 'eb1', targetType: 'talent', targetId: 't1', targetName: '林晓峰',
            endorser: '0x4f5a...2c8d', endorserName: '张明（前同事）', relation: 'ex_colleague',
            cooperationPeriod: '2022-2024 · Aurora DeFi Labs · 同一项目组',
            tags: ['安全意识强', '交付准时', '代码规范'], rating: 93,
            content: '一起做借贷协议清算模块重构时认识的。他不是那种只写代码的工程师，是真的会主动找安全隐患的人。有次半夜发现一个潜在漏洞，连夜修复了才报告。离职后我们还保持着联系，技术方面是我见过最靠谱的。',
            evidence: ['GitHub PR 记录: 42 contributions', '链上工时合约: 0xdeploy...hash', 'Slack 工作日志可查'],
            upvotes: 23, downvotes: 1, verified: true, verifiedBy: '0x9d8e...7a3b',
            createdAt: '2025-09-15', stake: 200
        },
        {
            id: 'eb2', targetType: 'talent', targetId: 't1', targetName: '林晓峰',
            endorser: '0x7c8d...3e1f', endorserName: 'DeBank 安全团队（客户）', relation: 'client',
            cooperationPeriod: '2024 · DeBank 安全审计项目',
            tags: ['审计专业', '报告详实', '建议务实'], rating: 90,
            content: '我们请他做外部安全审计，报告质量远超预期。不光列了问题，每个漏洞都给了修复方案和 PoC。不是那种堆字数的模板报告，是真的深入理解了业务逻辑。',
            evidence: ['审计报告链上存证: 0xaudit...hash', '合同交易记录可查'],
            upvotes: 18, downvotes: 0, verified: true, verifiedBy: '0x5a1b...9d3e',
            createdAt: '2025-11-20', stake: 200
        },
        {
            id: 'eb3', targetType: 'talent', targetId: 't1', targetName: '林晓峰',
            endorser: '0x2a3b...5c6d', endorserName: '匿名同行（朋友）', relation: 'friend',
            cooperationPeriod: '无直接合作 · 通过以太坊开发者社区认识',
            tags: ['技术交流活跃', '乐于分享'], rating: 85,
            content: '在几个 ETH Dev 社区频道里认识的。经常看到他回答别人的技术问题，回答质量很高不是那种套话。也分享过几篇合约安全相关的文章，不是水文。',
            evidence: ['社区发言记录可查', 'Discord 频道活跃度', '发表文章链上存证'],
            upvotes: 12, downvotes: 0, verified: false, createdAt: '2026-03-10', stake: 200
        },
        {
            id: 'eb4', targetType: 'talent', targetId: 't2', targetName: '陈思雨',
            endorser: '0x8d9e...1a2b', endorserName: 'NFT 创作者（产品用户）', relation: 'user',
            cooperationPeriod: '2024-2025 · 使用 Nebula NFT 市场',
            tags: ['懂用户', '需求精准', '响应快'], rating: 92,
            content: '作为 NFT 创作者，经历过 v1 到 v3 的产品迭代。v3 的创作者后台好用太多了，版税自动化终于不需要手动提现了。有次在 Discord 提了个小需求，第二天就收到回复说排进下个迭代了。产品经理本人不一定直接处理，但团队响应很快说明管理到位。',
            evidence: ['NFT 市场使用记录', 'Discord 对话截图哈希'],
            upvotes: 31, downvotes: 2, verified: true, verifiedBy: '0x3e7f...1a8c',
            createdAt: '2026-01-05', stake: 200
        },
        {
            id: 'eb5', targetType: 'talent', targetId: 't5', targetName: '刘浩然',
            endorser: '0x6b7c...4d5e', endorserName: 'DAO 成员（前同事）', relation: 'ex_colleague',
            cooperationPeriod: '2023-2024 · Protocol Zero 社区运营',
            tags: ['执行力强', '数据敏感', '有时激进'], rating: 82,
            content: '一起做过 Protocol Zero 早期的社区搭建。增长数据确实漂亮，但说实话有时候为了 KPI 会做一些短期有效但长期可能有损社区健康的活动。比如激励计划带来的很多羊毛党地址。人品没问题，但做事风格需要看场景。',
            evidence: ['社区活动链上记录', 'Discord 运营日志'],
            upvotes: 15, downvotes: 3, verified: true, verifiedBy: '0x7a3f...9e2d',
            createdAt: '2025-08-18', stake: 200
        },
        // ===== 企业背书 =====
        {
            id: 'eb6', targetType: 'company', targetId: 'c1', targetName: 'Aurora DeFi Labs',
            endorser: '0x9e1f...3b5a', endorserName: '前员工（离职 > 6月）', relation: 'ex_colleague',
            cooperationPeriod: '2021-2024 · 高级后端工程师',
            tags: ['技术氛围好', '管理透明', '远程友好'], rating: 88,
            content: '待了三年多，技术团队整体水平很高。工资从没拖延过，离职时质押的算力点两天内就退还了。唯一的不满是文档管理比较混乱，新人上手周期偏长。但整体来说在 Web3 公司里算待遇和文化的 top 档了。',
            evidence: ['链上劳动合同: 0xcontract...hash', '工资发放记录可查', '离职 > 6个月'],
            upvotes: 34, downvotes: 1, verified: true, verifiedBy: '0x2b8e...6c1a',
            createdAt: '2025-10-22', stake: 200
        },
        {
            id: 'eb7', targetType: 'company', targetId: 'c1', targetName: 'Aurora DeFi Labs',
            endorser: '0x3c4d...7e8f', endorserName: 'DeFi 用户（产品用户）', relation: 'user',
            cooperationPeriod: '2023至今 · 借贷协议活跃用户',
            tags: ['产品稳定', 'UI 体验好', 'Gas 优化好'], rating: 91,
            content: '用了快两年的借贷协议，没出过一次安全事故。清算机制设计得也比较合理，极端行情下没有出现大规模清算失误。比起同类产品 Gas 消耗明显低很多。唯一的问题是新手引导做得一般，第一次用需要看教程才能搞明白。',
            evidence: ['链上交互记录可查', '贷款+清算历史'],
            upvotes: 47, downvotes: 3, verified: true, verifiedBy: '0x5a1b...9d3e',
            createdAt: '2026-02-14', stake: 200
        },
        {
            id: 'eb8', targetType: 'company', targetId: 'c2', targetName: 'Nebula NFT',
            endorser: '0x5e6f...8a1b', endorserName: '前合作方（客户）', relation: 'client',
            cooperationPeriod: '2024 · NFT 跨链桥项目外包',
            tags: ['产品清晰', '付款准时', '需求有时变'], rating: 79,
            content: '作为外包方合作过一个跨链桥项目。付款方面没话说，三个里程碑全部按时打款。但需求变更次数偏多（前后改了 4 轮），对工期影响比较大。建议后续合作前把需求文档锁得更死一些。',
            evidence: ['合同链上存证', '付款记录可查', '里程碑验收记录'],
            upvotes: 19, downvotes: 5, verified: true, verifiedBy: '0x7a3f...9e2d',
            createdAt: '2025-12-08', stake: 200
        },
        {
            id: 'eb9', targetType: 'company', targetId: 'c4', targetName: 'Cipher Analytics',
            endorser: '0x1a2b...4c5d', endorserName: '匿名安全研究员（同行）', relation: 'friend',
            cooperationPeriod: '无直接合作 · 多个安全社区活跃成员',
            tags: ['行业标杆', '报告权威', '门槛高'], rating: 96,
            content: '做过十几年安全，在这个圈子里 Cipher 的审计报告是公认的顶级。他们的漏洞赏金计划给的钱也最多，不过通过率确实低——但反过来也说明他们的标准不是走过场。团队里好几个都是从传统安全大厂出来的。',
            evidence: ['审计报告公开记录', '漏洞赏金平台记录', '安全社区活跃度'],
            upvotes: 52, downvotes: 0, verified: true, verifiedBy: '0x9d8e...7a3b',
            createdAt: '2026-04-01', stake: 200
        }
    ],

    talents: [
        {
            id: 't1', name: '林晓峰', role: '智能合约工程师', wallet: '0x7a3f...9e2d', avatar: '林',
            radar: { technical: 92, collaboration: 78, output: 88, onchain: 95, growth: 85, reliability: 90 },
            reputation: 94, earnedResources: 28400, stakedResources: 5000,
            resume: [
                { label: '工作年限', value: '5年', verified: false, verifiedBy: null, source: 'self' },
                { label: '主导项目', value: '12个', verified: true, verifiedBy: '0x4f5a...2c8d（前同事）', source: 'endorser' },
                { label: '审计通过', value: '8次', verified: true, verifiedBy: '链上审计记录', source: 'onchain' },
                { label: '漏洞赏金', value: '$34,500', verified: true, verifiedBy: 'Immunefi 平台', source: 'onchain' },
                { label: 'GitHub Stars', value: '2.4k', verified: false, verifiedBy: null, source: 'self' }
            ],
            portfolio: [
                { title: 'DeFi 借贷协议核心合约', desc: 'TVL $120M 的借贷协议清算模块重构', meta: 'Solidity · 2025', icon: '⚡' },
                { title: '跨链桥安全中间件', desc: '实现多签验证与门限加密方案', meta: 'Rust · 2024', icon: '🔗' },
                { title: 'DAO 治理工具集', desc: '链上投票与委托治理的完整 SDK', meta: 'TypeScript · 2024', icon: '🏛️' }
            ],
            reviews: [
                { author: '0x3b2a...1c4f', rating: '★★★★★', text: '代码质量极高，安全意识强，是我们团队最可靠的合约开发者。' },
                { author: '0x9d8e...7a3b', rating: '★★★★☆', text: '技术深度没得说，沟通时可以更主动一些。' },
                { author: '0x1f2c...8e5d', rating: '★★★★★', text: '在紧急安全响应中表现卓越，24小时内定位并修复关键漏洞。' }
            ],
            resources: [
                { name: 'ETH', value: '24.5', change: '+12%', up: true },
                { name: '算力点', value: '28,400', change: '+45%', up: true },
                { name: 'GPU 小时', value: '1,840', change: '-3%', up: false },
                { name: '治理参与度', value: '87%', change: '+5%', up: true }
            ]
        },
        {
            id: 't2', name: '陈思雨', role: '产品经理 (Web3)', wallet: '0x2b8e...6c1a', avatar: '陈',
            radar: { technical: 65, collaboration: 95, output: 90, onchain: 72, growth: 88, reliability: 92 },
            reputation: 91, earnedResources: 42100, stakedResources: 8000,
            resume: [
                { label: '工作年限', value: '6年', verified: false, verifiedBy: null, source: 'self' },
                { label: '产品上线', value: '18款', verified: true, verifiedBy: '0x7c8d...3e1f（客户）', source: 'endorser' },
                { label: '用户增长', value: '累计 200万+', verified: false, verifiedBy: null, source: 'self' },
                { label: 'DAU 峰值', value: '85,000', verified: true, verifiedBy: 'Dune Analytics', source: 'onchain' },
                { label: '社区治理提案', value: '23个', verified: true, verifiedBy: '链上投票记录', source: 'onchain' }
            ],
            portfolio: [
                { title: 'NFT 交易市场 v3', desc: '从零到月交易量 $50M 的产品迭代', meta: 'Figma · 2025', icon: '🎨' },
                { title: '链游经济模型设计', desc: '双代币通胀控制与玩家留存系统', meta: 'Notion · 2024', icon: '🎮' },
                { title: 'SocialFi 协议白皮书', desc: '创作者经济代币激励模型', meta: 'Markdown · 2024', icon: '📄' }
            ],
            reviews: [
                { author: '0x4c5d...9e2f', rating: '★★★★★', text: '最懂 Web3 用户心理的产品经理，数据敏感度极高。' },
                { author: '0x7a8b...3c1e', rating: '★★★★★', text: '跨团队协作的润滑剂，工程师和设计师都喜欢和她共事。' }
            ],
            resources: [
                { name: 'ETH', value: '8.2', change: '+5%', up: true },
                { name: '算力点', value: '42,100', change: '+120%', up: true },
                { name: 'API 额度', value: '12,000', change: '0%', up: true },
                { name: '治理参与度', value: '94%', change: '+12%', up: true }
            ]
        },
        {
            id: 't3', name: '张远航', role: '全栈开发工程师', wallet: '0x9c4d...2e7b', avatar: '张',
            radar: { technical: 88, collaboration: 70, output: 85, onchain: 60, growth: 90, reliability: 82 },
            reputation: 82, earnedResources: 18400, stakedResources: 2000,
            resume: [
                { label: '工作年限', value: '4年', verified: false, verifiedBy: null, source: 'self' },
                { label: '技术栈', value: 'React/Node/Go', verified: false, verifiedBy: null, source: 'self' },
                { label: '开源贡献', value: '156 commits', verified: true, verifiedBy: 'GitHub 链上存证', source: 'onchain' },
                { label: 'Stack Overflow', value: '8.2k 声望', verified: true, verifiedBy: 'Stack Overflow API', source: 'onchain' }
            ],
            portfolio: [
                { title: '去中心化身份钱包', desc: '支持多链的 DID 自托管钱包前端', meta: 'Next.js · 2025', icon: '👛' },
                { title: '实时数据索引器', desc: '子图替代方案，延迟 < 200ms', meta: 'Go · 2024', icon: '⚙️' },
                { title: 'MEV 监控面板', desc: '链上套利机会实时追踪系统', meta: 'Vue · 2024', icon: '📊' }
            ],
            reviews: [
                { author: '0x2e3f...8a1c', rating: '★★★★☆', text: '全栈能力扎实，前端审美在线，后端性能优化有一手。' },
                { author: '0x5d6e...1b3a', rating: '★★★☆☆', text: '技术很强，但有时会过度工程化，需要更关注业务价值。' }
            ],
            resources: [
                { name: 'ETH', value: '6.8', change: '+8%', up: true },
                { name: '算力点', value: '18,400', change: '+22%', up: true },
                { name: '治理参与度', value: '56%', change: '-8%', up: false }
            ]
        },
        {
            id: 't4', name: '王美琪', role: '数据科学家', wallet: '0x5a1b...9d3e', avatar: '王',
            radar: { technical: 85, collaboration: 82, output: 78, onchain: 45, growth: 92, reliability: 88 },
            reputation: 88, earnedResources: 15600, stakedResources: 3000,
            resume: [
                { label: '工作年限', value: '3年', verified: false, verifiedBy: null, source: 'self' },
                { label: '模型部署', value: '24个', verified: true, verifiedBy: '0x8b9c...2d4e（客户）', source: 'endorser' },
                { label: '论文引用', value: '340次', verified: true, verifiedBy: 'Google Scholar', source: 'onchain' },
                { label: 'Kaggle', value: '金牌 ×2', verified: true, verifiedBy: 'Kaggle 官方记录', source: 'onchain' }
            ],
            portfolio: [
                { title: '链上地址风险评分模型', desc: '基于图神经网络的洗钱检测', meta: 'Python · 2025', icon: '🧠' },
                { title: 'Gas 费预测引擎', desc: 'LSTM 网络预测最优交易时机', meta: 'PyTorch · 2024', icon: '⛽' },
                { title: '市场情绪分析器', desc: 'Twitter + 链上数据的多模态 NLP', meta: 'TensorFlow · 2024', icon: '📈' }
            ],
            reviews: [
                { author: '0x8b9c...2d4e', rating: '★★★★★', text: '她做的风险模型帮我们拦截了价值 $2M 的潜在欺诈。' },
                { author: '0x1a2b...5c6d', rating: '★★★★☆', text: '学术功底深厚，能把复杂模型解释得很清楚。' }
            ],
            resources: [
                { name: 'ETH', value: '3.2', change: '+3%', up: true },
                { name: '算力点', value: '15,600', change: '+15%', up: true },
                { name: '治理参与度', value: '72%', change: '+2%', up: true }
            ]
        },
        {
            id: 't5', name: '刘浩然', role: '社区运营 / 增长黑客', wallet: '0x3e7f...1a8c', avatar: '刘',
            radar: { technical: 40, collaboration: 90, output: 82, onchain: 88, growth: 80, reliability: 75 },
            reputation: 85, earnedResources: 31200, stakedResources: 6000,
            resume: [
                { label: '工作年限', value: '4年', verified: false, verifiedBy: null, source: 'self' },
                { label: '社区规模', value: 'Discord 50万+', verified: true, verifiedBy: 'Discord 官方数据', source: 'onchain' },
                { label: 'Campaign ROI', value: '平均 420%', verified: false, verifiedBy: null, source: 'self' },
                { label: 'KOL 网络', value: '2,400人', verified: true, verifiedBy: '0x6a7b...4c2d（前同事）', source: 'endorser' }
            ],
            portfolio: [
                { title: '测试网激励计划', desc: '吸引 12万 独立地址参与', meta: 'Notion · 2025', icon: '🚀' },
                { title: 'DAO 治理引导计划', desc: '新手参与率从 3% 提升至 34%', meta: 'Discord · 2024', icon: '📢' },
                { title: '跨链桥安全教育活动', desc: '覆盖 28万用户，诈骗损失下降 67%', meta: 'Twitter · 2024', icon: '🛡️' }
            ],
            reviews: [
                { author: '0x6a7b...4c2d', rating: '★★★★★', text: '天生的社区领袖，能把最技术性的内容翻译成社区语言。' },
                { author: '0x9e1f...3b5a', rating: '★★★★☆', text: '增长数据惊人，但有时会为了数据牺牲社区长期健康。' }
            ],
            resources: [
                { name: 'ETH', value: '1.5', change: '-2%', up: false },
                { name: '算力点', value: '31,200', change: '+200%', up: true },
                { name: '治理参与度', value: '91%', change: '+18%', up: true }
            ]
        },
        {
            id: 't6', name: '赵子轩', role: '应届生 / 前端方向', wallet: '0x8f2a...4b7c', avatar: '赵',
            radar: { technical: 50, collaboration: 50, output: 50, onchain: 50, growth: 50, reliability: 50 },
            reputation: 0, earnedResources: 0, stakedResources: 0,
            resume: [
                { label: '学历', value: '本科 · 计算机科学', verified: false, verifiedBy: null, source: 'self' },
                { label: '毕业院校', value: '某 985 高校', verified: false, verifiedBy: null, source: 'self' }
            ],
            portfolio: [
                { title: '毕业设计 — 校园二手交易平台', desc: '基于 Vue3 + Node.js 的全栈项目，支持微信支付集成', meta: 'Vue3 · 2025', icon: '🎓' }
            ],
            reviews: [],
            resources: [
                { name: 'ETH', value: '0', change: '0%', up: true },
                { name: '算力点', value: '100', change: '注册空投', up: true },
                { name: '治理参与度', value: '0%', change: '0%', up: true }
            ]
        }
    ],

    companyDimensions: [
        { key: 'tech', label: '技术实力' },
        { key: 'scale', label: '团队规模' },
        { key: 'salary', label: '薪酬竞争力' },
        { key: 'community', label: '社区声誉' },
        { key: 'resourceActivity', label: '资源活跃度' },
        { key: 'contract', label: '合同履约' }
    ],

    companies: [
        {
            id: 'c1', name: 'Aurora DeFi Labs', type: 'DeFi 协议', logo: '◈', verified: true, reputation: 92,
            wallet: '0xdefi...a1b2', stakedResources: 50000, postedJobs: 3,
            desc: '专注于去中心化借贷与衍生品交易，TVL 超过 $2.5B。',
            verification: { level: '黄金认证', date: '2024-08', evaluator: '0x7a3f...9e2d' },
            radar: { tech: 95, scale: 78, salary: 90, community: 82, resourceActivity: 88, contract: 96 },
            evaluations: [
                { id: 'ce1', evaluator: '0x7a3f...9e2d', date: '2026-05-12', rating: 94, type: '年度认证',
                  summary: '企业技术栈扎实，TVL 数据链上可验证。团队核心成员均有链上履历。提供 GPU 算力 + API 额度作为资源质押。',
                  scores: { tech: 95, culture: 88, salary: 92, growth: 90, reputation: 95 } },
                { id: 'ce2', evaluator: '0x9d8e...7a3b', date: '2026-03-08', rating: 91, type: '合同履约评估',
                  summary: '历史 4 份合同全部按时履行，工资准时发放率 100%。仅 1 次因岗位描述不清产生小额争议，已友好解决。',
                  scores: { payment: 100, communication: 85, description: 82, dispute: 90 } },
                { id: 'ce3', evaluator: '0x3e7f...1a8c', date: '2025-12-20', rating: 89, type: '社区声誉评估',
                  summary: '在开发者社区有良好口碑，积极参与 DAO 治理。但社交媒体互动频率偏低，建议加强品牌建设。',
                  scores: { governance: 95, branding: 78, developer: 92, transparency: 88 } }
            ]
        },
        {
            id: 'c2', name: 'Nebula NFT', type: 'NFT 基础设施', logo: '✦', verified: true, reputation: 87,
            wallet: '0xnft...c3d4', stakedResources: 32000, postedJobs: 2,
            desc: '构建下一代创作者经济基础设施，支持版税自动化与跨链流转。',
            verification: { level: '白银认证', date: '2025-01', evaluator: '0x2b8e...6c1a' },
            radar: { tech: 80, scale: 70, salary: 85, community: 92, resourceActivity: 75, contract: 88 },
            evaluations: [
                { id: 'ce4', evaluator: '0x2b8e...6c1a', date: '2026-04-18', rating: 87, type: '年度认证',
                  summary: '产品方向清晰，NFT 生态布局合理。团队规模较小但效率高。薪酬水平略低于行业均值，提供 API 额度补偿。',
                  scores: { tech: 80, culture: 90, salary: 78, growth: 85, reputation: 90 } },
                { id: 'ce5', evaluator: '0x5a1b...9d3e', date: '2026-02-10', rating: 85, type: '合同履约评估',
                  summary: '3 份合同 2 份正常履行，1 份项目制合同因 KPI 标准争议提交仲裁（最终双方各让一步）。付款纪律良好。',
                  scores: { payment: 95, communication: 80, description: 75, dispute: 78 } }
            ]
        },
        {
            id: 'c3', name: 'Protocol Zero', type: 'DAO 基础设施', logo: '◉', verified: false, reputation: 72,
            wallet: '0xdao...e5f6', stakedResources: 15000, postedJobs: 1,
            desc: '去中心化治理协议，为 DAO 提供投票、财库管理与争议仲裁工具。',
            verification: null,
            radar: { tech: 72, scale: 55, salary: 68, community: 65, resourceActivity: 80, contract: 60 },
            evaluations: [
                { id: 'ce6', evaluator: '0x7a3f...9e2d', date: '2026-06-01', rating: 65, type: '资质初审',
                  summary: '团队技术能力达标，但链上可验证履历较少。公司注册信息已交叉验证通过。待补充核心成员 GitHub 活跃证明。',
                  scores: { tech: 72, verification: 80, team: 60, transparency: 55 } }
            ]
        },
        {
            id: 'c4', name: 'Cipher Analytics', type: '链上安全分析', logo: '🔒', verified: true, reputation: 95,
            wallet: '0xsec...g7h8', stakedResources: 45000, postedJobs: 2,
            desc: '链上情报与安全分析平台，为机构客户提供 AML 与合规解决方案。',
            verification: { level: '钻石认证', date: '2024-05', evaluator: '0x5a1b...9d3e' },
            radar: { tech: 98, scale: 85, salary: 92, community: 88, resourceActivity: 90, contract: 98 },
            evaluations: [
                { id: 'ce7', evaluator: '0x5a1b...9d3e', date: '2026-06-15', rating: 96, type: '年度认证',
                  summary: '行业顶级安全公司，已审计超过 200 份合约。薪资极具竞争力，全额法币+额外 GPU 算力补贴。零违约记录。',
                  scores: { tech: 98, culture: 92, salary: 96, growth: 94, reputation: 97 } },
                { id: 'ce8', evaluator: '0x7a3f...9e2d', date: '2026-01-22', rating: 95, type: '合同履约评估',
                  summary: '历史 6 份合同全部提前或准时完成。内部安全审计人才评价体系完善，被多位合作者推荐为最佳雇主。',
                  scores: { payment: 100, communication: 98, description: 92, dispute: 98 } }
            ]
        }
    ],

    jobs: [
        {
            id: 'j1', title: '高级智能合约工程师', companyId: 'c1',
            radar: { technical: 90, collaboration: 65, output: 85, onchain: 85, growth: 75, reliability: 90 },
            tags: ['Solidity', 'DeFi', '安全审计', '远程'], salary: '$180k - $250k + 算力补贴',
            desc: '负责核心借贷协议的升级与维护，要求有审计级代码质量。', stakeRequired: 500
        },
        {
            id: 'j2', title: 'Web3 产品经理', companyId: 'c2',
            radar: { technical: 55, collaboration: 90, output: 90, onchain: 70, growth: 80, reliability: 85 },
            tags: ['产品策略', 'NFT', '增长', '纽约/远程'], salary: '$140k - $190k + API 额度',
            desc: '主导创作者工具的从零到一，需要深度理解 NFT 生态。', stakeRequired: 400
        },
        {
            id: 'j3', title: '全栈工程师 (DApp)', companyId: 'c3',
            radar: { technical: 85, collaboration: 70, output: 80, onchain: 75, growth: 85, reliability: 80 },
            tags: ['React', 'Node.js', 'Web3.js', '远程'], salary: '$120k - $160k + 算力补贴',
            desc: '构建去中心化治理前端与数据索引服务。', stakeRequired: 350
        },
        {
            id: 'j4', title: '链上数据科学家', companyId: 'c4',
            radar: { technical: 80, collaboration: 75, output: 75, onchain: 60, growth: 85, reliability: 85 },
            tags: ['Python', '图神经网络', '链上分析', '柏林/远程'], salary: '$130k - $170k',
            desc: '构建链上地址画像与风险评分模型。', stakeRequired: 400
        },
        {
            id: 'j5', title: '社区增长负责人', companyId: 'c2',
            radar: { technical: 35, collaboration: 88, output: 80, onchain: 85, growth: 78, reliability: 75 },
            tags: ['社区运营', '增长', '内容', '远程'], salary: '$100k - $140k + 工具订阅',
            desc: '负责开发者社区与生态项目的增长策略。', stakeRequired: 300
        }
    ],

    evaluators: [
        { rank: 1, name: '0x7a3f...9e2d', reputation: 98, evaluations: 234, earnings: 45600, accuracy: 96 },
        { rank: 2, name: '0x2b8e...6c1a', reputation: 95, evaluations: 189, earnings: 38200, accuracy: 94 },
        { rank: 3, name: '0x5a1b...9d3e', reputation: 91, evaluations: 156, earnings: 31400, accuracy: 92 },
        { rank: 4, name: '0x9c4d...2e7b', reputation: 87, evaluations: 134, earnings: 26800, accuracy: 89 },
        { rank: 5, name: '0x3e7f...1a8c', reputation: 84, evaluations: 112, earnings: 22100, accuracy: 87 }
    ],

    evaluationTasks: [
        {
            id: 'e1', title: '验证企业资质：Protocol Zero', type: '企业认证',
            desc: '核实公司注册信息、团队成员背景、过往项目真实性。需要查阅链上记录与链下资料交叉验证。',
            reward: 1200, difficulty: '中', applicants: 3, requiredRep: 80, progress: 0
        },
        {
            id: 'e2', title: '评估智能合约代码质量', type: '技能评估',
            desc: '审查候选人提交的合约代码样本，从安全性、可读性、Gas 效率三个维度打分并出具评估报告。',
            reward: 800, difficulty: '高', applicants: 5, requiredRep: 85, progress: 0
        },
        {
            id: 'e3', title: '验证学历证书上链', type: '凭证验证',
            desc: '与高校联盟链节点交叉验证 5 份新提交的学历证书哈希，确认签发机构签名有效性。',
            reward: 500, difficulty: '低', applicants: 8, requiredRep: 60, progress: 0
        },
        {
            id: 'e4', title: '评估产品经理作品集', type: '作品评估',
            desc: '基于 PRD 文档、用户增长数据、社区反馈对产品能力进行多维度评估。',
            reward: 600, difficulty: '中', applicants: 4, requiredRep: 75, progress: 0
        },
        {
            id: 'e5', title: '争议仲裁：评价申诉', type: '社区仲裁',
            desc: '某人才对负面评价提出申诉，需要重新审查评价依据与链上行为记录，做出公正裁决。',
            reward: 1500, difficulty: '高', applicants: 2, requiredRep: 90, progress: 0
        }
    ],

    resourceFlows: [
        // ===== 企业端支出 =====
        { direction: '↓', actor: '企业发布岗位', action: '岗位质押（90%可退，10%基础设施费）', amount: '-500 算力点' },
        { direction: '↓', actor: '匹配成功结算', action: '撮合费：30%燃烧 + 40%基础设施财库 + 30%评估者池', amount: '-2.5% 岗位价值' },
        { direction: '↓', actor: '购买算力匹配', action: '消耗算力点提升匹配优先级', amount: '-50~500 算力点' },
        { direction: '↓', actor: '争议仲裁申请', action: '双方各质押 2000 算力点，败诉方损失', amount: '-2,000 算力点' },
        // ===== 人才端支出 =====
        { direction: '↓', actor: '人才更新档案', action: '链上存证 Gas 费（微量）', amount: '-5 算力点' },
        { direction: '↓', actor: '人才申请岗位', action: '申请质押（防止海投）', amount: '-100 算力点' },
        { direction: '↓', actor: '恶意行为惩罚', action: '虚假评价/资料造假 → slash', amount: '-1,000 算力点' },
        // ===== 评估者收入 =====
        { direction: '↑', actor: '评估者完成认证', action: '提交评估报告（≥3人交叉验证通过后发放）', amount: '+800 算力点' },
        { direction: '↑', actor: '匹配成功分红', action: '评估者按贡献比例从手续费池获得分成', amount: '+0.5% 岗位价值' },
        { direction: '↑', actor: '参与 DAO 治理', action: '投票通过有效提案', amount: '+50 算力点' },
        // ===== 人才端收入 =====
        { direction: '↑', actor: '人才完善资料', action: '首次建档并通过基础验证', amount: '+200 算力点' },
        { direction: '↑', actor: '人才被虚假评价', action: '申诉成功 → 获得赔偿', amount: '+500 算力点' },
        // ===== 基础设施 =====
        { direction: '⇄', actor: '基础设施财库', action: '收入：撮合费40% + 岗位质押10% → 支出：链上存储/合约Gas/节点运营', amount: '月度结算' },
        { direction: '🔥', actor: '资源燃烧', action: '撮合费30% + 恶意行为 slash → 永久销毁', amount: '通缩中' }
    ],

    proposals: [
        {
            id: 'p1', title: '调整「链上活跃度」权重至 20%',
            desc: '建议将链上活跃度维度在匹配算法中的权重从 15% 提升至 20%，以更好反映 Web3 原生人才的实际贡献。',
            status: 'voting', votes: { yes: 62, no: 18 }, endTime: '14小时', quorum: '78%'
        },
        {
            id: 'p2', title: '引入「代码审计报告」作为可选维度',
            desc: '允许开发者上传第三方审计报告哈希，通过 DAO 验证后纳入雷达图计算。',
            status: 'passed', votes: { yes: 84, no: 12 }, endTime: '已结束', quorum: '91%'
        },
        {
            id: 'p3', title: '降低高错配市场的匹配手续费',
            desc: '当供需错配指数 > 70 时，将撮合手续费从 2.5% 降至 1%，激励更多参与。',
            status: 'voting', votes: { yes: 45, no: 35 }, endTime: '32小时', quorum: '65%'
        },
        {
            id: 'p4', title: '增设「跨链技能」评估维度',
            desc: '为多链开发者增设独立维度，涵盖 Ethereum、Solana、Cosmos 等生态的经验值。',
            status: 'rejected', votes: { yes: 38, no: 52 }, endTime: '已结束', quorum: '72%'
        }
    ],

    params: [
        { name: '匹配相似度阈值', desc: '低于此值的人才-岗位组合不会展示', value: '70%', editable: true },
        { name: '错配指数触发线', desc: '超过此值系统进入全速匹配模式', value: '65', editable: true },
        { name: '休眠冷却时间', desc: '供需平衡后系统休眠的最小时长', value: '4h', editable: true },
        { name: '基础撮合手续费', desc: '成功匹配后收取的费用比例', value: '2.5%', editable: true },
        { name: '手续费分配', desc: '燃烧 / 基础设施财库 / 评估者奖励池', value: '30% / 40% / 30%', editable: true },
        { name: '岗位质押金额', desc: '企业发布岗位需质押的算力点数量', value: '500 算力点', editable: true },
        { name: '岗位质押退还比例', desc: '岗位关闭后退还质押的比例（剩余进入财库）', value: '90%', editable: true },
        { name: '人才申请质押', desc: '人才申请岗位需质押的算力点数量（通过/不通过均退还）', value: '100 算力点', editable: true },
        { name: '档案更新 Gas 费', desc: '人才每次更新链上档案消耗的微量算力点', value: '5 算力点', editable: true },
        { name: '评估者最低质押', desc: '成为评估者需质押的最低算力点数量', value: '5,000 算力点', editable: true },
        { name: '评估者最低信誉', desc: '信誉低于此值自动取消评估者资格', value: '70', editable: true },
        { name: '评估任务最低人数', desc: '每个评估任务需要的最少独立评估者数量', value: '3', editable: true },
        { name: '交叉验证通过阈值', desc: '评估者之间报告一致性需达到此比例才通过', value: '85%', editable: true },
        { name: '评价质押要求', desc: '提交同事评价需质押的算力点数量', value: '100 算力点', editable: true },
        { name: '争议仲裁押金', desc: '发起争议仲裁双方各需质押的算力点', value: '2,000 算力点', editable: true },
        { name: '算力消耗基准', desc: '单次精准匹配消耗的算力点数量', value: '50 算力点', editable: true },
        { name: 'Slash 基础额度', desc: '恶意行为被罚没的最低算力点数量', value: '1,000 算力点', editable: true },
        { name: '人才注册奖励', desc: '首次建档并通过基础验证获得的算力点', value: '200 算力点', editable: true },
        { name: '虚假评价赔偿', desc: '被虚假评价者申诉成功后获得的赔偿', value: '500 算力点', editable: true }
    ],

    logs: [
        { time: '22:14:33', event: '检测到高错配信号：DeFi 工程师需求激增 340%', type: 'alert' },
        { time: '22:12:08', event: '自动撮合完成：林晓峰 ↔ Aurora DeFi Labs (相似度 91%)', type: 'match' },
        { time: '22:11:45', event: '评估者 0x7a3f...9e2d 完成企业认证，获得 +1200 算力点', type: 'reward' },
        { time: '22:09:45', event: '节点 #128 从休眠中激活，开始索引新岗位数据', type: 'info' },
        { time: '22:07:12', event: 'DAO 提案 #127 已通过：链上活跃度权重调整生效', type: 'info' },
        { time: '22:04:56', event: '检测到新进入人才：3位 Rust 开发者加入网络', type: 'info' },
        { time: '22:01:30', event: '自动撮合完成：陈思雨 ↔ Nebula NFT (相似度 88%)', type: 'match' },
        { time: '21:58:22', event: '市场活跃度下降，系统准备进入休眠状态', type: 'alert' },
        { time: '21:55:10', event: '验证通过：5份新学历凭证上链存证', type: 'info' },
        { time: '21:52:18', event: '企业 Protocol Zero 质押 15000 算力点发布新岗位', type: 'info' }
    ],

    heatmapData: [
        { name: 'DeFi', value: '严重短缺', color: '#ff6b6b', ratio: 0.85 },
        { name: 'NFT/游戏', value: '轻度短缺', color: '#f59e0b', ratio: 0.45 },
        { name: '基础设施', value: '基本平衡', color: '#00d4aa', ratio: 0.15 },
        { name: '数据科学', value: '轻度短缺', color: '#f59e0b', ratio: 0.35 },
        { name: '产品/增长', value: '基本平衡', color: '#00d4aa', ratio: 0.10 },
        { name: '安全审计', value: '严重短缺', color: '#ff6b6b', ratio: 0.78 },
        { name: '社区运营', value: '轻度过剩', color: '#3b82f6', ratio: -0.25 },
        { name: '前端开发', value: '基本平衡', color: '#00d4aa', ratio: 0.05 }
    ],

    contracts: [
        {
            id: 'ct1', type: 'fulltime', typeLabel: '全职', icon: '👔',
            title: '高级智能合约工程师',
            company: 'Aurora DeFi Labs', talent: '林晓峰',
            companyWallet: '0xdefi...a1b2', talentWallet: '0x7a3f...9e2d',
            status: 'active', txHash: '0xab3c...8f2e',
            startDate: '2025-09-01', endDate: '2026-08-31',
            salaryFiat: '$15,000/月', salaryResource: '3,000 算力点/月',
            salarySplit: 70, // 70% fiat, 30% resource
            totalFiat: '$165,000', totalResource: '33,000 算力点',
            paidFiat: '$105,000', paidResource: '21,000 算力点',
            terms: [
                { key: '工作内容', value: '负责核心借贷协议的合约开发、升级与安全审计' },
                { key: '工作模式', value: '远程办公，每周至少参与 2 次线上站会' },
                { key: '绩效考核', value: '每季度由 DAO 评估委员会进行链上绩效评审' },
                { key: '竞业限制', value: '合同期内不得为竞品 DeFi 协议提供同类服务' },
                { key: '违约条款', value: '单方提前终止需赔偿 2 个月工资，质押算力点被 slash' },
                { key: '争议仲裁', value: '双方争议提交 DAO 仲裁委员会，7 日内出具裁决' }
            ],
            timeline: [
                { text: '智能合约创建并部署', time: '2025-08-28 14:30', color: 'green' },
                { text: '双方数字签名完成', time: '2025-08-30 09:15', color: 'green' },
                { text: '首月工资自动发放', time: '2025-10-01 00:00', color: 'green' },
                { text: 'Q1 绩效评审通过', time: '2025-12-15 16:00', color: 'green' },
                { text: 'Q2 绩效评审通过', time: '2026-03-20 11:30', color: 'green' },
                { text: '下次工资发放', time: '2026-07-01 00:00', color: 'yellow' },
                { text: '合同到期', time: '2026-08-31 23:59', color: 'gray' }
            ]
        },
        {
            id: 'ct2', type: 'project', typeLabel: '项目制', icon: '📋',
            title: 'NFT 市场 v3 产品设计',
            company: 'Nebula NFT', talent: '陈思雨',
            companyWallet: '0xnft...c3d4', talentWallet: '0x2b8e...6c1a',
            status: 'active', txHash: '0x9d2e...4b1c',
            startDate: '2026-01-15', endDate: '2026-06-30',
            salaryFiat: '$0', salaryResource: '45,000 算力点 (总额)',
            salarySplit: 0,
            totalFiat: '$0', totalResource: '45,000 算力点',
            paidFiat: '$0', paidResource: '30,000 算力点',
            terms: [
                { key: '交付物', value: '完成 NFT 交易市场 v3 的完整产品方案、原型图与 PRD' },
                { key: '里程碑', value: '分 3 个里程碑验收，每个里程碑完成后释放 1/3 算力点' },
                { key: '验收标准', value: '由社区评估委员会评审通过后自动释放对应阶段算力点' },
                { key: '知识产权', value: '交付物知识产权归企业所有，开源部分除外' },
                { key: '违约条款', value: '未按期交付每延迟一天扣除 0.5% 算力点' }
            ],
            timeline: [
                { text: '智能合约创建', time: '2026-01-12 10:00', color: 'green' },
                { text: '双方签名', time: '2026-01-14 18:30', color: 'green' },
                { text: '里程碑 1 验收通过，释放 15,000 算力点', time: '2026-02-28 12:00', color: 'green' },
                { text: '里程碑 2 验收通过，释放 15,000 算力点', time: '2026-04-15 09:00', color: 'green' },
                { text: '里程碑 3 待验收', time: '2026-06-30 23:59', color: 'yellow' }
            ]
        },
        {
            id: 'ct3', type: 'parttime', typeLabel: '兼职/顾问', icon: '⚡',
            title: '链上安全顾问',
            company: 'Cipher Analytics', talent: '林晓峰',
            companyWallet: '0xsec...g7h8', talentWallet: '0x7a3f...9e2d',
            status: 'completed', txHash: '0xf4a1...7c3d',
            startDate: '2025-06-01', endDate: '2025-12-31',
            salaryFiat: '$4,000/月', salaryResource: '1,500 算力点/月',
            salarySplit: 60,
            totalFiat: '$28,000', totalResource: '10,500 算力点',
            paidFiat: '$28,000', paidResource: '10,500 算力点',
            terms: [
                { key: '顾问内容', value: '每月审查 2 份合约代码，出具安全评估报告' },
                { key: '响应要求', value: '紧急安全事件需在 4 小时内响应' },
                { key: '保密条款', value: '审查的代码与报告严格保密' }
            ],
            timeline: [
                { text: '合同创建', time: '2025-05-28 09:00', color: 'green' },
                { text: '双方签名', time: '2025-05-30 14:00', color: 'green' },
                { text: '全部 7 期工资已发放', time: '2025-12-31 00:00', color: 'green' },
                { text: '合同正常结束', time: '2025-12-31 23:59', color: 'green' }
            ]
        },
        {
            id: 'ct4', type: 'project', typeLabel: '项目制', icon: '📋',
            title: '社区增长活动策划',
            company: 'Nebula NFT', talent: '刘浩然',
            companyWallet: '0xnft...c3d4', talentWallet: '0x3e7f...1a8c',
            status: 'disputed', txHash: '0xb7e3...2f8a',
            startDate: '2026-03-01', endDate: '2026-05-31',
            salaryFiat: '$0', salaryResource: '20,000 算力点 (总额)',
            salarySplit: 0,
            totalFiat: '$0', totalResource: '20,000 算力点',
            paidFiat: '$0', paidResource: '12,000 算力点',
            terms: [
                { key: '交付物', value: '策划并执行 3 场线上增长活动，目标新增注册 5000+' },
                { key: 'KPI', value: '活动期间 DAU 增长 > 20%，社区留存率 > 40%' },
                { key: '争议', value: '企业方认为 KPI 未达标，人才方认为流量数据被低估' }
            ],
            timeline: [
                { text: '合同创建', time: '2026-02-25 16:00', color: 'green' },
                { text: '双方签名', time: '2026-02-28 11:00', color: 'green' },
                { text: '第 1 场活动完成，释放 4,000 算力点', time: '2026-03-31 12:00', color: 'green' },
                { text: '第 2 场活动完成，释放 4,000 算力点', time: '2026-04-30 14:00', color: 'green' },
                { text: '第 3 场活动完成', time: '2026-05-28 18:00', color: 'green' },
                { text: 'KPI 争议，提交 DAO 仲裁', time: '2026-06-05 10:30', color: 'red' },
                { text: '仲裁进行中...', time: '预计 2026-06-12 前裁决', color: 'yellow' }
            ]
        }
    ],

    settlements: [
        { id: 's1', type: 'mixed', icon: '⇄', desc: '林晓峰 · 6月工资', from: 'Aurora DeFi Labs', to: '0x7a3f...9e2d', amount: '$10,500 + 2,100 算力点', time: '2026-07-01 00:00', status: '已完成', txHash: '0x12ab...' },
        { id: 's2', type: 'resource', icon: '🖥️', desc: '陈思雨 · 里程碑 2 释放', from: 'Nebula NFT (智能合约)', to: '0x2b8e...6c1a', amount: '15,000 算力点', time: '2026-04-15 09:00', status: '已完成', txHash: '0x34cd...' },
        { id: 's3', type: 'fiat', icon: '💵', desc: '张远航 · 项目尾款', from: 'Protocol Zero', to: '0x9c4d...2e7b', amount: '$8,000', time: '2026-06-30 12:00', status: '已完成', txHash: '0x56ef...' },
        { id: 's4', type: 'resource', icon: '🖥️', desc: '评估者奖励批量发放', from: 'DAO 财库', to: '124 位评估者', amount: '总计 89,400 算力点', time: '2026-06-30 18:00', status: '已完成', txHash: '0x78gh...' },
        { id: 's5', type: 'mixed', icon: '⇄', desc: '王美琪 · 6月工资', from: 'Cipher Analytics', to: '0x5a1b...9d3e', amount: '$7,200 + 1,800 算力点', time: '2026-07-01 00:00', status: '待执行', txHash: '--' },
        { id: 's6', type: 'resource', icon: '🖥️', desc: '刘浩然 · 活动 KPI 待仲裁', from: 'Nebula NFT (托管中)', to: '仲裁锁定', amount: '4,000 算力点', time: '--', status: '已冻结', txHash: '0xb7e3...' },
        { id: 's7', type: 'fiat', icon: '💵', desc: '林晓峰 · 兼职顾问尾款', from: 'Cipher Analytics', to: '0x7a3f...9e2d', amount: '$4,000', time: '2025-12-31 00:00', status: '已完成', txHash: '0x91jk...' },
        { id: 's8', type: 'resource', icon: '🔥', desc: '撮合手续费燃烧', from: '匹配引擎', to: '黑洞地址', amount: '2,340 算力点', time: '2026-06-30 23:59', status: '已燃烧', txHash: '0xmn2b...' }
    ]
};