# ✅ Railway 部署检查清单

## 📋 快速检查表

### 1️⃣ 准备阶段（5分钟）
- [ ] GitHub账号已准备
- [ ] 代码已推送到GitHub
- [ ] 项目包含 `Dockerfile`
- [ ] 项目包含 `package.json`

### 2️⃣ Railway配置（10分钟）
- [ ] Railway账号已注册（GitHub登录）
- [ ] 创建新项目
- [ ] 连接GitHub仓库
- [ ] 添加MySQL数据库服务
- [ ] 添加Redis缓存服务

### 3️⃣ 代码适配（15分钟）
- [ ] 在 `src/server.js` 或 `src/config/database.js` 开头添加：
  ```javascript
  require('../railway-adapter');
  ```
- [ ] 修改端口监听为：
  ```javascript
  const PORT = process.env.PORT || 8080;
  app.listen(PORT, '0.0.0.0', ...);
  ```
- [ ] 提交代码：
  ```bash
  git add .
  git commit -m "Adapt for Railway"
  git push
  ```

### 4️⃣ 部署验证（5分钟）
- [ ] 等待部署完成（绿色SUCCESS）
- [ ] 生成公共URL
- [ ] 测试健康检查：`curl https://your-app.railway.app/health`
- [ ] 访问管理后台：`https://your-app.railway.app/admin`
- [ ] 查看日志确认无错误

### 5️⃣ 完成配置（5分钟）
- [ ] 修改管理后台密码
- [ ] 记录访问URL
- [ ] 设置监控告警
- [ ] 备份重要配置

---

## 🚨 常见错误检查

### 部署失败？
- [ ] 检查 Dockerfile 语法是否正确
- [ ] 查看 Railway 构建日志
- [ ] 确认 package.json 依赖完整

### 数据库连接失败？
- [ ] 确认已添加 MySQL 服务
- [ ] 检查是否引入 `railway-adapter.js`
- [ ] 查看环境变量是否正确设置

### 502 错误？
- [ ] 确认端口使用 `process.env.PORT`
- [ ] 确认监听 `0.0.0.0` 而不是 `localhost`
- [ ] 查看应用日志是否有启动错误

### 超出免费额度？
- [ ] 优化资源使用（减少日志、压缩等）
- [ ] 考虑升级到付费计划（$5/月）
- [ ] 或迁移到 Oracle Cloud（永久免费）

---

## 📊 部署时间估算

| 步骤 | 预计时间 | 难度 |
|------|---------|------|
| 准备GitHub | 5分钟 | ⭐ |
| 注册Railway | 2分钟 | ⭐ |
| 创建项目 | 3分钟 | ⭐ |
| 添加数据库 | 5分钟 | ⭐ |
| 代码适配 | 10分钟 | ⭐⭐ |
| 部署等待 | 3分钟 | - |
| 验证测试 | 5分钟 | ⭐ |
| **总计** | **30-40分钟** | ⭐⭐ |

---

## 🎯 成功标志

部署成功后，你应该看到：

```bash
✅ 健康检查返回 200
✅ 管理后台可以访问
✅ 数据库连接正常
✅ Redis缓存工作
✅ API端点响应正常
✅ 日志无错误信息
```

---

## 📞 需要帮助？

如果遇到问题，查看：
1. 📖 详细指南：`RAILWAY_DEPLOY_GUIDE.md`
2. 🌐 Railway文档：https://docs.railway.app
3. 💬 Railway Discord：https://discord.gg/railway

---

**祝你部署顺利！** 🚀

