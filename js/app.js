let currentRole = null;
let radarChart = null;
let companyRadarChart = null;
let selectedTalent = null;
let selectedJob = null;
let selectedCompany = null;
let currentComputeCost = 50;

/* ==================== 角色管理 ==================== */
function selectRole(role) {
    currentRole = role;
    const roleMap = {
        enterprise: { label: '企业模式', cls: 'role-enterprise' },
        talent: { label: '人才模式', cls: 'role-talent' },
        poster: { label: '需求方模式', cls: 'role-poster' },
        provider: { label: '技能方模式', cls: 'role-provider' }
    };
    const info = roleMap[role] || roleMap.talent;
    document.body.className = info.cls;
    document.getElementById('landing').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    document.getElementById('role-switcher').style.display = 'flex';

    const badge = document.getElementById('current-role-badge');
    badge.textContent = info.label;
    badge.className = 'role-badge';

    // 渲染角色专属导航和操作面板
    renderRoleNav();
    renderRoleDashboard();

    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('[data-view="dashboard"]').classList.add('active');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-dashboard').classList.add('active');

    initApp();
}

function showLanding() {
    document.getElementById('app').style.display = 'none';
    document.getElementById('landing').style.display = 'flex';
    document.getElementById('role-switcher').style.display = 'none';
    document.body.className = '';
    currentRole = null;
}

function renderRoleNav() {
    const nav = document.getElementById('main-nav');
    if (currentRole === 'enterprise') {
        nav.innerHTML = `
            <button class="nav-btn active" data-view="dashboard">工作台</button>
            <button class="nav-btn" data-view="market">招聘市场</button>
            <button class="nav-btn" data-view="talent">搜索人才</button>
            <button class="nav-btn" data-view="company">我的企业</button>
            <button class="nav-btn" data-view="matching">智能匹配</button>
            <button class="nav-btn" data-view="contract">合同管理</button>
            <button class="nav-btn" data-view="settlement">薪资结算</button>
            <button class="nav-btn" data-view="evaluator">人才评估</button>
            <button class="nav-btn" data-view="resource">企业资源</button>
            <button class="nav-btn" data-view="dao">DAO治理</button>`;
    } else if (currentRole === 'poster') {
        nav.innerHTML = `
            <button class="nav-btn active" data-view="dashboard">需求工作台</button>
            <button class="nav-btn" data-view="market">任务市场</button>
            <button class="nav-btn" data-view="talent">找技能方</button>
            <button class="nav-btn" data-view="matching">智能匹配</button>
            <button class="nav-btn" data-view="contract">任务合同</button>
            <button class="nav-btn" data-view="settlement">结算</button>
            <button class="nav-btn" data-view="resource">我的资源</button>
            <button class="nav-btn" data-view="dao">DAO治理</button>`;
    } else if (currentRole === 'provider') {
        nav.innerHTML = `
            <button class="nav-btn active" data-view="dashboard">技能工作台</button>
            <button class="nav-btn" data-view="market">需求市场</button>
            <button class="nav-btn" data-view="talent">我的技能</button>
            <button class="nav-btn" data-view="matching">需求匹配</button>
            <button class="nav-btn" data-view="contract">我的任务</button>
            <button class="nav-btn" data-view="settlement">收入</button>
            <button class="nav-btn" data-view="resource">我的资源</button>
            <button class="nav-btn" data-view="dao">DAO治理</button>`;
    } else {
        nav.innerHTML = `
            <button class="nav-btn active" data-view="dashboard">我的工作台</button>
            <button class="nav-btn" data-view="market">就业市场</button>
            <button class="nav-btn" data-view="company">浏览企业</button>
            <button class="nav-btn" data-view="talent">我的档案</button>
            <button class="nav-btn" data-view="matching">岗位匹配</button>
            <button class="nav-btn" data-view="contract">我的合同</button>
            <button class="nav-btn" data-view="settlement">收入结算</button>
            <button class="nav-btn" data-view="resource">我的资源</button>
            <button class="nav-btn" data-view="dao">DAO治理</button>`;
    }
}

