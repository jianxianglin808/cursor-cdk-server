// 管理后台前端逻辑
class AdminPanel {
    constructor() {
        this.isLoggedIn = false;
        this.apiBase = '/admin/api';
        this.currentPage = 1;
        this.pageSize = 20;
        
        this.init();
    }

    init() {
        this.bindEvents();
        this.checkLoginStatus();
    }

    bindEvents() {
        // 登录表单
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.login();
        });

        // 退出登录
        document.getElementById('logoutBtn').addEventListener('click', (e) => {
            e.preventDefault();
            this.logout();
        });

        // 菜单切换
        document.querySelectorAll('[data-section]').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const section = e.target.getAttribute('data-section');
                this.showSection(section);
                this.updateActiveMenu(e.target);
            });
        });

        // 生成CDK表单
        document.getElementById('generateForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.generateCDK();
        });

        // 导出CDK表单
        document.getElementById('exportForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.exportCDK();
        });

        // 刷新CDK列表
        document.getElementById('refreshCdkList').addEventListener('click', () => {
            this.loadCDKList();
        });

        // 广告内容表单
        document.getElementById('adForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveAdContent();
        });

        // 预览广告按钮
        document.getElementById('previewAdBtn').addEventListener('click', () => {
            this.previewAd();
        });

        // 清空广告按钮
        document.getElementById('clearAdBtn').addEventListener('click', () => {
            if (confirm('确定要清空所有内容吗？此操作不可恢复。')) {
                document.getElementById('adContent').value = '';
            }
        });

        // 编辑器模式切换
        document.getElementById('simpleEditorBtn').addEventListener('click', () => {
            this.switchEditorMode('simple');
        });
        
        document.getElementById('advancedEditorBtn').addEventListener('click', () => {
            this.switchEditorMode('advanced');
        });

        // 初始化段落数据
        this.paragraphs = [];
    }

    switchEditorMode(mode) {
        const simpleBtn = document.getElementById('simpleEditorBtn');
        const advancedBtn = document.getElementById('advancedEditorBtn');
        const simpleEditor = document.getElementById('simpleEditor');
        const advancedEditor = document.getElementById('advancedEditor');

        if (mode === 'simple') {
            simpleBtn.classList.add('active');
            simpleBtn.classList.remove('btn-outline-primary');
            simpleBtn.classList.add('btn-primary');
            
            advancedBtn.classList.remove('active');
            advancedBtn.classList.remove('btn-primary');
            advancedBtn.classList.add('btn-outline-secondary');
            
            simpleEditor.style.display = 'block';
            advancedEditor.style.display = 'none';
        } else {
            advancedBtn.classList.add('active');
            advancedBtn.classList.remove('btn-outline-secondary');
            advancedBtn.classList.add('btn-primary');
            
            simpleBtn.classList.remove('active');
            simpleBtn.classList.remove('btn-primary');
            simpleBtn.classList.add('btn-outline-primary');
            
            simpleEditor.style.display = 'none';
            advancedEditor.style.display = 'block';
        }
    }

    checkLoginStatus() {
        const token = localStorage.getItem('admin_token');
        if (token) {
            this.isLoggedIn = true;
            this.showAdminPanel();
            this.loadDashboard();
        } else {
            this.showLoginPanel();
        }
    }

    async login() {
        const password = document.getElementById('password').value;
        const errorDiv = document.getElementById('loginError');

        try {
            const response = await fetch(`${this.apiBase}/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ password })
            });

            const result = await response.json();

            if (result.success) {
                localStorage.setItem('admin_token', result.token);
                this.isLoggedIn = true;
                this.showAdminPanel();
                this.loadDashboard();
                this.showAlert('登录成功！', 'success');
            } else {
                errorDiv.textContent = result.message || '登录失败';
                errorDiv.style.display = 'block';
            }
        } catch (error) {
            console.error('Login error:', error);
            errorDiv.textContent = '网络错误，请重试';
            errorDiv.style.display = 'block';
        }
    }

    logout() {
        localStorage.removeItem('admin_token');
        this.isLoggedIn = false;
        this.showLoginPanel();
    }

    showLoginPanel() {
        document.getElementById('loginPage').style.display = 'flex';
        document.getElementById('adminPage').style.display = 'none';
    }

    showAdminPanel() {
        document.getElementById('loginPage').style.display = 'none';
        document.getElementById('adminPage').style.display = 'block';
    }

    showSection(sectionName) {
        // 隐藏所有内容区域
        document.querySelectorAll('.content-section').forEach(section => {
            section.style.display = 'none';
        });

        // 显示指定区域
        const targetSection = document.getElementById(`${sectionName}Section`);
        if (targetSection) {
            targetSection.style.display = 'block';
        }

        // 根据区域加载相应数据
        switch (sectionName) {
            case 'manage':
                this.loadCDKList();
                break;
            case 'stats':
                this.loadStats();
                break;
            case 'accountPool':
                accountPoolManager.loadAccounts();
                break;
            case 'ad':
                this.loadAdContent();
                break;
        }
    }

    updateActiveMenu(activeItem) {
        document.querySelectorAll('.list-group-item').forEach(item => {
            item.classList.remove('active');
        });
        activeItem.classList.add('active');
    }

    async generateCDK() {
        const cdkType = document.getElementById('cdkType').value;
        const quantity = parseInt(document.getElementById('quantity').value);
        const batchName = document.getElementById('batchName').value;

        if (!cdkType || !quantity) {
            this.showAlert('请填写完整信息', 'warning');
            return;
        }

        const submitBtn = document.querySelector('#generateForm button[type="submit"]');
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 生成中...';
        submitBtn.disabled = true;

        try {
            const response = await fetch(`${this.apiBase}/generate-cdk`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                },
                body: JSON.stringify({
                    cdkType,
                    quantity,
                    batchName: batchName || null
                })
            });

            const result = await response.json();

            if (result.success) {
                this.showGenerateResult(result.data);
                this.showAlert(`成功生成 ${quantity} 个 ${cdkType} 类型的CDK`, 'success');
                document.getElementById('generateForm').reset();
            } else {
                this.showAlert(result.message || '生成失败', 'danger');
            }
        } catch (error) {
            console.error('Generate CDK error:', error);
            this.showAlert('网络错误，请重试', 'danger');
        } finally {
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
        }
    }

    showGenerateResult(data) {
        const resultDiv = document.getElementById('generateResult');
        const cdkList = data.cdks.slice(0, 10); // 只显示前10个
        const moreCount = data.cdks.length - 10;

        let html = `
            <div class="alert alert-success">
                <h6><i class="fas fa-check-circle"></i> 生成成功！</h6>
                <p>共生成了 <strong>${data.cdks.length}</strong> 个CDK</p>
                <div class="mt-2">
                    ${cdkList.map(cdk => `<code class="d-block">${cdk}</code>`).join('')}
                    ${moreCount > 0 ? `<small class="text-muted">... 还有 ${moreCount} 个CDK</small>` : ''}
                </div>
                <button class="btn btn-outline-success btn-sm mt-2" onclick="adminPanel.downloadBatch('${data.batchId}')">
                    <i class="fas fa-download"></i> 下载完整列表
                </button>
            </div>
        `;

        resultDiv.innerHTML = html;
        resultDiv.style.display = 'block';
    }

    async loadCDKList(page = 1) {
        this.currentPage = page;
        const tbody = document.getElementById('cdkTableBody');
        tbody.innerHTML = '<tr><td colspan="6" class="text-center"><i class="fas fa-spinner fa-spin"></i> 加载中...</td></tr>';

        try {
            const response = await fetch(`${this.apiBase}/cdk-list?page=${page}&limit=${this.pageSize}`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                }
            });

            const result = await response.json();

            if (result.success) {
                this.renderCDKTable(result.data.cdks);
                this.renderPagination(result.data.pagination);
            } else {
                tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">加载失败</td></tr>';
            }
        } catch (error) {
            console.error('Load CDK list error:', error);
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">网络错误</td></tr>';
        }
    }

    renderCDKTable(cdks) {
        const tbody = document.getElementById('cdkTableBody');
        
        if (cdks.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">暂无数据</td></tr>';
            return;
        }

        tbody.innerHTML = cdks.map(cdk => `
            <tr>
                <td><code>${cdk.cdk_code}</code></td>
                <td><span class="badge bg-primary">${cdk.cdk_type}</span></td>
                <td>
                    <span class="status-badge ${cdk.is_used ? 'status-used' : 'status-unused'}">
                        ${cdk.is_used ? '已使用' : '未使用'}
                    </span>
                </td>
                <td>${new Date(cdk.created_at).toLocaleString('zh-CN')}</td>
                <td>${cdk.batch_name || '-'}</td>
                <td class="action-buttons">
                    <button class="btn btn-outline-primary btn-sm" onclick="adminPanel.viewCDKDetails('${cdk.cdk_code}')" title="查看详情">
                        <i class="fas fa-eye"></i>
                    </button>
                    ${!cdk.is_used ? `
                        <button class="btn btn-outline-danger btn-sm" onclick="adminPanel.deleteCDK('${cdk.cdk_code}')" title="删除">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </td>
            </tr>
        `).join('');
    }

    renderPagination(pagination) {
        const paginationDiv = document.getElementById('pagination');
        const { page, totalPages, total } = pagination;

        if (totalPages <= 1) {
            paginationDiv.innerHTML = '';
            return;
        }

        let html = '<nav><ul class="pagination justify-content-center">';

        // 上一页
        html += `
            <li class="page-item ${page <= 1 ? 'disabled' : ''}">
                <a class="page-link" href="#" onclick="adminPanel.loadCDKList(${page - 1})">上一页</a>
            </li>
        `;

        // 页码
        const startPage = Math.max(1, page - 2);
        const endPage = Math.min(totalPages, page + 2);

        for (let i = startPage; i <= endPage; i++) {
            html += `
                <li class="page-item ${i === page ? 'active' : ''}">
                    <a class="page-link" href="#" onclick="adminPanel.loadCDKList(${i})">${i}</a>
                </li>
            `;
        }

        // 下一页
        html += `
            <li class="page-item ${page >= totalPages ? 'disabled' : ''}">
                <a class="page-link" href="#" onclick="adminPanel.loadCDKList(${page + 1})">下一页</a>
            </li>
        `;

        html += '</ul></nav>';
        html += `<div class="text-center mt-2"><small class="text-muted">共 ${total} 条记录，第 ${page}/${totalPages} 页</small></div>`;

        paginationDiv.innerHTML = html;
    }

    async exportCDK() {
        const exportType = document.getElementById('exportType').value;
        const exportStatus = document.getElementById('exportStatus').value;
        const exportBatch = document.getElementById('exportBatch').value;

        const submitBtn = document.querySelector('#exportForm button[type="submit"]');
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 导出中...';
        submitBtn.disabled = true;

        try {
            const params = new URLSearchParams();
            if (exportType) params.append('type', exportType);
            if (exportStatus) params.append('status', exportStatus);
            if (exportBatch) params.append('batch', exportBatch);

            const response = await fetch(`${this.apiBase}/export-cdk?${params.toString()}`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                }
            });

            if (response.ok) {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = `CDK_导出_${new Date().toISOString().slice(0, 10)}.txt`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
                
                this.showAlert('导出成功！', 'success');
            } else {
                const result = await response.json();
                this.showAlert(result.message || '导出失败', 'danger');
            }
        } catch (error) {
            console.error('Export CDK error:', error);
            this.showAlert('网络错误，请重试', 'danger');
        } finally {
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
        }
    }

    async loadStats() {
        try {
            const response = await fetch(`${this.apiBase}/stats`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                }
            });

            const result = await response.json();

            if (result.success) {
                this.renderStats(result.data);
            }
        } catch (error) {
            console.error('Load stats error:', error);
        }
    }

    renderStats(stats) {
        document.getElementById('totalCdks').textContent = stats.total || '0';
        document.getElementById('unusedCdks').textContent = stats.unused || '0';
        document.getElementById('usedCdks').textContent = stats.used || '0';
        document.getElementById('todayGenerated').textContent = stats.todayGenerated || '0';

        // 渲染图表
        if (stats.typeDistribution) {
            this.renderTypeChart(stats.typeDistribution);
        }
    }

    renderTypeChart(data) {
        const ctx = document.getElementById('cdkTypeChart').getContext('2d');
        
        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(data),
                datasets: [{
                    data: Object.values(data),
                    backgroundColor: [
                        '#667eea', '#764ba2', '#56ab2f', '#a8e6cf',
                        '#f093fb', '#f5576c', '#36d1dc', '#5b86e5'
                    ]
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom'
                    }
                }
            }
        });
    }

    async loadDashboard() {
        this.showSection('generate');
        this.loadStats();
    }

    async viewCDKDetails(cdkCode) {
        // 实现CDK详情查看
        this.showAlert('CDK详情功能开发中...', 'info');
    }

    async deleteCDK(cdkCode) {
        if (!confirm(`确定要删除CDK：${cdkCode} 吗？`)) {
            return;
        }

        try {
            const response = await fetch(`${this.apiBase}/delete-cdk`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                },
                body: JSON.stringify({ cdkCode })
            });

            const result = await response.json();

            if (result.success) {
                this.showAlert('删除成功', 'success');
                this.loadCDKList(this.currentPage);
            } else {
                this.showAlert(result.message || '删除失败', 'danger');
            }
        } catch (error) {
            console.error('Delete CDK error:', error);
            this.showAlert('网络错误，请重试', 'danger');
        }
    }

    async downloadBatch(batchId) {
        try {
            const response = await fetch(`${this.apiBase}/download-batch/${batchId}`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                }
            });

            if (response.ok) {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = `CDK_批次_${batchId}.txt`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
            }
        } catch (error) {
            console.error('Download batch error:', error);
            this.showAlert('下载失败', 'danger');
        }
    }

    async loadAdContent() {
        try {
            const response = await fetch(`${this.apiBase}/get-ad-content`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                }
            });

            const result = await response.json();

            if (result.success) {
                document.getElementById('adContent').value = result.data.content;
                
                // 提取链接到快捷工具
                this.extractLinks(result.data.content);
                
                // 解析内容到简单编辑器
                this.parseContentToParagraphs(result.data.content);
            } else {
                this.showAlert('获取广告内容失败', 'danger');
            }
        } catch (error) {
            console.error('Load ad content error:', error);
            this.showAlert('网络错误，请重试', 'danger');
        }
    }

    parseContentToParagraphs(html) {
        // 将HTML解析为段落数组
        this.paragraphs = [];
        
        // 简单解析<p>标签
        const pRegex = /<p>(.*?)<\/p>/g;
        let match;
        
        while ((match = pRegex.exec(html)) !== null) {
            const content = match[1];
            
            // 检查是否包含链接
            const linkMatch = content.match(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/);
            
            if (linkMatch) {
                this.paragraphs.push({
                    text: content.replace(/<a[^>]*>.*?<\/a>/, '').trim(),
                    hasLink: true,
                    linkUrl: linkMatch[1],
                    linkText: linkMatch[2],
                    emoji: this.extractEmoji(content)
                });
            } else {
                this.paragraphs.push({
                    text: content,
                    hasLink: false,
                    emoji: this.extractEmoji(content)
                });
            }
        }
        
        this.renderParagraphs();
    }

    extractEmoji(text) {
        const emojiMatch = text.match(/([\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|💡|⚠️|✅|❌|⭐|👏|🔔)/u);
        return emojiMatch ? emojiMatch[0] : '';
    }

    renderParagraphs() {
        const container = document.getElementById('paragraphsList');
        
        if (this.paragraphs.length === 0) {
            container.innerHTML = `
                <div class="alert alert-secondary text-center">
                    <i class="fas fa-info-circle"></i> 暂无内容，点击下方"添加新段落"开始编辑
                </div>
            `;
            return;
        }
        
        container.innerHTML = this.paragraphs.map((p, index) => `
            <div class="card mb-3" data-index="${index}">
                <div class="card-body">
                    <div class="row align-items-center">
                        <div class="col-auto">
                            <input type="text" class="form-control form-control-sm" style="width: 60px;" 
                                   value="${p.emoji || ''}" placeholder="😀"
                                   onchange="adminPanel.updateParagraph(${index}, 'emoji', this.value)">
                            <small class="text-muted">表情</small>
                        </div>
                        <div class="col">
                            <textarea class="form-control" rows="2" placeholder="输入段落内容..."
                                      onchange="adminPanel.updateParagraph(${index}, 'text', this.value)">${p.text || ''}</textarea>
                        </div>
                        <div class="col-auto">
                            <button class="btn btn-sm btn-outline-danger" onclick="adminPanel.deleteParagraph(${index})">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                    ${p.hasLink ? `
                    <div class="row mt-2">
                        <div class="col-md-5">
                            <input type="text" class="form-control form-control-sm" placeholder="链接文字"
                                   value="${p.linkText || ''}"
                                   onchange="adminPanel.updateParagraph(${index}, 'linkText', this.value)">
                        </div>
                        <div class="col-md-6">
                            <input type="text" class="form-control form-control-sm" placeholder="链接地址 https://..."
                                   value="${p.linkUrl || ''}"
                                   onchange="adminPanel.updateParagraph(${index}, 'linkUrl', this.value)">
                        </div>
                        <div class="col-md-1">
                            <button class="btn btn-sm btn-outline-warning" onclick="adminPanel.removeLink(${index})">
                                <i class="fas fa-unlink"></i>
                            </button>
                        </div>
                    </div>
                    ` : `
                    <div class="mt-2">
                        <button class="btn btn-sm btn-outline-primary" onclick="adminPanel.addLink(${index})">
                            <i class="fas fa-link"></i> 添加链接
                        </button>
                    </div>
                    `}
                </div>
            </div>
        `).join('');
    }

    addParagraph() {
        this.paragraphs.push({
            text: '',
            hasLink: false,
            emoji: ''
        });
        this.renderParagraphs();
    }

    updateParagraph(index, field, value) {
        if (this.paragraphs[index]) {
            this.paragraphs[index][field] = value;
        }
    }

    deleteParagraph(index) {
        if (confirm('确定删除这个段落吗？')) {
            this.paragraphs.splice(index, 1);
            this.renderParagraphs();
        }
    }

    addLink(index) {
        if (this.paragraphs[index]) {
            this.paragraphs[index].hasLink = true;
            this.paragraphs[index].linkText = '点击这里';
            this.paragraphs[index].linkUrl = '';
            this.renderParagraphs();
        }
    }

    removeLink(index) {
        if (this.paragraphs[index]) {
            this.paragraphs[index].hasLink = false;
            this.paragraphs[index].linkText = '';
            this.paragraphs[index].linkUrl = '';
            this.renderParagraphs();
        }
    }

    generateHTML() {
        // 从段落数组生成HTML
        const buyUrl = document.getElementById('globalBuyUrl').value;
        const downloadUrl = document.getElementById('globalDownloadUrl').value;
        
        return this.paragraphs.map(p => {
            let text = p.emoji ? `${p.emoji} ${p.text}` : p.text;
            
            if (p.hasLink && p.linkUrl && p.linkText) {
                text += ` <a href="${p.linkUrl}" target="_blank">${p.linkText}</a>`;
            }
            
            return `<p>${text}</p>`;
        }).join('\n');
    }

    async generateAndSave() {
        const html = this.generateHTML();
        
        if (!html.trim()) {
            this.showAlert('内容不能为空', 'warning');
            return;
        }

        try {
            const response = await fetch(`${this.apiBase}/update-ad-content`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                },
                body: JSON.stringify({ content: html })
            });

            const result = await response.json();

            if (result.success) {
                this.showAlert('广告内容保存成功！', 'success');
                document.getElementById('adContent').value = html;
            } else {
                this.showAlert(result.message || '保存失败', 'danger');
            }
        } catch (error) {
            console.error('Save error:', error);
            this.showAlert('网络错误，请重试', 'danger');
        }
    }

    previewSimple() {
        const html = this.generateHTML();
        const previewDiv = document.getElementById('adPreview');
        const previewContent = document.getElementById('adPreviewContent');

        if (!html.trim()) {
            this.showAlert('请先添加内容', 'warning');
            return;
        }

        previewContent.innerHTML = html;
        previewDiv.style.display = 'block';
        previewDiv.scrollIntoView({ behavior: 'smooth' });
    }

    loadTemplate() {
        this.paragraphs = [
            { emoji: '💡', text: '重要提示:', hasLink: false },
            { emoji: '', text: '现插件已支持Claude4.5，Max上下文为1M 为优化使用体验，后端已完成调整', hasLink: false },
            { emoji: '👏', text: '6.0.2「公测版已上线，加载更快更稳定」', hasLink: false },
            { emoji: '⚠️', text: '如遇到登录限流，表明当前节点人数较多，已自动为您分配备用账号池。', hasLink: false },
            { emoji: '⏰', text: 'CDK卡密到期提醒说明：到期前24小时+1小时开始推送', hasLink: false },
            { emoji: '⭐', text: '近期反馈问题已修复，感谢大家反馈！如有问题请及时联系。', hasLink: false }
        ];
        this.renderParagraphs();
        this.showAlert('默认模板已加载！', 'success');
    }

    extractLinks(content) {
        // 从内容中提取常见链接
        const buyMatch = content.match(/href=["'](https?:\/\/[^"']*pay[^"']*)["']/i);
        const downloadMatch = content.match(/href=["'](https?:\/\/[^"']*(?:lanzou|download)[^"']*)["']/i);
        
        if (buyMatch) {
            document.getElementById('buyUrl').value = buyMatch[1];
        }
        if (downloadMatch) {
            document.getElementById('downloadUrl').value = downloadMatch[1];
        }
    }

    insertLink(type) {
        const textarea = document.getElementById('adContent');
        let url = '';
        let text = '';

        switch (type) {
            case 'buy':
                url = document.getElementById('buyUrl').value;
                text = document.getElementById('buyText').value || '立即购买';
                break;
            case 'download':
                url = document.getElementById('downloadUrl').value;
                text = document.getElementById('downloadText').value || '下载插件';
                break;
            case 'custom':
                url = document.getElementById('customUrl').value;
                text = document.getElementById('customText').value;
                break;
        }

        if (!url) {
            this.showAlert(`请先输入${type === 'buy' ? '购买' : type === 'download' ? '下载' : '自定义'}链接`, 'warning');
            return;
        }

        if (!text) {
            this.showAlert('请输入链接文字', 'warning');
            return;
        }

        // 验证URL格式
        try {
            new URL(url);
        } catch (e) {
            this.showAlert('链接格式不正确，请输入完整的URL（包含http://或https://）', 'danger');
            return;
        }

        // 生成链接HTML
        const linkHtml = `<a href="${url}" target="_blank">${text}</a>`;

        // 插入到光标位置
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text_before = textarea.value.substring(0, start);
        const text_after = textarea.value.substring(end);

        textarea.value = text_before + linkHtml + text_after;
        
        // 设置光标位置到插入内容之后
        const newPosition = start + linkHtml.length;
        textarea.setSelectionRange(newPosition, newPosition);
        textarea.focus();

        this.showAlert(`${text} 链接已插入！`, 'success');
    }

    async saveAdContent() {
        const content = document.getElementById('adContent').value;

        if (!content.trim()) {
            this.showAlert('广告内容不能为空', 'warning');
            return;
        }

        const submitBtn = document.querySelector('#adForm button[type="submit"]');
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 保存中...';
        submitBtn.disabled = true;

        try {
            const response = await fetch(`${this.apiBase}/update-ad-content`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                },
                body: JSON.stringify({ content })
            });

            const result = await response.json();

            if (result.success) {
                this.showAlert('广告内容保存成功！', 'success');
            } else {
                this.showAlert(result.message || '保存失败', 'danger');
            }
        } catch (error) {
            console.error('Save ad content error:', error);
            this.showAlert('网络错误，请重试', 'danger');
        } finally {
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
        }
    }

    previewAd() {
        const content = document.getElementById('adContent').value;
        const previewDiv = document.getElementById('adPreview');
        const previewContent = document.getElementById('adPreviewContent');

        if (!content.trim()) {
            this.showAlert('请先输入广告内容', 'warning');
            return;
        }

        previewContent.innerHTML = content;
        previewDiv.style.display = 'block';

        // 滚动到预览区域
        previewDiv.scrollIntoView({ behavior: 'smooth' });
    }

    showAlert(message, type = 'info') {
        // 创建临时提示
        const alertDiv = document.createElement('div');
        alertDiv.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
        alertDiv.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
        alertDiv.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;

        document.body.appendChild(alertDiv);

        // 3秒后自动消失
        setTimeout(() => {
            if (alertDiv.parentNode) {
                alertDiv.parentNode.removeChild(alertDiv);
            }
        }, 3000);
    }
}

