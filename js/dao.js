function renderDAOUI() {
    const proposalList = document.getElementById('proposal-list');
    const paramList = document.getElementById('param-list');

    if (proposalList) {
        proposalList.innerHTML = '';
        AppData.proposals.forEach(p => {
            const total = p.votes.yes + p.votes.no;
            const yesPct = total > 0 ? (p.votes.yes / total * 100).toFixed(0) : 0;
            const noPct = total > 0 ? (p.votes.no / total * 100).toFixed(0) : 0;
            const item = document.createElement('div');
            item.className = 'proposal-item';
            const statusText = p.status === 'voting' ? '投票中' : p.status === 'passed' ? '已通过' : '已驳回';
            item.innerHTML = `
                <div class="proposal-header"><div class="proposal-title">${p.title}</div><span class="proposal-status ${p.status}">${statusText}</span></div>
                <div class="proposal-desc">${p.desc}</div>
                <div class="proposal-meta"><span>投票: ${total} 票 · 结束: ${p.endTime}</span><span>法定人数: ${p.quorum}</span></div>
                <div class="vote-bar"><div class="vote-yes" style="width: ${yesPct}%"></div><div class="vote-no" style="width: ${noPct}%"></div></div>
            `;
            proposalList.appendChild(item);
        });
    }

    if (paramList) {
        paramList.innerHTML = '';
        AppData.params.forEach(p => {
            const item = document.createElement('div');
            item.className = 'param-item';
            item.innerHTML = `
                <div class="param-info"><div class="param-name">${p.name}</div><div class="param-desc">${p.desc}</div></div>
                <div class="param-value">${p.value}</div>
            `;
            paramList.appendChild(item);
        });
    }

    const newProposalBtn = document.getElementById('new-proposal');
    if (newProposalBtn) {
        newProposalBtn.addEventListener('click', () => {
            alert('连接钱包后可提交治理提案（需质押 5000 MESH）');
        });
    }
}
