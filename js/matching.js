class MatchingEngine {
    constructor() {
        this.weights = {};
        AppData.dimensions.forEach(d => { this.weights[d.key] = d.weight; });
        this.threshold = 70;
    }
    setWeight(key, value) { this.weights[key] = value; }
    setThreshold(value) { this.threshold = value; }

    calculateSimilarity(talentRadar, jobRadar) {
        let dotProduct = 0, talentMag = 0, jobMag = 0;
        AppData.dimensions.forEach(d => {
            const w = this.weights[d.key];
            const t = talentRadar[d.key] || 0;
            const j = jobRadar[d.key] || 0;
            dotProduct += t * j * w;
            talentMag += t * t * w;
            jobMag += j * j * w;
        });
        talentMag = Math.sqrt(talentMag);
        jobMag = Math.sqrt(jobMag);
        if (talentMag === 0 || jobMag === 0) return 0;
        return (dotProduct / (talentMag * jobMag)) * 100;
    }

    findMatches(talent, jobs = AppData.jobs) {
        const matches = [];
        jobs.forEach(job => {
            const sim = this.calculateSimilarity(talent.radar, job.radar);
            if (sim >= this.threshold) {
                matches.push({ job, similarity: Math.round(sim * 10) / 10 });
            }
        });
        return matches.sort((a, b) => b.similarity - a.similarity);
    }

    findTalentMatches(job, talents = AppData.talents) {
        const matches = [];
        talents.forEach(talent => {
            const sim = this.calculateSimilarity(talent.radar, job.radar);
            if (sim >= this.threshold) {
                matches.push({ talent, similarity: Math.round(sim * 10) / 10 });
            }
        });
        return matches.sort((a, b) => b.similarity - a.similarity);
    }
}

function renderMatchingUI() {
    const engine = new MatchingEngine();
    const jobFilter = document.getElementById('job-filter');
    const thresholdSlider = document.getElementById('threshold-slider');
    const thresholdDisplay = document.getElementById('threshold-display');
    const weightSliders = document.getElementById('weight-sliders');
    const runMatchBtn = document.getElementById('run-match');
    const matchList = document.getElementById('match-list');
    const matchCount = document.getElementById('match-count');

    AppData.jobs.forEach(job => {
        const opt = document.createElement('option');
        opt.value = job.id;
        opt.textContent = job.title;
        jobFilter.appendChild(opt);
    });

    weightSliders.innerHTML = '';
    AppData.dimensions.forEach(d => {
        const div = document.createElement('div');
        div.className = 'weight-item';
        div.innerHTML = `
            <div class="weight-header"><span class="weight-name">${d.label}</span><span class="weight-value" data-weight="${d.key}">${Math.round(d.weight * 100)}%</span></div>
            <input type="range" min="0" max="50" value="${Math.round(d.weight * 100)}" data-dim="${d.key}">
        `;
        weightSliders.appendChild(div);
    });

    weightSliders.querySelectorAll('input[type="range"]').forEach(slider => {
        slider.addEventListener('input', (e) => {
            const key = e.target.dataset.dim;
            const val = parseInt(e.target.value);
            weightSliders.querySelector(`[data-weight="${key}"]`).textContent = val + '%';
            engine.setWeight(key, val / 100);
        });
    });

    thresholdSlider.addEventListener('input', (e) => {
        const val = e.target.value;
        thresholdDisplay.textContent = val + '%';
        engine.setThreshold(parseInt(val));
    });

    runMatchBtn.addEventListener('click', () => {
        const selectedJobId = jobFilter.value;
        let matches = [];

        if (selectedJobId === 'all') {
            const allMatches = [];
            AppData.talents.forEach(t => {
                const m = engine.findMatches(t);
                m.forEach(match => allMatches.push({ ...match, talent: t }));
            });
            matches = allMatches.sort((a, b) => b.similarity - a.similarity).slice(0, 10);
        } else {
            const job = AppData.jobs.find(j => j.id === selectedJobId);
            matches = engine.findTalentMatches(job).map(m => ({ ...m, job }));
        }

        renderMatchResults(matches, selectedJobId === 'all');
    });

    function renderMatchResults(matches, showJob) {
        matchCount.textContent = matches.length + ' 个匹配';
        if (matches.length === 0) {
            matchList.innerHTML = '<div class="match-empty"><p>未找到符合条件的匹配，请降低阈值或调整权重</p></div>';
            return;
        }
        matchList.innerHTML = '';
        matches.forEach((m, idx) => {
            const card = document.createElement('div');
            card.className = 'match-card';
            card.style.animationDelay = (idx * 0.05) + 's';
            card.style.animation = 'fadeIn 0.4s ease forwards';

            const person = m.talent || m.job;
            const other = m.job || m.talent;
            const isTalentView = !!m.talent;
            const tags = isTalentView ? other.tags : [person.role];
            const name = isTalentView ? person.name : other.title;
            const role = isTalentView ? person.role : other.company;

            card.innerHTML = `
                <div class="match-score-ring">${m.similarity}%</div>
                <div class="match-info">
                    <div class="match-name">${name}</div>
                    <div class="match-role">${role}</div>
                    <div class="match-tags">${tags.slice(0, 3).map(t => `<span class="match-tag${m.similarity >= 85 ? ' highlight' : ''}">${t}</span>`).join('')}</div>
                    ${currentComputeCost > 0 ? `<div class="compute-cost">🧮 消耗 ${currentComputeCost} MESH 加速匹配</div>` : ''}
                </div>
                <div class="match-similarity"><div class="similarity-value">${m.similarity}%</div><div class="similarity-label">匹配度</div></div>
            `;
            card.addEventListener('click', () => {
                if (isTalentView && m.talent) {
                    document.querySelector('[data-view="talent"]').click();
                    setTimeout(() => {
                        const item = document.querySelector(`[data-talent="${m.talent.id}"]`);
                        if (item) item.click();
                    }, 300);
                }
            });
            matchList.appendChild(card);
        });
    }
}