function renderRoleDashboard() {
    const el = document.getElementById('dashboard-content');
    if (!el) return;
    if (currentRole === 'enterprise') {
        el.innerHTML = `
            <div class="role-dashboard">
                <div class="role-dash-card" onclick="document.querySelector('[data-view=market]').click();setTimeout(()=>document.querySelector('#new-job-btn')?.click(),100)">
                    <div class="role-dash-icon blue">📢</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">发布新岗位</div>
                        <div class="role-dash-desc">发布招聘需求并质押算力点获取精准匹配曝光，吸引链上认证人才</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=talent]').click()">
                    <div class="role-dash-icon green">🔍</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">搜索人才</div>
                        <div class="role-dash-desc">通过六维雷达图精准筛选，查看链上履历、作品集和社区评价</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=matching]').click()">
                    <div class="role-dash-icon purple">⚡</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">智能匹配</div>
                        <div class="role-dash-desc">AI 引擎自动匹配岗位需求与人才画像，消耗算力点提升匹配优先级</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=contract]').click()">
                    <div class="role-dash-icon gold">📝</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">发起合同</div>
                        <div class="role-dash-desc">向已匹配人才发起链上智能劳动合同，设定法币+算力资源双轨薪资</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
            </div>
            <div class="market-hero" style="margin-top:8px">
                <div class="market-title">
                    <h1>招聘概览</h1>
                    <p class="subtitle">Aurora DeFi Labs · 已发布 3 个岗位 · 2 份活跃合同</p>
                </div>
                <div class="market-gauges">
                    <div class="gauge-card"><div class="gauge-label">已发布岗位</div><div class="gauge-value">3</div><div class="gauge-status">活跃招聘中</div></div>
                    <div class="gauge-card"><div class="gauge-label">收到简历</div><div class="gauge-value">47</div><div class="gauge-status">本周新增 12 份</div></div>
                    <div class="gauge-card"><div class="gauge-label">活跃合同</div><div class="gauge-value" style="color:var(--accent)">2</div><div class="gauge-status">1 全职 + 1 兼职</div></div>
                    <div class="gauge-card"><div class="gauge-label">待处理</div><div class="gauge-value" style="color:var(--warning)">5</div><div class="gauge-status">合同签署 2 + 工资发放 3</div></div>
                </div>
            </div>`;
    } else if (currentRole === 'talent') {
        el.innerHTML = `
            <div class="role-dashboard">
                <div class="role-dash-card" onclick="document.querySelector('[data-view=talent]').click()">
                    <div class="role-dash-icon green">👤</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">完善我的档案</div>
                        <div class="role-dash-desc">更新链上履历、上传作品集、展示多维度能力雷达图，让好岗位主动找到你</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=company]').click()">
                    <div class="role-dash-icon blue">🏢</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">浏览岗位</div>
                        <div class="role-dash-desc">查看认证企业的开放岗位，了解薪资结构和 算力资源激励</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=matching]').click()">
                    <div class="role-dash-icon purple">⚡</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">岗位匹配</div>
                        <div class="role-dash-desc">AI 自动分析你的能力雷达与岗位需求，推荐最匹配的岗位并显示匹配度</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=contract]').click()">
                    <div class="role-dash-icon gold">📋</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">我的合同</div>
                        <div class="role-dash-desc">查看链上劳动合同状态、待收工资、到期提醒，以及争议仲裁入口</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
            </div>
            <div class="market-hero" style="margin-top:8px">
                <div class="market-title">
                    <h1>我的概览</h1>
                    <p class="subtitle">林晓峰 · 智能合约工程师 · 信誉 94 · 已在链上活跃 2 年</p>
                </div>
                <div class="market-gauges">
                    <div class="gauge-card"><div class="gauge-label">能力总分</div><div class="gauge-value" style="color:var(--accent)">88</div><div class="gauge-status">六维雷达综合评分</div></div>
                    <div class="gauge-card"><div class="gauge-label">匹配岗位</div><div class="gauge-value">6</div><div class="gauge-status">匹配度 > 70% 的岗位</div></div>
                    <div class="gauge-card"><div class="gauge-label">活跃合同</div><div class="gauge-value" style="color:var(--accent)">2</div><div class="gauge-status">1 全职 + 1 兼职</div></div>
                    <div class="gauge-card"><div class="gauge-label">待收入</div><div class="gauge-value" style="color:var(--resource-gold)">$10,500 + 2,100 算力点</div><div class="gauge-status">本月待发放工资</div></div>
                </div>
            </div>`;
    } else if (currentRole === 'poster') {
        el.innerHTML = `
            <div class="role-dashboard">
                <div class="role-dash-card" onclick="showQuickTaskModal()">
                    <div class="role-dash-icon gold">🎯</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">发布新需求</div>
                        <div class="role-dash-desc">描述你需要的技能和交付物，系统自动匹配最合适的人</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=matching]').click()">
                    <div class="role-dash-icon purple">⚡</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">智能匹配</div>
                        <div class="role-dash-desc">AI 引擎根据需求描述自动推荐技能方，按匹配度排序</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=talent]').click()">
                    <div class="role-dash-icon blue">🔍</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">浏览技能方</div>
                        <div class="role-dash-desc">直接搜索和筛选技能提供者，查看雷达图和社区背书</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=contract]').click()">
                    <div class="role-dash-icon green">📋</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">任务合同</div>
                        <div class="role-dash-desc">管理进行中的任务、里程碑交付和即时结算</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
            </div>
            <div class="market-hero" style="margin-top:8px">
                <div class="market-title">
                    <h1>需求概览</h1>
                    <p class="subtitle">个人需求方 · 已发布 2 个任务 · 1 个进行中</p>
                </div>
                <div class="market-gauges">
                    <div class="gauge-card"><div class="gauge-label">已发布任务</div><div class="gauge-value">2</div><div class="gauge-status">活跃 1 / 已完成 1</div></div>
                    <div class="gauge-card"><div class="gauge-label">收到的投标</div><div class="gauge-value" style="color:var(--accent)">8</div><div class="gauge-status">待筛选 5 个</div></div>
                    <div class="gauge-card"><div class="gauge-label">总支出</div><div class="gauge-value" style="color:var(--token-gold)">$3,200 + 640 算力点</div><div class="gauge-status">已完成任务</div></div>
                    <div class="gauge-card"><div class="gauge-label">平均交付周期</div><div class="gauge-value">4.2 天</div><div class="gauge-status">比预期快 30%</div></div>
                </div>
            </div>`;
    } else if (currentRole === 'provider') {
        el.innerHTML = `
            <div class="role-dashboard">
                <div class="role-dash-card" onclick="document.querySelector('[data-view=talent]').click()">
                    <div class="role-dash-icon purple">👤</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">我的技能卡片</div>
                        <div class="role-dash-desc">更新技能标签、能力雷达和作品集，让需求方找到你</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=market]').click()">
                    <div class="role-dash-icon blue">🎯</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">浏览需求</div>
                        <div class="role-dash-desc">查看最新的任务需求，按匹配度、价格、时长筛选</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=matching]').click()">
                    <div class="role-dash-icon green">⚡</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">需求匹配</div>
                        <div class="role-dash-desc">AI 自动匹配你的技能与需求方要求，推送最合适的任务</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
                <div class="role-dash-card" onclick="document.querySelector('[data-view=contract]').click()">
                    <div class="role-dash-icon gold">💰</div>
                    <div class="role-dash-body">
                        <div class="role-dash-title">我的任务</div>
                        <div class="role-dash-desc">进行中的任务、待交付里程碑、已收款记录</div>
                    </div>
                    <div class="role-dash-arrow">→</div>
                </div>
            </div>
            <div class="market-hero" style="margin-top:8px">
                <div class="market-title">
                    <h1>技能方概览</h1>
                    <p class="subtitle">技能方 · 智能合约安全 · 信誉 94 · 完成率 100%</p>
                </div>
                <div class="market-gauges">
                    <div class="gauge-card"><div class="gauge-label">能力总分</div><div class="gauge-value" style="color:var(--accent)">88</div><div class="gauge-status">六维雷达综合评分</div></div>
                    <div class="gauge-card"><div class="gauge-label">匹配需求</div><div class="gauge-value">4</div><div class="gauge-status">匹配度 > 70% 的需求</div></div>
                    <div class="gauge-card"><div class="gauge-label">进行中任务</div><div class="gauge-value" style="color:var(--accent)">1</div><div class="gauge-status">预计 3 天后交付</div></div>
                    <div class="gauge-card"><div class="gauge-label">总收入</div><div class="gauge-value" style="color:var(--token-gold)">$8,600 + 1,720 算力点</div><div class="gauge-status">近 30 天</div></div>
                </div>
            </div>`;
    }
}