// 工具函数
function formatDate(dateString) {
    return new Date(dateString).toLocaleString('zh-CN');
}

function formatCDKType(type) {
    const typeNames = {
        'DAYPRO': '1天Pro版',
        'WEEKPRO': '7天Pro版',
        'MONTHPRO': '30天Pro版',
        'QUARTERPRO': '90天Pro版',
        'DAY': '1天普通版',
        'WEEK': '7天普通版',
        'MONTH': '30天普通版',
        'QUARTER': '90天普通版'
    };
    return typeNames[type] || type;
}

// 账号池管理类
class AccountPoolManager {
    constructor() {
        this.accounts = [];
        this.originalAccounts = []; // 原始账号列表（用于筛选）
        this.selectedAccounts = new Set(); // 选中的账号邮箱集合
        this.currentFilter = 'all'; // 当前筛选条件
        this.currentSort = 'default'; // 当前排序方式
    }

    // 加载账号池
    async loadAccounts(silent = false) {
        try {
            const response = await fetch('/admin/api/account-pool', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                }
            });

            const result = await response.json();

            if (result.success) {
                this.accounts = result.data;
                this.originalAccounts = [...result.data]; // 保存原始数据副本
                this.applyFilterAndSort(); // 应用当前筛选和排序
                this.renderAccounts();
                this.updateStats();
                if (!silent) {
                    adminPanel.showAlert('success', `账号池加载成功，共 ${result.count} 个账号`);
                }
            } else {
                if (!silent) {
                adminPanel.showAlert('danger', '加载账号池失败：' + result.message);
                }
            }
        } catch (error) {
            console.error('加载账号池失败:', error);
            if (!silent) {
            adminPanel.showAlert('danger', '加载账号池失败：' + error.message);
            }
        }
    }

    // 渲染紧凑的订阅信息徽章（显示在头部）
    renderCompactSubscriptionBadges(account) {
        const hasMembershipType = account.membershipType || account.individualMembershipType;
        const hasUsage = account.gpt4_usage !== undefined || account.claude_usage !== undefined;
        
        if (!hasMembershipType && !hasUsage) {
            return ''; // 没有订阅信息，不显示
        }
        
        // 会员类型徽章颜色
        const membershipColors = {
            'pro': 'success',
            'professional': 'success',
            'free_trial': 'info',
            'trial': 'info',
            'free': 'secondary',
            'basic': 'secondary',
            'hobby': 'warning',
            'unknown': 'dark'
        };
        
        const membershipType = account.membershipType || account.individualMembershipType || 'unknown';
        const badgeColor = membershipColors[membershipType.toLowerCase()] || 'secondary';
        
        // 格式化会员类型显示名称
        const membershipNames = {
            'pro': 'Pro',
            'professional': 'Pro',
            'free_trial': '试用',
            'trial': '试用',
            'free': '免费',
            'basic': '基础',
            'hobby': 'Hobby',
            'unknown': '未知'
        };
        
        const membershipName = membershipNames[membershipType.toLowerCase()] || membershipType;
        
        // 试用天数
        const trialDays = account.trialDaysRemaining || account.daysRemainingOnTrial || 0;
        
        // 使用量
        const gpt4Usage = account.gpt4_usage || 0;
        const claudeUsage = account.claude_usage || 0;
        const totalUsage = account.total_usage || (gpt4Usage + claudeUsage);
        
        let badges = '';
        
        // 会员类型徽章
        if (hasMembershipType) {
            badges += `<span class="badge bg-${badgeColor} me-1">${membershipName}`;
            if (trialDays > 0) {
                badges += ` ${trialDays}天`;
            }
            badges += `</span>`;
        }
        
        // 使用量徽章
        if (hasUsage) {
            badges += `<span class="badge bg-light text-dark me-1" style="font-size: 0.75rem;">
                <i class="fas fa-chart-bar"></i> GPT-4:${gpt4Usage} Claude:${claudeUsage} 总:${totalUsage}
            </span>`;
        }
        
        return badges;
    }

    // 渲染账号列表
    renderAccounts() {
        const accountsList = document.getElementById('accountsList');
        
        if (this.accounts.length === 0) {
            accountsList.innerHTML = `
                <div class="text-center text-muted">
                    <i class="fas fa-inbox"></i>
                    <p class="mt-2">暂无账号</p>
                </div>
            `;
            return;
        }

        let html = '';
        this.accounts.forEach((account, index) => {
            const hasPassword = account.password && account.password.trim() !== '';
            const isRegistered = account.register_time && account.register_time !== '';
            const isSelected = this.selectedAccounts && this.selectedAccounts.has(account.email);
            const isRefreshFailed = account.refresh_status === 'failed'; // 检查刷新状态
            
            // 根据刷新状态决定边框颜色
            let borderColor = 'secondary';
            if (isRefreshFailed) {
                borderColor = 'danger'; // 刷新失败显示红色
            } else if (isRegistered) {
                borderColor = 'success'; // 已注册显示绿色
            }
            
            html += `
                <div class="card mb-3 border-${borderColor}" ${isRefreshFailed ? 'style="border-width: 3px;"' : ''}>
                    <div class="card-header d-flex justify-content-between align-items-center ${isRefreshFailed ? 'bg-danger text-white' : ''}">
                        <span>
                            <input type="checkbox" class="form-check-input me-2 account-checkbox" 
                                   data-email="${account.email}" 
                                   ${isSelected ? 'checked' : ''}
                                   onchange="accountPoolManager.toggleAccountSelection('${account.email.replace(/'/g, "\\'")}')">
                            <strong>#${index + 1}</strong> 
                            ${isRefreshFailed ? '<span class="badge bg-danger"><i class="fas fa-exclamation-triangle"></i> 刷新失败</span>' : ''}
                            ${isRegistered && !isRefreshFailed ? '<span class="badge bg-success">已注册</span>' : ''}
                            ${!isRegistered && !isRefreshFailed ? '<span class="badge bg-secondary">未注册</span>' : ''}
                            ${this.renderCompactSubscriptionBadges(account)}
                        </span>
                        <button class="btn btn-sm btn-danger" onclick="accountPoolManager.deleteAccount(${index})">
                            <i class="fas fa-trash"></i> 删除
                        </button>
                    </div>
                    <div class="card-body">
                        ${isRefreshFailed ? `
                            <div class="alert alert-danger py-2 mb-3">
                                <strong><i class="fas fa-exclamation-triangle"></i> 刷新失败原因：</strong>
                                <span class="ms-2">${account.refresh_error || '未知错误'}</span>
                                <button class="btn btn-sm btn-outline-danger ms-2" onclick="accountPoolManager.retryRefresh('${account.email.replace(/'/g, "\\'")}')">
                                    <i class="fas fa-redo"></i> 重试
                                </button>
                                <button class="btn btn-sm btn-outline-secondary ms-1" onclick="accountPoolManager.clearRefreshError(${index})">
                                    <i class="fas fa-times"></i> 清除标记
                                </button>
                            </div>
                        ` : ''}
                        <div class="row g-2">
                            <div class="col-md-6">
                                <label class="form-label small">邮箱</label>
                                <input type="text" class="form-control form-control-sm" 
                                       value="${account.email || ''}" 
                                       onchange="accountPoolManager.updateAccount(${index}, 'email', this.value)">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label small">密码</label>
                                <input type="text" class="form-control form-control-sm" 
                                       value="${account.password || ''}" 
                                       onchange="accountPoolManager.updateAccount(${index}, 'password', this.value)"
                                       placeholder="可选">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label small">注册时间</label>
                                <input type="text" class="form-control form-control-sm" 
                                       value="${account.register_time || ''}" 
                                       onchange="accountPoolManager.updateAccount(${index}, 'register_time', this.value)"
                                       placeholder="例如: 2025-10-21 06:10:34">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label small">注册时间戳</label>
                                <input type="number" class="form-control form-control-sm" 
                                       value="${account.registerTimeStamp || 0}" 
                                       onchange="accountPoolManager.updateAccount(${index}, 'registerTimeStamp', parseInt(this.value))">
                            </div>
                        </div>
                        
                        <!-- 认证信息 -->
                        <div class="mt-3">
                            <button class="btn btn-sm btn-outline-secondary" type="button" 
                                    data-bs-toggle="collapse" data-bs-target="#authInfo${index}">
                                <i class="fas fa-key"></i> 认证信息
                            </button>
                        </div>
                        
                        <div class="collapse mt-2" id="authInfo${index}">
                            <div class="card card-body bg-light">
                                <div class="row g-2">
                                    <div class="col-12">
                                        <label class="form-label small">Access Token</label>
                                        <textarea class="form-control form-control-sm font-monospace" rows="2"
                                                  onchange="accountPoolManager.updateAuthInfo(${index}, 'cursorAuth/accessToken', this.value)"
                                        >${(account.auth_info && account.auth_info['cursorAuth/accessToken']) || ''}</textarea>
                                    </div>
                                    <div class="col-12">
                                        <label class="form-label small">Refresh Token</label>
                                        <textarea class="form-control form-control-sm font-monospace" rows="2"
                                                  onchange="accountPoolManager.updateAuthInfo(${index}, 'cursorAuth/refreshToken', this.value)"
                                        >${(account.auth_info && account.auth_info['cursorAuth/refreshToken']) || ''}</textarea>
                                    </div>
                                    <div class="col-12">
                                        <label class="form-label small">Workos Session Token</label>
                                        <textarea class="form-control form-control-sm font-monospace" rows="2"
                                                  onchange="accountPoolManager.updateAuthInfo(${index}, 'WorkosCursorSessionToken', this.value)"
                                        >${(account.auth_info && account.auth_info['WorkosCursorSessionToken']) || ''}</textarea>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        });

        accountsList.innerHTML = html;
    }

    // 更新统计信息
    updateStats() {
        const total = this.accounts.length;
        const registered = this.accounts.filter(a => a.register_time && a.register_time.trim() !== '').length;
        const unregistered = total - registered;

        document.getElementById('totalAccounts').textContent = total;
        document.getElementById('registeredAccounts').textContent = registered;
        document.getElementById('unregisteredAccounts').textContent = unregistered;
    }

    // 更新账号信息
    updateAccount(index, field, value) {
        if (this.accounts[index]) {
            this.accounts[index][field] = value;
        }
    }

    // 更新认证信息
    updateAuthInfo(index, field, value) {
        if (this.accounts[index]) {
            if (!this.accounts[index].auth_info) {
                this.accounts[index].auth_info = {};
            }
            this.accounts[index].auth_info[field] = value;
        }
    }

    // 添加新账号
    addAccount() {
        const newAccount = {
            email: "",
            password: "",
            auth_info: {
                "cursorAuth/cachedSignUpType": "Auth_0",
                "cursorAuth/cachedEmail": "",
                "cursorAuth/accessToken": "",
                "cursorAuth/refreshToken": "",
                "WorkosCursorSessionToken": ""
            },
            register_time: "",
            registerTimeStamp: 0
        };

        this.accounts.push(newAccount);
        this.renderAccounts();
        this.updateStats();
        
        // 滚动到底部
        const accountsList = document.getElementById('accountsList');
        accountsList.scrollTop = accountsList.scrollHeight;
    }

    // 删除账号
    async deleteAccount(index) {
        const accountEmail = this.accounts[index]?.email || '此账号';
        
        if (!confirm(`确定要删除账号 ${accountEmail} 吗？\n\n删除后将立即保存到服务器！`)) {
            return;
        }

        // 从数组中删除
            this.accounts.splice(index, 1);
            this.renderAccounts();
            this.updateStats();

        // 立即保存到服务器
        adminPanel.showAlert('info', '正在保存删除...');
        await this.saveAccounts();
    }

    // 保存账号池
    async saveAccounts() {
        try {
            // 验证邮箱格式
            const invalidEmails = this.accounts.filter((a, i) => {
                const email = a.email ? a.email.trim() : '';
                return email !== '' && !email.includes('@');
            });

            if (invalidEmails.length > 0) {
                adminPanel.showAlert('danger', '存在无效的邮箱格式，请检查');
                return;
            }

            const response = await fetch('/admin/api/account-pool', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                },
                body: JSON.stringify({ accounts: this.accounts })
            });

            const result = await response.json();

            if (result.success) {
                // 保存成功后，静默重新加载数据以确保同步
                await this.loadAccounts(true);
                adminPanel.showAlert('success', `账号池保存成功！共保存 ${result.count} 个账号`);
            } else {
                adminPanel.showAlert('danger', '保存账号池失败：' + result.message);
            }
        } catch (error) {
            console.error('保存账号池失败:', error);
            adminPanel.showAlert('danger', '保存账号池失败：' + error.message);
        }
    }

    // 导入JSON文件
    importJson(event) {
        const file = event.target.files[0];
        if (!file) return;

        // 检查文件类型
        if (!file.name.endsWith('.json')) {
            adminPanel.showAlert('danger', '请选择JSON文件');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target.result;
                const importedData = JSON.parse(content);

                // 验证数据格式
                if (!Array.isArray(importedData)) {
                    adminPanel.showAlert('danger', 'JSON格式错误：必须是账号数组');
                    return;
                }

                // 解析并验证账号数据
                let validCount = 0;
                let skippedCount = 0;

                importedData.forEach(item => {
                    // 基本验证：必须有email字段
                    if (!item.email || item.email.trim() === '') {
                        skippedCount++;
                        return;
                    }

                    // 规范化账号数据结构
                    const account = {
                        email: item.email || '',
                        password: item.password || '',
                        auth_info: item.auth_info || {
                            "cursorAuth/cachedSignUpType": "Auth_0",
                            "cursorAuth/cachedEmail": item.email || '',
                            "cursorAuth/accessToken": "",
                            "cursorAuth/refreshToken": "",
                            "WorkosCursorSessionToken": ""
                        },
                        register_time: item.register_time || '',
                        registerTimeStamp: item.registerTimeStamp || 0
                    };

                    // 确保auth_info中的必要字段存在
                    if (!account.auth_info["cursorAuth/cachedSignUpType"]) {
                        account.auth_info["cursorAuth/cachedSignUpType"] = "Auth_0";
                    }
                    if (!account.auth_info["cursorAuth/cachedEmail"]) {
                        account.auth_info["cursorAuth/cachedEmail"] = account.email;
                    }

                    // 检查是否已存在相同邮箱
                    const exists = this.accounts.some(a => a.email === account.email);
                    if (exists) {
                        skippedCount++;
                        return;
                    }

                    this.accounts.push(account);
                    validCount++;
                });

                // 重新渲染
                this.renderAccounts();
                this.updateStats();

                // 提示结果
                let message = `成功导入 ${validCount} 个账号`;
                if (skippedCount > 0) {
                    message += `，跳过 ${skippedCount} 个（无效或重复）`;
                }
                message += '。请点击"保存"按钮保存更改。';
                
                adminPanel.showAlert('success', message);

                // 滚动到底部
                const accountsList = document.getElementById('accountsList');
                setTimeout(() => {
                    accountsList.scrollTop = accountsList.scrollHeight;
                }, 100);

            } catch (error) {
                console.error('解析JSON失败:', error);
                adminPanel.showAlert('danger', 'JSON解析失败：' + error.message);
            }
        };

        reader.onerror = () => {
            adminPanel.showAlert('danger', '文件读取失败');
        };

        reader.readAsText(file);
        
        // 清空input，以便可以重复导入同一个文件
        event.target.value = '';
    }

    // 导出JSON文件
    exportJson() {
        try {
            // 判断是导出选中的还是全部
            let accountsToExport;
            let exportType;
            
            if (this.selectedAccounts.size > 0) {
                // 导出选中的账号
                accountsToExport = this.accounts.filter(acc => this.selectedAccounts.has(acc.email));
                exportType = '选中';
            } else {
                // 导出全部账号
                accountsToExport = this.accounts;
                exportType = '全部';
            }
            
            // 生成JSON字符串（格式化，缩进2个空格）
            const jsonString = JSON.stringify(accountsToExport, null, 2);
            
            // 创建Blob对象
            const blob = new Blob([jsonString], { type: 'application/json' });
            
            // 创建下载链接
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            
            // 生成文件名（带时间戳和导出类型）
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
            link.download = `账号池_${exportType}_${timestamp}.json`;
            
            // 触发下载
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            // 释放URL对象
            URL.revokeObjectURL(url);
            
            adminPanel.showAlert('success', `${exportType}账号已导出，共 ${accountsToExport.length} 个账号`);
        } catch (error) {
            console.error('导出JSON失败:', error);
            adminPanel.showAlert('danger', '导出失败：' + error.message);
        }
    }

    // 切换单个账号选择状态
    toggleAccountSelection(email) {
        if (this.selectedAccounts.has(email)) {
            this.selectedAccounts.delete(email);
        } else {
            this.selectedAccounts.add(email);
        }
        this.updateSelectionUI();
    }

    // 全选/取消全选
    toggleAllAccounts(checked) {
        if (checked) {
            // 全选
            this.accounts.forEach(account => {
                if (account.email) {
                    this.selectedAccounts.add(account.email);
                }
            });
        } else {
            // 取消全选
            this.selectedAccounts.clear();
        }
        this.renderAccounts();
        this.updateSelectionUI();
    }

    // 更新选择UI状态
    updateSelectionUI() {
        const selectedCount = this.selectedAccounts.size;
        const totalCount = this.accounts.filter(a => a.email).length;
        
        // 更新全选复选框状态
        const selectAllCheckbox = document.getElementById('selectAllAccounts');
        if (selectAllCheckbox) {
            selectAllCheckbox.checked = selectedCount > 0 && selectedCount === totalCount;
            selectAllCheckbox.indeterminate = selectedCount > 0 && selectedCount < totalCount;
        }
        
        // 更新选择计数显示
        const selectionCountEl = document.getElementById('selectionCount');
        if (selectionCountEl) {
            if (selectedCount > 0) {
                selectionCountEl.textContent = `已选择 ${selectedCount} 个账号`;
                selectionCountEl.classList.remove('d-none');
            } else {
                selectionCountEl.classList.add('d-none');
            }
        }
        
        // 更新刷新按钮状态
        const refreshBtn = document.getElementById('refreshSelectedBtn');
        if (refreshBtn) {
            refreshBtn.disabled = selectedCount === 0;
        }
    }

    // 刷新选中的账号
    async refreshSelectedAccounts() {
        const selectedEmails = Array.from(this.selectedAccounts);
        
        if (selectedEmails.length === 0) {
            adminPanel.showAlert('warning', '请先选择要刷新的账号');
            return;
        }

        const refreshBtn = document.getElementById('refreshSelectedBtn');
        const originalBtnText = refreshBtn.innerHTML;
        refreshBtn.disabled = true;
        refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 正在刷新...';

        // 显示进度模态框
        this.showRefreshProgress(selectedEmails.length);

        try {
            const response = await fetch('/admin/api/refresh-accounts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                },
                body: JSON.stringify({ emails: selectedEmails })
            });

            if (!response.ok) {
                throw new Error('刷新请求失败');
            }

            // 使用Server-Sent Events接收进度
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop(); // 保留最后一行（可能不完整）

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = JSON.parse(line.substring(6));
                        this.handleRefreshEvent(data);
                    }
                }
            }

        } catch (error) {
            console.error('刷新账号失败:', error);
            adminPanel.showAlert('danger', '刷新失败：' + error.message);
        } finally {
            refreshBtn.disabled = false;
            refreshBtn.innerHTML = originalBtnText;
        }
    }

    // 显示刷新进度模态框
    showRefreshProgress(total) {
        const modalHtml = `
            <div class="modal fade" id="refreshProgressModal" tabindex="-1" data-bs-backdrop="static">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header bg-primary text-white">
                            <h5 class="modal-title">
                                <i class="fas fa-sync-alt fa-spin me-2"></i>正在刷新账号
                            </h5>
                        </div>
                        <div class="modal-body">
                            <div class="mb-3">
                                <div class="d-flex justify-content-between mb-1">
                                    <span>总进度</span>
                                    <span id="progressText">0 / ${total}</span>
                                </div>
                                <div class="progress" style="height: 25px;">
                                    <div id="progressBar" class="progress-bar progress-bar-striped progress-bar-animated" 
                                         role="progressbar" style="width: 0%">0%</div>
                                </div>
                            </div>
                            
                            <div id="refreshLog" style="max-height: 300px; overflow-y: auto; font-size: 0.9em;">
                                <!-- 刷新日志 -->
                            </div>
                            
                            <div id="refreshSummary" class="alert alert-info d-none mt-3">
                                <!-- 完成摘要 -->
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" id="closeRefreshModal" 
                                    data-bs-dismiss="modal" disabled>关闭</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // 移除旧模态框（如果存在）
        const oldModal = document.getElementById('refreshProgressModal');
        if (oldModal) {
            oldModal.remove();
        }

        // 添加新模态框
        document.body.insertAdjacentHTML('beforeend', modalHtml);

        // 显示模态框
        const modal = new bootstrap.Modal(document.getElementById('refreshProgressModal'));
        modal.show();
    }

    // 处理刷新事件
    handleRefreshEvent(event) {
        const progressBar = document.getElementById('progressBar');
        const progressText = document.getElementById('progressText');
        const refreshLog = document.getElementById('refreshLog');
        const refreshSummary = document.getElementById('refreshSummary');
        const closeBtn = document.getElementById('closeRefreshModal');

        if (event.type === 'progress') {
            // 更新进度条
            const percent = Math.round((event.current / event.total) * 100);
            progressBar.style.width = percent + '%';
            progressBar.textContent = percent + '%';
            progressText.textContent = `${event.current} / ${event.total}`;

            // 添加日志
            let logHtml = '';
            if (event.status === 'processing') {
                logHtml = `<div class="text-muted"><i class="fas fa-spinner fa-spin me-1"></i> [${event.current}/${event.total}] 正在刷新 ${event.email}...</div>`;
            } else if (event.status === 'success') {
                const memberType = event.data?.membershipType || 'unknown';
                const gpt4 = event.data?.gpt4_usage || 0;
                const claude = event.data?.claude_usage || 0;
                logHtml = `<div class="text-success"><i class="fas fa-check-circle me-1"></i> [${event.current}/${event.total}] ${event.email} - 成功 (${memberType}, GPT-4:${gpt4}, Claude:${claude})</div>`;
            } else if (event.status === 'failed') {
                logHtml = `<div class="text-danger"><i class="fas fa-times-circle me-1"></i> [${event.current}/${event.total}] ${event.email} - 失败: ${event.error}</div>`;
            }

            if (logHtml) {
                refreshLog.insertAdjacentHTML('beforeend', logHtml);
                refreshLog.scrollTop = refreshLog.scrollHeight;
            }

        } else if (event.type === 'complete') {
            // 刷新完成
            progressBar.classList.remove('progress-bar-animated', 'progress-bar-striped');
            progressBar.classList.add('bg-success');

            // 显示摘要
            refreshSummary.classList.remove('d-none', 'alert-info');
            refreshSummary.classList.add('alert-success');
            refreshSummary.innerHTML = `
                <h6 class="mb-2"><i class="fas fa-check-circle me-1"></i> 刷新完成！</h6>
                <div>成功: <strong class="text-success">${event.success}</strong> 个</div>
                <div>失败: <strong class="text-danger">${event.failed}</strong> 个</div>
                <div>总计: ${event.total} 个</div>
            `;

            // 启用关闭按钮
            closeBtn.disabled = false;

            // 重新加载账号池数据
            this.loadAccounts(true);

            // 显示完成提示
            adminPanel.showAlert('success', `刷新完成！成功 ${event.success} 个，失败 ${event.failed} 个`);

        } else if (event.type === 'error') {
            // 刷新出错
            progressBar.classList.remove('progress-bar-animated', 'progress-bar-striped');
            progressBar.classList.add('bg-danger');

            refreshSummary.classList.remove('d-none', 'alert-info');
            refreshSummary.classList.add('alert-danger');
            refreshSummary.innerHTML = `
                <h6 class="mb-2"><i class="fas fa-exclamation-circle me-1"></i> 刷新失败</h6>
                <div>${event.message}</div>
            `;

            closeBtn.disabled = false;
        }
    }

    // 排序账号
    sortAccounts(sortType) {
        this.currentSort = sortType;
        
        if (sortType === 'default') {
            // 恢复默认排序（按原始顺序）
            this.accounts = [...this.originalAccounts];
        } else {
            // 创建副本进行排序
            this.accounts = [...this.originalAccounts];
            
            this.accounts.sort((a, b) => {
                switch(sortType) {
                    case 'type':
                        // 按会员类型排序: pro > trial > free > unknown
                        const typeOrder = {
                            'pro': 1,
                            'professional': 1,
                            'free_trial': 2,
                            'trial': 2,
                            'free': 3,
                            'basic': 3,
                            'hobby': 4,
                            'unknown': 5
                        };
                        const typeA = (a.membershipType || a.individualMembershipType || 'unknown').toLowerCase();
                        const typeB = (b.membershipType || b.individualMembershipType || 'unknown').toLowerCase();
                        return (typeOrder[typeA] || 999) - (typeOrder[typeB] || 999);
                    
                    case 'trial':
                        // 按试用天数排序（降序）
                        const trialA = a.trialDaysRemaining || a.daysRemainingOnTrial || 0;
                        const trialB = b.trialDaysRemaining || b.daysRemainingOnTrial || 0;
                        return trialB - trialA;
                    
                    case 'usage':
                        // 按总使用量排序（降序）
                        const usageA = a.total_usage || (a.gpt4_usage || 0) + (a.claude_usage || 0);
                        const usageB = b.total_usage || (b.gpt4_usage || 0) + (b.claude_usage || 0);
                        return usageB - usageA;
                    
                    case 'gpt4':
                        // 按GPT-4使用量排序（降序）
                        return (b.gpt4_usage || 0) - (a.gpt4_usage || 0);
                    
                    case 'claude':
                        // 按Claude使用量排序（降序）
                        return (b.claude_usage || 0) - (a.claude_usage || 0);
                    
                    default:
                        return 0;
                }
            });
        }
        
        // 应用当前筛选
        this.applyCurrentFilter();
        this.renderAccounts();
        
        // 显示提示
        const sortNames = {
            'default': '默认排序',
            'type': '会员类型',
            'trial': '试用时间',
            'usage': '总使用量',
            'gpt4': 'GPT-4使用量',
            'claude': 'Claude使用量'
        };
        adminPanel.showAlert('success', `已按 ${sortNames[sortType]} 排序`);
    }

    // 筛选账号
    filterAccounts(filter) {
        this.currentFilter = filter;
        this.applyFilterAndSort();
        this.renderAccounts();
        
        // 显示提示
        const filterNames = {
            'all': '全部账号',
            'pro': 'Pro会员',
            'trial': '试用中账号',
            'free': '免费版账号',
            'unused': '未使用账号',
            'used': '已使用账号',
            'refresh_failed': '刷新失败的账号',
            'refresh_success': '刷新成功的账号'
        };
        adminPanel.showAlert('success', `已筛选: ${filterNames[filter]}`);
    }

    // 应用当前筛选
    applyCurrentFilter() {
        if (this.currentFilter === 'all') {
            return; // 不筛选，保留所有
        }
        
        this.accounts = this.accounts.filter(account => {
            const membershipType = (account.membershipType || account.individualMembershipType || 'unknown').toLowerCase();
            const totalUsage = account.total_usage || (account.gpt4_usage || 0) + (account.claude_usage || 0);
            
            switch(this.currentFilter) {
                case 'pro':
                    return membershipType === 'pro' || membershipType === 'professional';
                case 'trial':
                    return membershipType === 'trial' || membershipType === 'free_trial';
                case 'free':
                    return membershipType === 'free' || membershipType === 'basic';
                case 'unused':
                    return totalUsage === 0;
                case 'used':
                    return totalUsage > 0;
                case 'refresh_failed':
                    return account.refresh_status === 'failed';
                case 'refresh_success':
                    return account.refresh_status === 'success';
                default:
                    return true;
            }
        });
    }

    // 应用筛选和排序
    applyFilterAndSort() {
        // 先从原始数据开始
        this.accounts = [...this.originalAccounts];
        
        // 如果有排序，先应用排序
        if (this.currentSort !== 'default') {
            this.sortAccounts(this.currentSort);
            return; // sortAccounts内部会调用applyCurrentFilter
        }
        
        // 应用筛选
        this.applyCurrentFilter();
    }

    // 重试刷新单个账号
    async retryRefresh(email) {
        if (!confirm(`确定要重新刷新账号 ${email} 吗？`)) {
            return;
        }
        
        this.selectedAccounts.clear();
        this.selectedAccounts.add(email);
        await this.refreshSelectedAccounts();
    }

    // 清除刷新失败标记
    async clearRefreshError(index) {
        if (this.accounts[index]) {
            this.accounts[index].refresh_status = null;
            this.accounts[index].refresh_error = null;
            this.accounts[index].last_refreshed = null;
            
            // 重新渲染
            this.renderAccounts();
            
            // 保存到服务器
            adminPanel.showAlert('info', '正在清除失败标记...');
            await this.saveAccounts();
        }
    }

    // 刷新失败账号的Token
    async refreshTokens() {
        const selectedEmails = Array.from(this.selectedAccounts);
        
        // 如果没有选中账号，则刷新所有失败的账号
        let confirmMessage;
        if (selectedEmails.length === 0) {
            const failedCount = this.accounts.filter(acc => acc.refresh_status === 'failed').length;
            if (failedCount === 0) {
                adminPanel.showAlert('info', '没有刷新失败的账号');
                return;
            }
            confirmMessage = `确定要刷新所有 ${failedCount} 个失败账号的Token吗？`;
        } else {
            confirmMessage = `确定要刷新选中的 ${selectedEmails.length} 个账号的Token吗？`;
        }
        
        if (!confirm(confirmMessage)) {
            return;
        }

        const refreshTokenBtn = document.getElementById('refreshTokenBtn');
        const originalBtnText = refreshTokenBtn.innerHTML;
        refreshTokenBtn.disabled = true;
        refreshTokenBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 正在转换Token...';

        // 显示进度模态框
        const totalCount = selectedEmails.length > 0 ? selectedEmails.length : 
                          this.accounts.filter(acc => acc.refresh_status === 'failed').length;
        this.showRefreshProgress(totalCount);

        try {
            const response = await fetch('/admin/api/refresh-tokens', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
                },
                body: JSON.stringify({ emails: selectedEmails.length > 0 ? selectedEmails : undefined })
            });

            if (!response.ok) {
                throw new Error('刷新Token请求失败');
            }

            // 使用Server-Sent Events接收进度
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = JSON.parse(line.substring(6));
                        this.handleRefreshEvent(data);
                    }
                }
            }

            // 重新加载账号列表（不显示提示）
            await this.loadAccounts(true);

        } catch (error) {
            console.error('刷新Token失败:', error);
            adminPanel.showAlert('danger', `刷新Token失败: ${error.message}`);
        } finally {
            refreshTokenBtn.disabled = false;
            refreshTokenBtn.innerHTML = originalBtnText;
        }
    }

    // 批量删除筛选结果或选中的账号
    async batchDeleteFiltered() {
        const selectedEmails = Array.from(this.selectedAccounts);
        let emailsToDelete;
        let deleteMode;
        
        // 判断删除模式
        if (selectedEmails.length > 0) {
            // 模式1: 删除选中的账号
            emailsToDelete = selectedEmails;
            deleteMode = '选中';
        } else if (this.accounts.length > 0) {
            // 模式2: 删除当前筛选结果中的所有账号
            emailsToDelete = this.accounts.map(acc => acc.email);
            deleteMode = '筛选结果';
        } else {
            adminPanel.showAlert('warning', '当前没有可删除的账号');
            return;
        }

        // 显示筛选状态信息
        let filterInfo = '';
        if (this.currentFilter !== 'all' && deleteMode === '筛选结果') {
            const filterNames = {
                'pro': 'Pro会员',
                'trial': '试用中',
                'free': '免费版',
                'unused': '未使用',
                'used': '已使用',
                'refresh_failed': '刷新失败',
                'refresh_success': '刷新成功'
            };
            filterInfo = ` (当前筛选: ${filterNames[this.currentFilter] || this.currentFilter})`;
        }

        // 确认删除
        const confirmMessage = `⚠️ 警告：此操作将删除${deleteMode}的 ${emailsToDelete.length} 个账号${filterInfo}\n\n删除后无法恢复，是否继续？`;
        
        if (!confirm(confirmMessage)) {
            return;
        }

        const batchDeleteBtn = document.getElementById('batchDeleteBtn');
        const originalBtnText = batchDeleteBtn.innerHTML;
        batchDeleteBtn.disabled = true;
        batchDeleteBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 删除中...';

        try {
            // 从originalAccounts中删除这些账号
            const beforeCount = this.originalAccounts.length;
            this.originalAccounts = this.originalAccounts.filter(
                acc => !emailsToDelete.includes(acc.email)
            );
            const afterCount = this.originalAccounts.length;
            const actualDeleted = beforeCount - afterCount;
            
            console.log(`批量删除: 准备删除${emailsToDelete.length}个, 实际删除${actualDeleted}个`);
            console.log('删除的邮箱:', emailsToDelete);

            // 更新this.accounts为最新的originalAccounts（用于saveAccounts）
            this.accounts = [...this.originalAccounts];

            // 保存到服务器
            adminPanel.showAlert('info', `正在删除 ${actualDeleted} 个账号...`);
            await this.saveAccounts();

            // 清空选中状态
            this.selectedAccounts.clear();

            // 重新加载账号列表
            this.currentFilter = 'all'; // 重置为显示全部
            await this.loadAccounts(true);

            adminPanel.showAlert('success', `成功删除 ${actualDeleted} 个账号，当前剩余 ${afterCount} 个账号`);

        } catch (error) {
            console.error('批量删除失败:', error);
            adminPanel.showAlert('danger', `批量删除失败: ${error.message}`);
            
            // 失败时重新加载账号
            await this.loadAccounts(true);
        } finally {
            batchDeleteBtn.disabled = false;
            batchDeleteBtn.innerHTML = originalBtnText;
        }
    }
}

// 初始化管理面板
const adminPanel = new AdminPanel();
const accountPoolManager = new AccountPoolManager();
