class MarketVisualizer {
    constructor() {
        this.canvas = document.getElementById('flow-canvas');
        this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
        this.particles = [];
        this.animationId = null;
        this.isRunning = true;
    }
    init() {
        if (!this.canvas) return;
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.createParticles();
        this.animate();
    }
    resize() {
        const parent = this.canvas.parentElement;
        this.canvas.width = parent.clientWidth;
        this.canvas.height = parent.clientHeight;
    }
    createParticles() {
        this.particles = [];
        for (let i = 0; i < 40; i++) {
            this.particles.push({
                x: Math.random() * this.canvas.width, y: Math.random() * this.canvas.height,
                vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5,
                radius: Math.random() * 2 + 1, opacity: Math.random() * 0.5 + 0.3,
                type: Math.random() > 0.5 ? 'talent' : 'job'
            });
        }
    }
    animate() {
        if (!this.ctx || !this.isRunning) return;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        const w = this.canvas.width, h = this.canvas.height, cx = w / 2, cy = h / 2;
        this.ctx.strokeStyle = 'rgba(0, 212, 170, 0.08)'; this.ctx.lineWidth = 1;
        for (let i = 0; i < this.particles.length; i++) {
            for (let j = i + 1; j < this.particles.length; j++) {
                const dx = this.particles[i].x - this.particles[j].x;
                const dy = this.particles[i].y - this.particles[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 100) {
                    this.ctx.beginPath();
                    this.ctx.moveTo(this.particles[i].x, this.particles[i].y);
                    this.ctx.lineTo(this.particles[j].x, this.particles[j].y);
                    this.ctx.stroke();
                }
            }
        }
        this.particles.forEach(p => {
            p.x += p.vx; p.y += p.vy;
            if (p.x < 0 || p.x > w) p.vx *= -1;
            if (p.y < 0 || p.y > h) p.vy *= -1;
            const dx = cx - p.x, dy = cy - p.y, dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 50) { p.vx += dx * 0.0001; p.vy += dy * 0.0001; }
            p.vx *= 0.99; p.vy *= 0.99;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            this.ctx.fillStyle = p.type === 'talent' ? `rgba(0, 212, 170, ${p.opacity})` : `rgba(255, 107, 107, ${p.opacity})`;
            this.ctx.fill();
        });
        this.animationId = requestAnimationFrame(() => this.animate());
    }
    stop() {
        this.isRunning = false;
        if (this.animationId) cancelAnimationFrame(this.animationId);
    }
}

function renderHeatmap() {
    const container = document.getElementById('sector-heatmap');
    if (!container) return;
    container.innerHTML = '';
    AppData.heatmapData.forEach(sector => {
        const cell = document.createElement('div');
        cell.className = 'heat-cell';
        cell.style.background = `rgba(${hexToRgb(sector.color)}, 0.15)`;
        cell.style.border = `1px solid ${sector.color}40`;
        cell.innerHTML = `
            <div class="heat-name" style="color: ${sector.color}">${sector.name}</div>
            <div class="heat-value" style="color: ${sector.color}">${sector.value}</div>
            <div class="heat-ratio" style="color: ${sector.color}">${sector.ratio > 0 ? '+' : ''}${(sector.ratio * 100).toFixed(0)}%</div>
        `;
        container.appendChild(cell);
    });
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` : '0, 0, 0';
}

function renderLogs() {
    const container = document.getElementById('system-log');
    if (!container) return;
    container.innerHTML = '';
    AppData.logs.forEach(log => {
        const item = document.createElement('div');
        item.className = 'log-item';
        item.innerHTML = `<span class="log-time">${log.time}</span><span class="log-event ${log.type}">${log.event}</span>`;
        container.appendChild(item);
    });
}

function simulateMarketPulse() {
    const mismatchEl = document.getElementById('mismatch-index');
    const mismatchBar = document.getElementById('mismatch-bar');
    const activityEl = document.getElementById('market-activity');
    const activityBar = document.getElementById('activity-bar');
    const dormantEl = document.getElementById('dormant-ratio');
    const dormantBar = document.getElementById('dormant-bar');
    const talentPool = document.getElementById('talent-pool');
    const jobPool = document.getElementById('job-pool');
    const tokenBurned = document.getElementById('token-burned');
    const burnBar = document.getElementById('burn-bar');

    if (!mismatchEl) return;
    let totalBurned = 4230;

    setInterval(() => {
        const mismatch = 65 + Math.random() * 20;
        const activity = 75 + Math.random() * 20;
        const dormant = Math.max(5, 30 - activity * 0.3);
        totalBurned += Math.floor(Math.random() * 50);

        mismatchEl.textContent = mismatch.toFixed(1);
        mismatchBar.style.width = mismatch + '%';
        mismatchBar.className = 'gauge-fill' + (mismatch > 75 ? ' high' : '');

        activityEl.textContent = activity.toFixed(0) + '%';
        activityBar.style.width = activity + '%';

        dormantEl.textContent = dormant.toFixed(0) + '%';
        dormantBar.style.width = dormant + '%';

        tokenBurned.textContent = totalBurned.toLocaleString();
        burnBar.style.width = (Math.min(totalBurned / 10000 * 100, 100)) + '%';

        const t = 2800 + Math.floor(Math.random() * 200);
        const j = 1150 + Math.floor(Math.random() * 150);
        talentPool.textContent = t.toLocaleString();
        jobPool.textContent = j.toLocaleString();

        if (Math.random() > 0.6) addRandomLog();
    }, 3000);
}

function addRandomLog() {
    const container = document.getElementById('system-log');
    if (!container) return;
    const events = [
        { text: '节点 #' + Math.floor(Math.random() * 200) + ' 加入网络', type: 'info' },
        { text: '自动撮合完成：新匹配 (相似度 ' + (80 + Math.floor(Math.random() * 15)) + '%)', type: 'match' },
        { text: '评估者完成认证，获得 +' + (500 + Math.floor(Math.random() * 1000)) + ' MESH', type: 'reward' },
        { text: '检测到错配信号：' + ['DeFi', 'NFT', '安全', '基础设施'][Math.floor(Math.random() * 4)] + ' 需求上升', type: 'alert' },
        { text: '验证通过：' + Math.floor(Math.random() * 5 + 1) + ' 份新凭证上链', type: 'info' },
        { text: '企业质押 ' + (10000 + Math.floor(Math.random() * 40000)) + ' MESH 发布新岗位', type: 'info' }
    ];
    const evt = events[Math.floor(Math.random() * events.length)];
    const now = new Date();
    const time = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0') + ':' + now.getSeconds().toString().padStart(2, '0');
    const item = document.createElement('div');
    item.className = 'log-item';
    item.innerHTML = `<span class="log-time">${time}</span><span class="log-event ${evt.type}">${evt.text}</span>`;
    container.insertBefore(item, container.firstChild);
    if (container.children.length > 20) container.removeChild(container.lastChild);
}