function showQuickTaskModal() {
    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:2000;display:flex;align-items:center;justify-content:center';
    modal.innerHTML = `
        <div style="background:var(--bg-panel);border:1px solid var(--border);border-radius:var(--radius);padding:32px;max-width:520px;width:90%">
            <h3 style="margin-bottom:20px">发布新需求</h3>
            <div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">需求标题</label><input style="width:100%;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);font-size:14px" placeholder="例：需要一个 DeFi 合约安全审计"></div>
            <div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">详细描述</label><textarea style="width:100%;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);font-size:14px;min-height:80px;resize:vertical" placeholder="描述你需要的技能、交付物、时间要求..."></textarea></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
                <div><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">预算（USDC）</label><input style="width:100%;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);font-size:14px" placeholder="例：2000"></div>
                <div><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">算力资源激励</label><input style="width:100%;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);font-size:14px" placeholder="例：400"></div>
            </div>
            <div style="margin-bottom:16px"><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">期望交付周期</label>
                <div style="display:flex;gap:8px">
                    <button class="btn-small" style="flex:1;padding:8px;background:var(--accent-dim);border:1px solid var(--accent);color:var(--accent);border-radius:6px;cursor:pointer;font-size:12px">1-3 天</button>
                    <button class="btn-small" style="flex:1;padding:8px;background:var(--bg-secondary);border:1px solid var(--border);color:var(--text-secondary);border-radius:6px;cursor:pointer;font-size:12px">1 周</button>
                    <button class="btn-small" style="flex:1;padding:8px;background:var(--bg-secondary);border:1px solid var(--border);color:var(--text-secondary);border-radius:6px;cursor:pointer;font-size:12px">2 周</button>
                    <button class="btn-small" style="flex:1;padding:8px;background:var(--bg-secondary);border:1px solid var(--border);color:var(--text-secondary);border-radius:6px;cursor:pointer;font-size:12px">1 月+</button>
                </div>
            </div>
            <div style="display:flex;gap:12px">
                <button style="flex:1;padding:10px;background:var(--accent);color:#000;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer" onclick="alert('连接钱包后可发布需求，需质押 200 算力点');this.closest('div[style]').remove()">发布需求（质押 200 算力点）</button>
                <button style="padding:10px 20px;background:var(--bg-secondary);color:var(--text-secondary);border:1px solid var(--border);border-radius:8px;font-size:14px;cursor:pointer" onclick="this.closest('div[style]').remove()">取消</button>
            </div>
            <p style="font-size:11px;color:var(--text-secondary);margin-top:12px">发布需求需质押 200 算力点，任务完成后退还 180 算力点（10% 基础设施费）</p>
        </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
}

/* ==================== AI 雷达评估引擎 ==================== */
function computeRadarFromResume(t) {
    // 基于已验证履历自动计算六维雷达值
    const v = t.resume.filter(r => r.verified);
    const scores = { technical: 50, collaboration: 50, output: 50, onchain: 50, growth: 50, reliability: 50 };
    v.forEach(r => {
        const val = r.value.toLowerCase();
        if (r.label.includes('技术') || r.label.includes('Stack') || r.label.includes('开源')) scores.technical = Math.min(95, scores.technical + 15);
        if (r.label.includes('年限') && parseInt(val) >= 3) scores.technical = Math.min(95, scores.technical + 10);
        if (r.label.includes('项目') || r.label.includes('部署') || r.label.includes('上线')) scores.output = Math.min(95, scores.output + 15);
        if (r.label.includes('GitHub') || r.label.includes('链上') || r.label.includes('审计')) scores.onchain = Math.min(95, scores.onchain + 20);
        if (r.label.includes('论文') || r.label.includes('Kaggle') || r.label.includes('增长')) scores.growth = Math.min(95, scores.growth + 15);
        if (r.label.includes('赏金') || r.label.includes('金牌') || r.label.includes('声望')) scores.reliability = Math.min(95, scores.reliability + 12);
        if (r.label.includes('社区') || r.label.includes('KOL')) scores.collaboration = Math.min(95, scores.collaboration + 15);
    });
    // 融入社区背书评分
    const myEndorsements = (AppData.endorsements || []).filter(e => e.targetType === 'talent' && e.targetId === t.id && e.verified);
    if (myEndorsements.length) {
        const avgRating = myEndorsements.reduce((s, e) => s + e.rating, 0) / myEndorsements.length;
        scores.reliability = Math.min(95, Math.round(scores.reliability * 0.7 + avgRating * 0.3));
        scores.collaboration = Math.min(95, Math.round(scores.collaboration * 0.8 + avgRating * 0.2));
    }
    return scores;
}

/* ==================== 档案编辑 ==================== */
function showEditProfileModal(t) {
    const modal = document.createElement('div');
    modal.id = 'edit-profile-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:2000;display:flex;align-items:center;justify-content:center;padding:20px';

    // AI评估雷达（只读展示）
    const aiRadar = computeRadarFromResume(t);
    const radarDisplay = AppData.dimensions.map(d => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border)">
            <span style="font-size:12px;color:var(--text-secondary)">${d.label}</span>
            <div style="display:flex;align-items:center;gap:8px">
                <div style="width:100px;height:6px;background:var(--bg-hover);border-radius:3px;overflow:hidden">
                    <div style="width:${aiRadar[d.key]}%;height:100%;background:var(--accent);border-radius:3px"></div>
                </div>
                <span style="font-size:12px;font-weight:600;color:var(--accent);min-width:28px;text-align:right">${aiRadar[d.key]}</span>
            </div>
        </div>
    `).join('');

    const isProvider = currentRole === 'provider';
    const resumeCols = isProvider ? '1fr 1fr 40px' : '1fr 1fr auto auto 40px';

    const resumeRows = t.resume.map((r, i) => {
        if (isProvider) {
            return `
            <div class="edit-resume-row" style="display:grid;grid-template-columns:${resumeCols};gap:8px;margin-bottom:8px;align-items:center" data-idx="${i}">
                <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标签" value="${r.label}" class="resume-label">
                <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="内容" value="${r.value}" class="resume-value">
                <button style="background:transparent;border:1px solid var(--danger);color:var(--danger);border-radius:6px;cursor:pointer;font-size:12px" onclick="this.closest('.edit-resume-row').remove()">删</button>
            </div>`;
        }
        const vBadge = r.verified
            ? `<span style="font-size:10px;color:var(--accent);background:var(--accent-dim);padding:2px 6px;border-radius:4px;white-space:nowrap" title="验证者: ${r.verifiedBy || '系统'}">✓ 已验证</span>`
            : `<span style="font-size:10px;color:var(--warning);background:rgba(245,158,11,0.1);padding:2px 6px;border-radius:4px;white-space:nowrap">⏳ 待验证</span>`;
        const inviteBtn = !r.verified ? `<button class="invite-verify-btn" style="padding:2px 8px;background:var(--info);color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:11px;white-space:nowrap" data-idx="${i}">邀请验证</button>` : '';
        return `
        <div class="edit-resume-row" style="display:grid;grid-template-columns:${resumeCols};gap:8px;margin-bottom:8px;align-items:center" data-idx="${i}">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标签" value="${r.label}" class="resume-label">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="内容" value="${r.value}" class="resume-value">
            ${vBadge}
            ${inviteBtn}
            <button style="background:transparent;border:1px solid var(--danger);color:var(--danger);border-radius:6px;cursor:pointer;font-size:12px" onclick="this.closest('.edit-resume-row').remove()">删</button>
        </div>`;
    }).join('');

    const portfolioRows = t.portfolio.map((p, i) => `
        <div class="edit-portfolio-row" style="display:grid;grid-template-columns:40px 1fr 1fr 1fr 40px;gap:8px;margin-bottom:8px" data-idx="${i}">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px;text-align:center" placeholder="图标" value="${p.icon}" class="pf-icon" maxlength="2">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标题" value="${p.title}" class="pf-title">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="描述" value="${p.desc}" class="pf-desc">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标签" value="${p.meta}" class="pf-meta">
            <button style="background:transparent;border:1px solid var(--danger);color:var(--danger);border-radius:6px;cursor:pointer;font-size:12px" onclick="this.closest('.edit-portfolio-row').remove()">删</button>
        </div>
    `).join('');

    modal.innerHTML = `
        <div style="background:var(--bg-panel);border:1px solid var(--border);border-radius:var(--radius);padding:28px;max-width:720px;width:100%;max-height:90vh;overflow-y:auto">
            <h3 style="margin-bottom:20px">${currentRole === 'provider' ? '编辑技能卡片' : '编辑人才档案'}</h3>

            <div style="margin-bottom:18px"><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">姓名 / 昵称</label>
                <input id="edit-name" style="width:100%;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);font-size:14px" value="${t.name}"></div>
            <div style="margin-bottom:18px"><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">角色 / 职位</label>
                <input id="edit-role" style="width:100%;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);font-size:14px" value="${t.role}"></div>
            <div style="margin-bottom:18px"><label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px">头像（单个文字）</label>
                <input id="edit-avatar" style="width:60px;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);font-size:14px;text-align:center" value="${t.avatar}" maxlength="1"></div>

            <div style="margin-bottom:18px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                    <h4 style="font-size:13px;font-weight:600;color:var(--text-primary)">六维能力雷达</h4>
                    <span style="font-size:11px;color:var(--text-secondary)">${isProvider ? '由 AI 根据履历和作品自动计算，不可手动编辑' : '由 AI 根据已验证履历自动计算，不可手动编辑'}</span>
                </div>
                <div style="background:var(--bg-primary);border-radius:8px;padding:12px 16px;margin-bottom:8px">
                    ${radarDisplay}
                </div>
                <p style="font-size:11px;color:var(--text-secondary)">${isProvider ? '完善履历和作品集后，雷达值会自动重新计算' : '邀请他人验证履历后，雷达值会自动重新计算'}</p>
            </div>

            <div style="margin-bottom:18px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                    <h4 style="font-size:13px;font-weight:600;color:var(--text-primary)">${isProvider ? '技能标签 / 履历' : '链上履历'}</h4>
                    <button style="padding:4px 10px;background:var(--accent-dim);border:1px solid var(--accent);color:var(--accent);border-radius:6px;cursor:pointer;font-size:12px" id="add-resume-btn">+ 添加</button>
                </div>
                <div id="edit-resume-list">${resumeRows}</div>
            </div>

            <div style="margin-bottom:24px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                    <h4 style="font-size:13px;font-weight:600;color:var(--text-primary)">作品集 / 代表作</h4>
                    <button style="padding:4px 10px;background:var(--accent-dim);border:1px solid var(--accent);color:var(--accent);border-radius:6px;cursor:pointer;font-size:12px" id="add-portfolio-btn">+ 添加</button>
                </div>
                <div id="edit-portfolio-list">${portfolioRows}</div>
            </div>

            <div style="display:flex;gap:12px">
                <button id="edit-save-btn" style="flex:1;padding:10px;background:var(--accent);color:#000;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">保存更改</button>
                <button id="edit-cancel-btn" style="padding:10px 20px;background:var(--bg-secondary);color:var(--text-secondary);border:1px solid var(--border);border-radius:8px;font-size:14px;cursor:pointer">取消</button>
            </div>
            <p style="font-size:11px;color:var(--text-secondary);margin-top:12px">${isProvider ? '保存后档案信息立即更新。技能方可自由填写履历和作品，需求方根据作品质量自主选择。' : '保存后档案信息立即更新。新添加的履历默认状态为「待验证」，需邀请他人验证后才会影响雷达评分。'}</p>
        </div>`;

    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });

    // 邀请验证按钮
    document.querySelectorAll('#edit-profile-modal .invite-verify-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            const addr = prompt('请输入验证者钱包地址或选择联系人：\n例：0x4f5a...2c8d（前同事）');
            if (addr && addr.trim()) {
                t.resume[idx].verified = true;
                t.resume[idx].verifiedBy = addr.trim();
                t.resume[idx].source = 'endorser';
                // 重新计算雷达
                t.radar = computeRadarFromResume(t);
                // 刷新弹窗
                modal.remove();
                showEditProfileModal(t);
            }
        });
    });

    // 添加履历
    document.getElementById('add-resume-btn').addEventListener('click', () => {
        const list = document.getElementById('edit-resume-list');
        const row = document.createElement('div');
        row.className = 'edit-resume-row';
        const addCols = isProvider ? '1fr 1fr 40px' : '1fr 1fr auto auto 40px';
        row.style.cssText = `display:grid;grid-template-columns:${addCols};gap:8px;margin-bottom:8px;align-items:center`;
        if (isProvider) {
            row.innerHTML = `
                <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标签" class="resume-label">
                <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="内容" class="resume-value">
                <button style="background:transparent;border:1px solid var(--danger);color:var(--danger);border-radius:6px;cursor:pointer;font-size:12px" onclick="this.closest('.edit-resume-row').remove()">删</button>`;
        } else {
            row.innerHTML = `
                <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标签" class="resume-label">
                <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="内容" class="resume-value">
                <span style="font-size:10px;color:var(--warning);background:rgba(245,158,11,0.1);padding:2px 6px;border-radius:4px;white-space:nowrap">⏳ 待验证</span>
                <span></span>
                <button style="background:transparent;border:1px solid var(--danger);color:var(--danger);border-radius:6px;cursor:pointer;font-size:12px" onclick="this.closest('.edit-resume-row').remove()">删</button>`;
        }
        list.appendChild(row);
    });

    // 添加作品
    document.getElementById('add-portfolio-btn').addEventListener('click', () => {
        const list = document.getElementById('edit-portfolio-list');
        const row = document.createElement('div');
        row.className = 'edit-portfolio-row';
        row.style.cssText = 'display:grid;grid-template-columns:40px 1fr 1fr 1fr 40px;gap:8px;margin-bottom:8px';
        row.innerHTML = `
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px;text-align:center" placeholder="图标" class="pf-icon" maxlength="2">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标题" class="pf-title">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="描述" class="pf-desc">
            <input style="padding:8px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);font-size:13px" placeholder="标签" class="pf-meta">
            <button style="background:transparent;border:1px solid var(--danger);color:var(--danger);border-radius:6px;cursor:pointer;font-size:12px" onclick="this.closest('.edit-portfolio-row').remove()">删</button>`;
        list.appendChild(row);
    });

    // 取消
    document.getElementById('edit-cancel-btn').addEventListener('click', () => modal.remove());

    // 保存
    document.getElementById('edit-save-btn').addEventListener('click', () => {
        t.name = document.getElementById('edit-name').value.trim() || t.name;
        t.role = document.getElementById('edit-role').value.trim() || t.role;
        t.avatar = document.getElementById('edit-avatar').value.trim() || t.avatar;

        // 履历
        const newResume = [];
        const oldResume = t.resume;
        document.querySelectorAll('#edit-profile-modal .edit-resume-row').forEach((row, idx) => {
            const label = row.querySelector('.resume-label').value.trim();
            const value = row.querySelector('.resume-value').value.trim();
            if (label && value) {
                if (isProvider) {
                    newResume.push({ label, value });
                } else {
                    const old = oldResume[idx];
                    newResume.push({
                        label, value,
                        verified: old ? old.verified : false,
                        verifiedBy: old ? old.verifiedBy : null,
                        source: old ? old.source : 'self'
                    });
                }
            }
        });
        if (newResume.length) t.resume = newResume;

        // 重新计算雷达
        t.radar = computeRadarFromResume(t);

        // 作品
        const newPortfolio = [];
        document.querySelectorAll('#edit-profile-modal .edit-portfolio-row').forEach(row => {
            const icon = row.querySelector('.pf-icon').value.trim() || '📄';
            const title = row.querySelector('.pf-title').value.trim();
            const desc = row.querySelector('.pf-desc').value.trim();
            const meta = row.querySelector('.pf-meta').value.trim();
            if (title && desc) newPortfolio.push({ icon, title, desc, meta });
        });
        if (newPortfolio.length) t.portfolio = newPortfolio;

        modal.remove();
        renderTalentDetail(t);
        renderRadar(t);
        renderTalentList();
    });
}

/* ==================== 主初始化 ==================== */
function initApp() {
    initNavigation();
    initTalentView();
    initCompanyView();
    initContractView();
    initSettlementView();
    initMarketView();
    initMatchingView();
    initEvaluatorView();
    initResourceView();
    initDAOView();
    updateHeaderResources();

    setTimeout(() => {
        if (currentRole === 'talent' || currentRole === 'provider') {
            const self = AppData.talents[0];
            const item = document.querySelector(`[data-talent="${self.id}"]`);
            if (item) item.click();
        }
    }, 100);
}

/* ==================== 通用 ==================== */
function updateHeaderResources() {
    const el = document.getElementById('user-token-display');
    if (el) {
        el.textContent = (currentRole === 'enterprise' ? '45,000' : '12,500') + ' 算力点';
    }
}

function initNavigation() {
    const navBtns = document.querySelectorAll('.nav-btn');
    const views = document.querySelectorAll('.view');
    navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetView = btn.dataset.view;
            navBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            views.forEach(v => v.classList.remove('active'));
            document.getElementById('view-' + targetView).classList.add('active');
            if (targetView === 'talent' && selectedTalent) {
                setTimeout(() => renderRadar(selectedTalent), 50);
            }
        });
    });
}

/* ==================== 市场视图 ==================== */
function initMarketView() {
    const viz = new MarketVisualizer();
    viz.init();
    renderHeatmap();
    renderLogs();
    simulateMarketPulse();

    const title = document.querySelector('#view-market .market-title h1');
    if (title) title.textContent = currentRole === 'enterprise' ? '招聘市场脉冲' : '就业市场脉冲';
    const subtitle = document.querySelector('#view-market .subtitle');
    if (subtitle) {
        subtitle.textContent = currentRole === 'enterprise'
            ? '实时监测人才供需错配，错配时自动激活全节点匹配'
            : '实时监测岗位供需动态，高错配赛道意味着更高议价权';
    }
}

/* ==================== 人才视图 ==================== */
function initTalentView() {
    renderTalentList();
    const searchInput = document.getElementById('talent-search');
    if (searchInput) {
        searchInput.placeholder = currentRole === 'enterprise' ? '搜索人才...' : '搜索其他人才...';
        searchInput.addEventListener('input', (e) => renderTalentList(e.target.value));
    }
    const panelTitle = document.querySelector('#view-talent .panel-header h3');
    if (panelTitle) {
        if (currentRole === 'enterprise') panelTitle.textContent = '人才库';
        else if (currentRole === 'provider') panelTitle.textContent = '技能档案';
        else panelTitle.textContent = '人才档案';
    }
}

function renderTalentList(filter = '') {
    const list = document.getElementById('talent-list');
    if (!list) return;
    list.innerHTML = '';
    let filtered = AppData.talents.filter(t => t.name.includes(filter) || t.role.includes(filter));
    if (currentRole === 'talent' || currentRole === 'provider') {
        filtered = filtered.sort((a, b) => (a.id === 't1' ? -1 : b.id === 't1' ? 1 : 0));
    }
    filtered.forEach(t => {
        const item = document.createElement('div');
        item.className = 'talent-item' + (selectedTalent && selectedTalent.id === t.id ? ' active' : '');
        item.dataset.talent = t.id;
        const avgScore = Math.round(Object.values(t.radar).reduce((a, b) => a + b, 0) / Object.values(t.radar).length);
        const isSelf = (currentRole === 'talent' || currentRole === 'provider') && t.id === 't1';
        const selfLabel = isSelf ? '<span style="color:var(--accent);font-size:10px"> [我]</span>' : '';
        item.innerHTML = `
            <div class="talent-avatar">${t.avatar}</div>
            <div class="talent-meta"><div class="talent-name">${t.name}${selfLabel}</div><div class="talent-role">${t.role}</div></div>
            <div class="talent-score">${avgScore}</div>
        `;
        item.addEventListener('click', () => {
            document.querySelectorAll('.talent-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
            selectedTalent = t;
            renderTalentDetail(t);
            renderRadar(t);
        });
        list.appendChild(item);
    });
}

function renderTalentDetail(t) {
    document.getElementById('selected-wallet').textContent = t.wallet;
    document.getElementById('onchain-resume').innerHTML = t.resume.map(r => {
        if (currentRole === 'provider') {
            return `<div class="detail-row"><span>${r.label}</span><span style="color:var(--text-primary);font-weight:600">${r.value}</span></div>`;
        }
        const verifiedBadge = r.verified
            ? `<span style="display:inline-flex;align-items:center;gap:3px;font-size:10px;color:var(--accent);background:var(--accent-dim);padding:1px 6px;border-radius:4px;margin-left:6px" title="验证者: ${r.verifiedBy || '系统'}">✓ 已验证</span>`
            : `<span style="display:inline-flex;align-items:center;gap:3px;font-size:10px;color:var(--warning);background:rgba(245,158,11,0.1);padding:1px 6px;border-radius:4px;margin-left:6px">⏳ 待验证</span>`;
        return `<div class="detail-row"><span>${r.label}</span><span style="color:var(--text-primary);font-weight:600">${r.value}${verifiedBadge}</span></div>`;
    }).join('');
    document.getElementById('portfolio-content').innerHTML = t.portfolio.map(p => `
        <div class="portfolio-item"><div class="portfolio-thumb">${p.icon}</div>
        <div class="portfolio-info"><div class="portfolio-title">${p.title}</div><div class="portfolio-desc">${p.desc}</div><div class="portfolio-meta">${p.meta}</div></div></div>
    `).join('');
    document.getElementById('reviews-content').innerHTML = t.reviews.map(r => `
        <div class="review-item"><div class="review-header"><span class="review-author">${r.author}</span><span class="review-rating">${r.rating}</span></div><div class="review-text">${r.text}</div></div>
    `).join('');
    document.getElementById('resource-content').innerHTML = t.resources.map(tok => `
        <div class="resource-row"><span class="resource-name">${tok.name}</span><div><span class="resource-value">${tok.value}</span><span class="resource-change ${tok.up ? 'up' : 'down'}">${tok.change}</span></div></div>
    `).join('');
    // 社区背书
    renderEndorsements('talent', t.id, 'talent-endorsements');

    // 编辑按钮（仅自己可见）
    const isSelf = (currentRole === 'talent' || currentRole === 'provider') && t.id === 't1';
    const header = document.querySelector('#view-talent .radar-panel .panel-header');
    let editBtn = header ? header.querySelector('.edit-profile-btn') : null;
    if (isSelf && header) {
        if (!editBtn) {
            editBtn = document.createElement('button');
            editBtn.className = 'edit-profile-btn';
            editBtn.style.cssText = 'margin-left:auto;padding:4px 12px;background:var(--accent-dim);border:1px solid var(--accent);color:var(--accent);border-radius:6px;cursor:pointer;font-size:12px;font-weight:600';
            editBtn.textContent = '编辑档案';
            header.appendChild(editBtn);
        }
        editBtn.onclick = () => showEditProfileModal(t);
    } else if (editBtn) {
        editBtn.remove();
    }
}

function renderRadar(talent, job = null) {
    if (!radarChart) radarChart = new RadarChart('radar-canvas');
    if (!job) {
        const engine = new MatchingEngine();
        const matches = engine.findMatches(talent);
        if (matches.length > 0) job = matches[0].job;
    }
    selectedJob = job;
    radarChart.animate([talent.radar], job ? job.radar : null);
}

/* ==================== 企业视图 ==================== */
function initCompanyView() {
    renderCompanyList();
    const panelTitle = document.querySelector('#view-company .panel-header h3');
    if (panelTitle) panelTitle.textContent = currentRole === 'enterprise' ? '我的企业' : '企业库';
    const radarTitle = document.getElementById('company-radar-title');
    if (radarTitle) radarTitle.textContent = currentRole === 'enterprise' ? '企业信誉雷达' : '企业信誉雷达';

    // 企业模式下自动选中自己的公司
    if (currentRole === 'enterprise') {
        setTimeout(() => {
            const item = document.querySelector('[data-company="c1"]');
            if (item) item.click();
        }, 100);
    }
}

function renderCompanyList() {
    const list = document.getElementById('company-list');
    if (!list) return;
    list.innerHTML = '';
    let companies = AppData.companies;
    if (currentRole === 'enterprise') companies = AppData.companies.filter(c => c.id === 'c1');
    companies.forEach(c => {
        const item = document.createElement('div');
        item.className = 'company-item' + (selectedCompany && selectedCompany.id === c.id ? ' active' : '');
        item.dataset.company = c.id;
        item.innerHTML = `
            <div class="company-logo">${c.logo}</div>
            <div class="company-meta"><div class="company-name">${c.name}</div><div class="company-type">${c.type}</div></div>
            <span class="company-badge ${c.verified ? 'verified' : 'pending'}">${c.verified ? '已认证' : '待认证'}</span>
        `;
        item.addEventListener('click', () => {
            document.querySelectorAll('.company-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
            selectedCompany = c;
            renderCompanyDetail(c);
        });
        list.appendChild(item);
    });
}

function renderCompanyDetail(c) {
    document.getElementById('company-wallet').textContent = c.wallet;

    // ---- 企业信誉雷达图 ----
    renderCompanyRadar(c);

    // ---- 企业信息 ----
    const detail = document.getElementById('company-detail');
    detail.innerHTML = `
        <div class="panel detail-card">
            <div class="detail-header"><span class="detail-icon">🏢</span><h4>企业信息</h4></div>
            <div class="detail-content">
                <div class="detail-row"><span>企业名称</span><span style="color:var(--text-primary);font-weight:600">${c.name}</span></div>
                <div class="detail-row"><span>类型</span><span>${c.type}</span></div>
                <div class="detail-row"><span>信誉分</span><span style="color:var(--accent)">${c.reputation}</span></div>
                <div class="detail-row"><span>认证状态</span><span class="company-badge ${c.verified ? 'verified' : 'pending'}">${c.verified ? (c.verification ? c.verification.level : '已认证') : '待认证'}</span></div>
                <div class="detail-row"><span>已质押</span><span style="color:var(--token-gold)">${c.stakedResources.toLocaleString()} 算力点</span></div>
                <div class="detail-row"><span>发布岗位</span><span>${c.postedJobs} 个</span></div>
            </div>
        </div>
        <div class="panel detail-card">
            <div class="detail-header"><span class="detail-icon">📋</span><h4>企业简介</h4></div>
            <div class="detail-content">${c.desc}</div>
        </div>`;

    // ---- 评估报告面板 ----
    renderCompanyEvaluations(c);

    // ---- 社区背书面板 ----
    renderEndorsements('company', c.id, 'company-endorsements');

    // ---- 开放岗位 ----
    const jobsContainer = document.getElementById('company-jobs');
    let companyJobs = AppData.jobs.filter(j => j.companyId === c.id);
    const newJobBtn = document.getElementById('new-job-btn');
    if (currentRole === 'enterprise' && c.id === 'c1') {
        newJobBtn.style.display = '';
        newJobBtn.innerHTML = `<button class="btn-small" onclick="alert('连接钱包后可发布新岗位，需质押 500 算力点')">+ 发布新岗位</button>`;
    } else {
        newJobBtn.style.display = 'none';
    }
    jobsContainer.innerHTML = companyJobs.map(j => {
        const applyBtn = currentRole === 'talent'
            ? `<div class="job-stake">🪙 需质押 ${j.stakeRequired} 算力点 申请 · <button class="btn-claim" style="margin-left:8px" onclick="alert('申请岗位需质押 ${j.stakeRequired} 算力点')">立即申请</button></div>`
            : `<div class="job-stake">🪙 需质押 ${j.stakeRequired} 算力点 申请 · 发布于 ${c.name}</div>`;
        return `
        <div class="job-card">
            <div class="job-header"><div class="job-title">${j.title}</div><div class="job-salary">${j.salary}</div></div>
            <div class="job-desc">${j.desc}</div>
            <div class="job-meta">${j.tags.map(t => `<span class="job-tag">${t}</span>`).join('')}</div>
            ${applyBtn}
        </div>`;
    }).join('');
}

function renderCompanyRadar(c) {
    if (!companyRadarChart) {
        companyRadarChart = new RadarChart('company-radar-canvas', { dimensions: AppData.companyDimensions });
    }
    const legendEl = document.getElementById('company-radar-legend');
    if (legendEl) {
        legendEl.innerHTML = `
            <div class="legend-item"><span class="legend-color" style="background:var(--accent)"></span><span class="legend-label">${c.name}</span></div>
            <div class="legend-item" style="margin-top:8px;font-size:11px;color:var(--text-secondary)">综合: <span style="color:var(--accent);font-weight:700">${c.reputation}</span></div>`;
    }
    companyRadarChart.animate([c.radar], null);
}

function renderCompanyEvaluations(c) {
    const panel = document.getElementById('company-evaluations-panel');
    const container = document.getElementById('company-evaluations');
    const verifyBadge = document.getElementById('company-verify-badge');

    if (!c.evaluations || c.evaluations.length === 0) {
        panel.style.display = 'none';
        return;
    }

    panel.style.display = '';
    if (c.verified && c.verification) {
        verifyBadge.style.display = '';
        verifyBadge.textContent = c.verification.level;
        verifyBadge.style.background = 'var(--accent-dim)';
        verifyBadge.style.color = 'var(--accent)';
    } else {
        verifyBadge.style.display = '';
        verifyBadge.textContent = '待认证';
        verifyBadge.style.background = 'rgba(245,158,11,0.15)';
        verifyBadge.style.color = 'var(--warning)';
    }

    container.innerHTML = c.evaluations.map(ev => {
        const stars = Math.round(ev.rating / 20);
        const starStr = '★'.repeat(stars) + '☆'.repeat(5 - stars);
        const scoreItems = Object.entries(ev.scores).map(([k, v]) => {
            const labels = { tech:'技术', culture:'文化', salary:'薪资', growth:'成长', reputation:'声誉',
                payment:'付款', communication:'沟通', description:'描述', dispute:'争议处理',
                governance:'治理参与', branding:'品牌', developer:'开发者关系', transparency:'透明度',
                verification:'验证', team:'团队', transparency:'透明度' };
            return `<div class="detail-row"><span>${labels[k] || k}</span><span style="color:${v >= 90 ? 'var(--accent)' : v >= 75 ? 'var(--text-primary)' : 'var(--warning)'}; font-weight:600">${v}</span></div>`;
        }).join('');
        return `
            <div class="review-item" style="padding:16px 0">
                <div class="review-header">
                    <span class="review-author">评估者 ${ev.evaluator}</span>
                    <span class="review-rating">${starStr} <span style="color:var(--accent);font-weight:700">${ev.rating}</span></span>
                </div>
                <div style="font-size:11px;color:var(--text-secondary);margin:4px 0 8px">${ev.type} · ${ev.date}</div>
                <div class="review-text">${ev.summary}</div>
                <div class="detail-content" style="margin-top:8px;grid-template-columns:repeat(3,1fr);display:grid;gap:4px 16px">${scoreItems}</div>
            </div>`;
    }).join('');
}

/* ==================== 匹配视图 ==================== */
function initMatchingView() {
    renderMatchingUI();
    const computeSlider = document.getElementById('compute-slider');
    const computeCost = document.getElementById('compute-cost');
    if (computeSlider && computeCost) {
        computeSlider.addEventListener('input', (e) => {
            currentComputeCost = parseInt(e.target.value);
            computeCost.textContent = currentComputeCost + ' 算力点';
        });
    }
    const stakeBtn = document.getElementById('stake-match');
    if (stakeBtn) {
        stakeBtn.addEventListener('click', () => {
            alert('质押功能：连接钱包后可质押算力点获取永久算力加成与治理投票权');
        });
    }
    const panelTitle = document.querySelector('#view-matching .panel-header h3');
    if (panelTitle) panelTitle.textContent = currentRole === 'enterprise' ? '人才匹配控制台' : '岗位匹配控制台';
    const resultTitle = document.querySelector('#view-matching .matching-results .panel-header h3');
    if (resultTitle) resultTitle.textContent = currentRole === 'enterprise' ? '推荐人才' : '推荐岗位';
}

/* ==================== 评估视图 ==================== */
function initEvaluatorView() {
    renderTaskList();
    renderEvaluatorList();
    const refreshBtn = document.getElementById('refresh-tasks');
    if (refreshBtn) refreshBtn.addEventListener('click', renderTaskList);
    const panelTitle = document.querySelector('#view-evaluator .panel:first-child .panel-header h3');
    if (panelTitle) panelTitle.textContent = currentRole === 'enterprise' ? '发布评估任务' : '待评估任务';
}

function renderTaskList() {
    const list = document.getElementById('task-list');
    if (!list) return;
    list.innerHTML = '';
    AppData.evaluationTasks.forEach(task => {
        const item = document.createElement('div');
        item.className = 'task-item';
        const actionBtn = currentRole === 'enterprise'
            ? `<button class="btn-claim" style="background:var(--info)" onclick="alert('发布评估任务需质押 2000 算力点')">发布任务</button>`
            : `<button class="btn-claim" onclick="claimTask('${task.id}')">接受任务</button>`;
        item.innerHTML = `
            <div class="task-header"><div class="task-title">${task.title}</div><div class="task-reward">+${task.reward} 算力点</div></div>
            <div class="task-desc">${task.desc}</div>
            <div class="task-meta"><span>类型: ${task.type}</span><span>难度: ${task.difficulty}</span><span>已有 ${task.applicants} 人申请</span></div>
            <div class="task-progress"><div class="task-progress-fill" style="width:${Math.random() * 60}%"></div></div>
            <div style="margin-top:10px">${actionBtn}</div>
        `;
        list.appendChild(item);
    });
}

function claimTask(taskId) {
    const task = AppData.evaluationTasks.find(t => t.id === taskId);
    if (task) {
        AppData.userResources += task.reward;
        updateHeaderResources();
        alert(`接受任务成功！完成后将获得 ${task.reward} 算力点 奖励。`);
    }
}

function renderEvaluatorList() {
    const list = document.getElementById('evaluator-list');
    if (!list) return;
    list.innerHTML = '';
    AppData.evaluators.forEach(ev => {
        const item = document.createElement('div');
        item.className = 'evaluator-item';
        item.innerHTML = `
            <div class="eval-rank ${ev.rank <= 3 ? 'top' : ''}">${ev.rank}</div>
            <div class="eval-info"><div class="eval-name">${ev.name}</div><div class="eval-reputation">信誉 ${ev.reputation} · 完成 ${ev.evaluations} 次评估 · 准确率 ${ev.accuracy}%</div></div>
            <div class="eval-earnings">${ev.earnings.toLocaleString()} 算力点</div>
        `;
        list.appendChild(item);
    });
}

/* ==================== 资源视图 ==================== */
function initResourceView() {
    renderResourceFlow();
    const assetTitle = document.querySelector('#view-resource .panel:nth-child(2) .panel-header h3');
    if (assetTitle) assetTitle.textContent = currentRole === 'enterprise' ? '企业资源' : '我的资源';
    const myBalance = document.getElementById('my-balance');
    const myStaked = document.getElementById('my-staked');
    const myEarned = document.getElementById('my-earned');
    if (currentRole === 'enterprise') {
        if (myBalance) myBalance.textContent = '45,000 算力点';
        if (myStaked) myStaked.textContent = '50,000 算力点';
        if (myEarned) myEarned.textContent = '预算池';
    } else {
        if (myBalance) myBalance.textContent = '12,500 算力点';
        if (myStaked) myStaked.textContent = '3,000 算力点';
        if (myEarned) myEarned.textContent = '8,400 算力点';
    }
}

function renderResourceFlow() {
    const list = document.getElementById('resource-flow-list');
    if (!list) return;
    list.innerHTML = '';
    let flows = AppData.resourceFlows;
    if (currentRole === 'enterprise') {
        flows = AppData.resourceFlows.filter(f =>
            f.actor.includes('企业') || f.actor.includes('匹配成功') || f.actor.includes('恶意行为')
        );
    } else {
        flows = AppData.resourceFlows.filter(f =>
            f.actor.includes('人才') || f.actor.includes('评估') || f.actor.includes('匹配成功') || f.actor.includes('DAO') || f.actor.includes('恶意行为')
        );
    }
    flows.forEach(flow => {
        const item = document.createElement('div');
        item.className = 'flow-item';
        item.innerHTML = `
            <div class="flow-direction">${flow.direction}</div>
            <div style="flex:1"><div class="flow-actor">${flow.actor}</div><div class="flow-action">${flow.action}</div></div>
            <div class="flow-amount">${flow.amount}</div>
        `;
        list.appendChild(item);
    });
}

/* ==================== 合同视图 ==================== */
function initContractView() {
    renderContractList();
    const newBtn = document.getElementById('new-contract-btn');
    if (newBtn) {
        newBtn.textContent = currentRole === 'enterprise' ? '+ 发起合同' : '+ 查看合同邀请';
        newBtn.onclick = () => {
            alert(currentRole === 'enterprise'
                ? '连接钱包后可向人才发起智能劳动合同'
                : '连接钱包后可查看待签署的合同邀请');
        };
    }
    const panelTitle = document.querySelector('#view-contract .panel:first-child .panel-header h3');
    if (panelTitle) panelTitle.textContent = currentRole === 'enterprise' ? '我的合同（企业方）' : '我的合同（人才方）';
}

function renderContractList() {
    const list = document.getElementById('contract-list');
    if (!list) return;
    list.innerHTML = '';
    let contracts = AppData.contracts;
    if (currentRole === 'enterprise') {
        contracts = AppData.contracts.filter(c => c.companyWallet === '0xdefi...a1b2');
    } else {
        contracts = AppData.contracts.filter(c => c.talentWallet === '0x7a3f...9e2d');
    }
    contracts.forEach(c => {
        const item = document.createElement('div');
        item.className = 'contract-item';
        item.dataset.contract = c.id;
        const statusLabels = { active: '履行中', pending: '待签署', completed: '已完成', disputed: '争议中' };
        item.innerHTML = `
            <div class="contract-type-icon ${c.type}">${c.icon}</div>
            <div class="contract-meta">
                <div class="contract-title-row">${c.title}</div>
                <div class="contract-parties">${c.company} ↔ ${c.talent}</div>
                <div class="contract-period">${c.startDate} → ${c.endDate}</div>
            </div>
            <span class="contract-status-badge ${c.status}">${statusLabels[c.status]}</span>
        `;
        item.addEventListener('click', () => {
            document.querySelectorAll('.contract-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
            renderContractDetail(c);
        });
        list.appendChild(item);
    });
}

function renderContractDetail(c) {
    const detail = document.getElementById('contract-detail');
    if (!detail) return;
    const statusLabels = { active: '履行中', pending: '待签署', completed: '已完成', disputed: '争议中' };

    let actionButtons = '';
    if (currentRole === 'enterprise') {
        if (c.status === 'active') {
            actionButtons = `
                <div class="contract-actions">
                    <button class="btn-action primary" onclick="alert('向人才发放本期工资')">立即发放</button>
                    <button class="btn-action warning" onclick="alert('提前终止需触发违约条款')">提前终止</button>
                </div>`;
        } else if (c.status === 'pending') {
            actionButtons = `
                <div class="contract-actions">
                    <button class="btn-action primary" onclick="alert('等待人才方签署')">催促签署</button>
                </div>`;
        }
    } else {
        if (c.status === 'active') {
            actionButtons = `
                <div class="contract-actions">
                    <button class="btn-action primary" onclick="alert('查看本期应发金额')">查看待收</button>
                    <button class="btn-action danger" onclick="alert('发起争议将提交 DAO 仲裁')">发起争议</button>
                </div>`;
        } else if (c.status === 'pending') {
            actionButtons = `
                <div class="contract-actions">
                    <button class="btn-action primary" onclick="alert('签署合同需支付 Gas 费')">签署合同</button>
                    <button class="btn-action warning" onclick="alert('可提出修改条款')">要求修改</button>
                </div>`;
        } else if (c.status === 'disputed') {
            actionButtons = `
                <div class="contract-actions">
                    <button class="btn-action primary" onclick="alert('提交补充证据')">提交证据</button>
                </div>`;
        }
    }

    detail.innerHTML = `
        <div class="detail-section">
            <div class="detail-section-title">基本信息</div>
            <div class="detail-grid">
                <div class="detail-field"><div class="detail-field-label">合同类型</div><div class="detail-field-value">${c.typeLabel}</div></div>
                <div class="detail-field"><div class="detail-field-label">状态</div><div class="detail-field-value"><span class="contract-status-badge ${c.status}">${statusLabels[c.status]}</span></div></div>
                <div class="detail-field"><div class="detail-field-label">企业方</div><div class="detail-field-value">${c.company}</div></div>
                <div class="detail-field"><div class="detail-field-label">人才方</div><div class="detail-field-value">${c.talent}</div></div>
                <div class="detail-field"><div class="detail-field-label">起始日</div><div class="detail-field-value">${c.startDate}</div></div>
                <div class="detail-field"><div class="detail-field-label">到期日</div><div class="detail-field-value">${c.endDate}</div></div>
            </div>
        </div>
        <div class="detail-section">
            <div class="detail-section-title">薪资结构</div>
            <div class="detail-grid">
                <div class="detail-field"><div class="detail-field-label">法币薪资</div><div class="detail-field-value fiat">${c.salaryFiat}</div></div>
                <div class="detail-field"><div class="detail-field-label">资源薪资</div><div class="detail-field-value resource">${c.salaryResource}</div></div>
                <div class="detail-field"><div class="detail-field-label">法币总额</div><div class="detail-field-value fiat">${c.totalFiat}</div></div>
                <div class="detail-field"><div class="detail-field-label">资源总额</div><div class="detail-field-value resource">${c.totalResource}</div></div>
                <div class="detail-field"><div class="detail-field-label">法币已付</div><div class="detail-field-value fiat">${c.paidFiat}</div></div>
                <div class="detail-field"><div class="detail-field-label">资源已付</div><div class="detail-field-value resource">${c.paidResource}</div></div>
            </div>
            ${c.salarySplit > 0 ? `
            <div class="salary-split" style="margin-top:12px">
                <span style="font-size:12px;color:var(--text-secondary)">薪资比例</span>
                <div style="flex:1;height:8px;background:var(--bg-hover);border-radius:4px;overflow:hidden;display:flex">
                    <div style="width:${c.salarySplit}%;background:var(--accent);height:100%"></div>
                    <div style="width:${100-c.salarySplit}%;background:var(--resource-gold);height:100%"></div>
                </div>
                <div class="split-labels">
                    <span class="split-fiat">${c.salarySplit}% 法币</span>
                    <span class="split-resource">${100-c.salarySplit}% 算力资源</span>
                </div>
            </div>` : ''}
        </div>
        <div class="detail-section">
            <div class="detail-section-title">合同条款</div>
            <div class="contract-terms">
                ${c.terms.map(t => `<div class="term-item"><span class="term-key">${t.key}：</span>${t.value}</div>`).join('')}
            </div>
        </div>
        <div class="detail-section">
            <div class="detail-section-title">链上时间线</div>
            <div class="contract-timeline">
                ${c.timeline.map(t => `
                    <div class="timeline-item">
                        <div class="timeline-dot ${t.color}"></div>
                        <div class="timeline-content">
                            <div class="timeline-text">${t.text}</div>
                            <div class="timeline-time">${t.time}</div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
        <div style="margin-top:12px;font-size:11px;color:var(--text-secondary)">
            链上交易: <span style="font-family:monospace">${c.txHash}</span>
        </div>
        ${actionButtons}
    `;
}

/* ==================== 社区背书渲染 ==================== */
function renderEndorsements(targetType, targetId, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const panel = container.closest('.panel');
    const list = AppData.endorsements.filter(e => e.targetType === targetType && e.targetId === targetId);

    if (list.length === 0) {
        if (panel) panel.style.display = 'none';
        return;
    }
    if (panel) panel.style.display = '';

    container.innerHTML = list.map(eb => {
        const typeInfo = AppData.endorsementTypes[eb.relation] || { label: eb.relation, icon: '📝' };
        const stars = Math.round(eb.rating / 20);
        const starStr = '★'.repeat(stars) + '☆'.repeat(5 - stars);
        const netVotes = eb.upvotes - eb.downvotes;
        const verifiedBadge = eb.verified
            ? `<span class="company-badge verified" style="font-size:10px;padding:1px 8px">已验证</span>`
            : `<span class="company-badge pending" style="font-size:10px;padding:1px 8px">待验证</span>`;

        return `
        <div style="padding:16px 0;border-bottom:1px solid var(--border)">
            <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div style="display:flex;align-items:center;gap:10px">
                    <div style="width:40px;height:40px;border-radius:10px;background:var(--bg-hover);display:flex;align-items:center;justify-content:center;font-size:20px">${typeInfo.icon}</div>
                    <div>
                        <div style="font-weight:600;font-size:13px">${eb.endorserName}</div>
                        <div style="font-size:11px;color:var(--text-secondary)">${typeInfo.label} · ${eb.cooperationPeriod}</div>
                    </div>
                </div>
                <div style="text-align:right">
                    <div style="font-size:20px;font-weight:700;color:var(--accent)">${eb.rating}</div>
                    <div style="font-size:11px;color:var(--warning)">${starStr}</div>
                </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
                ${eb.tags.map(t => `<span style="padding:2px 8px;background:var(--accent-dim);color:var(--accent);border-radius:4px;font-size:11px">${t}</span>`).join('')}
                ${verifiedBadge}
            </div>
            <div style="font-size:12px;color:var(--text-primary);line-height:1.7;margin-bottom:10px">${eb.content}</div>
            <div style="font-size:11px;color:var(--text-secondary);display:flex;gap:16px;flex-wrap:wrap">
                <span>👍 ${eb.upvotes} 👎 ${eb.downvotes}</span>
                <span>${eb.createdAt}</span>
                <span>质押: ${eb.stake} 算力点</span>
            </div>
            <div style="margin-top:8px;padding:8px 12px;background:var(--bg-primary);border-radius:8px">
                <div style="font-size:11px;color:var(--text-secondary);margin-bottom:4px">链上证据</div>
                <div style="font-size:11px;font-family:monospace;color:var(--text-secondary);line-height:1.6">${eb.evidence.map(ev => `<div>📎 ${ev}</div>`).join('')}</div>
            </div>
        </div>`;
    }).join('');
}

/* ==================== 结算视图 ==================== */
function initSettlementView() {
    renderSettlementList();
    renderSettlementConfig();
    const panelTitle = document.querySelector('#view-settlement .panel:first-child .panel-header h3');
    if (panelTitle) panelTitle.textContent = currentRole === 'enterprise' ? '发放记录' : '收入记录';
}

function renderSettlementList() {
    const list = document.getElementById('settlement-list');
    if (!list) return;
    list.innerHTML = '';
    let settlements = AppData.settlements;
    if (currentRole === 'enterprise') {
        settlements = AppData.settlements.filter(s => s.from.includes('Aurora') || s.from.includes('匹配引擎') || s.from.includes('企业'));
    } else {
        settlements = AppData.settlements.filter(s => s.to.includes('0x7a3f') || s.desc.includes('林晓峰'));
    }
    settlements.forEach(s => {
        const item = document.createElement('div');
        item.className = 'settlement-item';
        const typeClass = s.type === 'fiat' ? 'fiat' : s.type === 'resource' ? 'resource' : 'mixed';
        const statusColor = s.status === '已完成' ? 'var(--accent)' :
                           s.status === '已燃烧' ? 'var(--danger)' :
                           s.status === '已冻结' ? 'var(--warning)' : 'var(--text-secondary)';
        item.innerHTML = `
            <div class="settlement-icon ${typeClass}">${s.icon}</div>
            <div class="settlement-info">
                <div class="settlement-desc">${s.desc}</div>
                <div class="settlement-meta-row">${s.from} → ${s.to}</div>
            </div>
            <div class="settlement-amount">
                <div class="settlement-value ${typeClass}">${s.amount}</div>
                <div class="settlement-type" style="color:${statusColor}">${s.status} · ${s.time}</div>
            </div>
        `;
        list.appendChild(item);
    });
}

function renderSettlementConfig() {
    const config = document.getElementById('settlement-config');
    if (!config) return;
    if (currentRole === 'enterprise') {
        config.innerHTML = `
            <div class="config-section">
                <div class="config-title">企业发放配置</div>
                <div class="config-toggle">
                    <div><div class="config-toggle-label">法币自动发放</div><div class="config-toggle-desc">每月 1 日从托管账户自动扣款</div></div>
                    <div class="toggle-switch on" onclick="this.classList.toggle('on')"></div>
                </div>
                <div class="config-toggle">
                    <div><div class="config-toggle-label">算力资源自动发放</div><div class="config-toggle-desc">每月 1 日从质押池自动释放</div></div>
                    <div class="toggle-switch on" onclick="this.classList.toggle('on')"></div>
                </div>
                <div class="config-toggle">
                    <div><div class="config-toggle-label">里程碑自动验收</div><div class="config-toggle-desc">评估通过后立即释放</div></div>
                    <div class="toggle-switch on" onclick="this.classList.toggle('on')"></div>
                </div>
            </div>
            <div class="config-section">
                <div class="config-title">预算管理</div>
                <div class="stake-row">
                    <div><div class="stake-label">本月预算</div><div class="stake-desc">可用于工资发放的法币+算力资源</div></div>
                    <div class="stake-value" style="color:var(--accent)">$45,000 + 9,000 算力点</div>
                </div>
                <div class="stake-row">
                    <div><div class="stake-label">已发放</div><div class="stake-desc">本月已发放总额</div></div>
                    <div class="stake-value" style="color:var(--token-gold)">$28,500 + 5,700 算力点</div>
                </div>
                <div class="stake-row">
                    <div><div class="stake-label">剩余预算</div><div class="stake-desc">本月剩余可发放额度</div></div>
                    <div class="stake-value" style="color:var(--accent)">$16,500 + 3,300 算力点</div>
                </div>
            </div>
            <div class="config-section">
                <div class="config-title">托管账户</div>
                <div class="stake-row">
                    <div><div class="stake-label">法币托管地址</div><div class="stake-desc">USDC / USDT 发放地址</div></div>
                    <div class="stake-value" style="font-size:11px">0xdefi...a1b2</div>
                </div>
                <div class="stake-row">
                    <div><div class="stake-label">算力资源质押池</div><div class="stake-desc">算力点发放质押池</div></div>
                    <div class="stake-value resource" style="font-size:11px">0xdefi...a1b2</div>
                </div>
            </div>
        `;
    } else {
        config.innerHTML = `
            <div class="config-section">
                <div class="config-title">薪资比例配置</div>
                <div class="salary-split">
                    <span class="split-fiat" id="fiat-pct">70%</span>
                    <input type="range" class="split-slider" min="0" max="100" value="70" id="salary-split-slider">
                    <span class="split-resource" id="resource-pct">30%</span>
                </div>
                <div style="font-size:11px;color:var(--text-secondary)">调整默认的法币/算力资源薪资比例。个人偏好将应用于新合同创建时。</div>
            </div>
            <div class="config-section">
                <div class="config-title">自动发放设置</div>
                <div class="config-toggle">
                    <div><div class="config-toggle-label">法币自动收款</div><div class="config-toggle-desc">工资到账后自动转入钱包</div></div>
                    <div class="toggle-switch on" onclick="this.classList.toggle('on')"></div>
                </div>
                <div class="config-toggle">
                    <div><div class="config-toggle-label">算力资源自动收款</div><div class="config-toggle-desc">算力点发放后自动转入钱包</div></div>
                    <div class="toggle-switch on" onclick="this.classList.toggle('on')"></div>
                </div>
                <div class="config-toggle">
                    <div><div class="config-toggle-label">收益自动复投</div><div class="config-toggle-desc">收到算力点后自动质押获取算力加成</div></div>
                    <div class="toggle-switch" onclick="this.classList.toggle('on')"></div>
                </div>
            </div>
            <div class="config-section">
                <div class="config-title">收款账户</div>
                <div class="stake-row">
                    <div><div class="stake-label">法币收款地址</div><div class="stake-desc">USDC / USDT 接收地址</div></div>
                    <div class="stake-value" style="font-size:11px">0x7a3f...9e2d</div>
                </div>
                <div class="stake-row">
                    <div><div class="stake-label">算力资源收款地址</div><div class="stake-desc">算力点 / ETH 接收地址</div></div>
                    <div class="stake-value resource" style="font-size:11px">0x7a3f...9e2d</div>
                </div>
            </div>
        `;
        const slider = document.getElementById('salary-split-slider');
        if (slider) {
            slider.addEventListener('input', (e) => {
                const val = e.target.value;
                document.getElementById('fiat-pct').textContent = val + '%';
                document.getElementById('resource-pct').textContent = (100 - val) + '%';
            });
        }
    }
}

/* ==================== DAO 视图 ==================== */
function initDAOView() {
    renderDAOUI();
}
