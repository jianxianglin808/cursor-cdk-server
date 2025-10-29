# 🚂 Railway 完整部署指南

## 📋 Railway 优势

- ✅ **5分钟部署** - 最简单的部署方式
- ✅ **免费$5额度** - 约500小时运行时间
- ✅ **不需要信用卡** - GitHub登录即可
- ✅ **内置数据库** - MySQL和Redis自动配置
- ✅ **自动HTTPS** - 自动生成域名和证书
- ✅ **自动部署** - Git push自动重新部署

---

## 🎯 部署前准备

### 1. 需要的账号
- [x] GitHub账号（必须）
- [x] Railway账号（GitHub登录）

### 2. 需要的工具
- [x] Git（本地）
- [x] 浏览器

---

## 📦 第一步：准备GitHub仓库

### 方式1：创建新仓库（推荐）

```bash
# 1. 进入项目目录
cd 本地服务器/cursor-infinity-server

# 2. 初始化Git（如果还没有）
git init

# 3. 添加所有文件
git add .

# 4. 提交
git commit -m "Initial commit for Railway deployment"

# 5. 在GitHub创建新仓库
# 访问：https://github.com/new
# 仓库名：cursor-infinity-server
# 类型：Private（私有，推荐）

# 6. 关联远程仓库
git remote add origin https://github.com/你的用户名/cursor-infinity-server.git

# 7. 推送代码
git branch -M main
git push -u origin main
```

### 方式2：使用现有仓库

```bash
# 如果已经有Git仓库，直接推送
git add .
git commit -m "Update for Railway"
git push
```

---

## 🚀 第二步：注册Railway

### 1. 访问Railway官网
```
https://railway.app
```

### 2. 注册账号
```
点击 "Login" → "Login with GitHub"
→ 授权Railway访问GitHub
→ 完成注册
```

### 3. 验证邮箱（可选）
- 可以获得更多免费额度

---

## 🎨 第三步：创建新项目

### 1. 创建项目

```
1. 点击 "New Project"
2. 选择 "Deploy from GitHub repo"
3. 选择你的仓库 "cursor-infinity-server"
4. 点击 "Deploy Now"
```

### 2. 等待初始部署
- Railway会自动检测 `Dockerfile`
- 开始构建镜像（约2-3分钟）
- ⚠️ 第一次会失败（因为没有数据库）- 这是正常的！

---

## 🗄️ 第四步：添加数据库

### 1. 添加MySQL数据库

```
1. 在项目页面，点击 "+ New"
2. 选择 "Database"
3. 选择 "Add MySQL"
4. 等待MySQL实例创建（约30秒）
```

**Railway会自动创建环境变量：**
- `MYSQL_URL`
- `MYSQL_HOST`
- `MYSQL_PORT`
- `MYSQL_USER`
- `MYSQL_PASSWORD`
- `MYSQL_DATABASE`

### 2. 添加Redis缓存

```
1. 在项目页面，点击 "+ New"
2. 选择 "Database"
3. 选择 "Add Redis"
4. 等待Redis实例创建（约30秒）
```

**Railway会自动创建环境变量：**
- `REDIS_URL`
- `REDIS_HOST`
- `REDIS_PORT`
- `REDIS_PASSWORD`

---

## ⚙️ 第五步：配置环境变量

### 1. 进入应用设置

```
点击你的应用服务（cursor-infinity-server）
→ 点击 "Variables" 标签
```

### 2. 添加自定义环境变量

点击 "New Variable"，逐个添加：

```env
# Node环境
NODE_ENV=production

# 服务器端口（Railway会自动分配，使用$PORT）
PORT=8080

# 数据库配置（Railway自动设置，通常不需要手动添加）
# DB_HOST=${{MYSQL_HOST}}
# DB_PORT=${{MYSQL_PORT}}
# DB_USER=${{MYSQL_USER}}
# DB_PASSWORD=${{MYSQL_PASSWORD}}
# DB_NAME=${{MYSQL_DATABASE}}

# Redis配置（Railway自动设置）
# REDIS_HOST=${{REDIS_HOST}}
# REDIS_PORT=${{REDIS_PORT}}
# REDIS_PASSWORD=${{REDIS_PASSWORD}}

# 时区
TZ=Asia/Shanghai
```

### 3. 配置引用（重要！）

Railway的环境变量需要互相引用，点击 "New Variable"：

**方式A：使用Railway的引用语法**
```env
DATABASE_URL=${{MYSQL.DATABASE_URL}}
REDIS_URL=${{REDIS.REDIS_URL}}
```

**方式B：Railway通常会自动配置，无需手动添加**

---

## 🔧 第六步：修改代码适配Railway

### 需要修改的文件

#### 1. 修改 `src/config/database.js`

在文件开头添加Railway环境变量适配：

```javascript
// Railway环境变量适配
if (process.env.MYSQL_URL) {
  try {
    const dbUrl = new URL(process.env.MYSQL_URL);
    process.env.DB_HOST = dbUrl.hostname;
    process.env.DB_PORT = dbUrl.port || 3306;
    process.env.DB_USER = dbUrl.username;
    process.env.DB_PASSWORD = dbUrl.password;
    process.env.DB_NAME = dbUrl.pathname.slice(1); // 去掉开头的 '/'
  } catch (error) {
    console.warn('Failed to parse MYSQL_URL:', error);
  }
}

// 原有的配置...
```

#### 2. 修改 `src/config/index.js`（如果使用Redis）

```javascript
// Railway Redis适配
const redisConfig = process.env.REDIS_URL 
  ? {
      url: process.env.REDIS_URL
    }
  : {
      host: process.env.REDIS_HOST || 'localhost',
      port: process.env.REDIS_PORT || 6379,
      password: process.env.REDIS_PASSWORD || null
    };
```

#### 3. 修改 `src/server.js` - 端口配置

确保使用Railway的PORT环境变量：

```javascript
// 端口配置（Railway会自动分配）
const PORT = process.env.PORT || config.server.httpPort || 8080;

// 启动服务器
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ HTTP API服务器启动成功`);
  console.log(`   - 端口: ${PORT}`);
});
```

### 提交修改

```bash
# 添加修改
git add .
git commit -m "Adapt for Railway deployment"
git push

# Railway会自动检测到推送并重新部署
```

---

## 🌐 第七步：生成公共URL

### 1. 生成域名

```
1. 在应用设置中，点击 "Settings" 标签
2. 找到 "Domains" 部分
3. 点击 "Generate Domain"
```

**你会得到一个类似的URL：**
```
https://cursor-infinity-server-production.up.railway.app
```

### 2. 自定义域名（可选）

如果你有自己的域名：

```
1. 点击 "Custom Domain"
2. 输入你的域名：api.yourdomain.com
3. 在域名DNS设置中添加CNAME记录：
   类型: CNAME
   名称: api
   值: cursor-infinity-server-production.up.railway.app
4. 等待DNS生效（5-30分钟）
```

---

## ✅ 第八步：验证部署

### 1. 检查部署状态

```
在Railway Dashboard:
- 查看 "Deployments" 标签
- 确保状态为 "SUCCESS"（绿色）
- 查看构建日志（如有错误）
```

### 2. 测试健康检查

```bash
# 测试API
curl https://your-app.railway.app/health

# 预期返回：
{
  "status": "healthy",
  "protocol": "HTTP",
  "port": 8080,
  "endpoints": 9,
  "timestamp": "2024-10-29T..."
}
```

### 3. 访问管理后台

```
浏览器打开：
https://your-app.railway.app/admin

登录密码：199411.lin
```

### 4. 测试数据库连接

```bash
# 查看应用日志
Railway Dashboard → 你的应用 → Logs

# 确认看到：
✅ 数据库连接成功
✅ Redis缓存连接成功
```

---

## 📊 监控使用情况

### 1. 查看资源使用

```
Railway Dashboard → 你的项目 → Metrics

可以看到：
- CPU使用率
- 内存使用
- 网络流量
- 请求数量
```

### 2. 查看费用预估

```
Railway Dashboard → Billing

查看：
- 当前使用的额度
- 预计月度费用
- 剩余免费额度
```

### 3. 免费额度说明

```
Railway免费套餐：
- $5/月 免费额度
- 约 500小时运行时间
- 100GB 出站流量

预估：
- <50用户/天: $2-3/月
- 50-200用户/天: $5-8/月
- >200用户/天: $10+/月
```

---

## 🔄 日常维护

### 更新代码

```bash
# 本地修改代码后
git add .
git commit -m "Update features"
git push

# Railway会自动：
# 1. 检测到推送
# 2. 重新构建
# 3. 自动部署
# 4. 约2-3分钟完成
```

### 查看日志

```
Railway Dashboard → 你的应用 → Logs

- 实时日志流
- 搜索功能
- 过滤功能
```

### 重启服务

```
Railway Dashboard → 你的应用 → Settings
→ 点击 "Restart"
```

### 回滚版本

```
Railway Dashboard → Deployments
→ 选择之前的部署
→ 点击 "Redeploy"
```

---

## 🐛 常见问题解决

### 问题1：构建失败

**错误：** `Failed to build`

**解决：**
```bash
# 1. 检查Dockerfile是否正确
docker build -t test .

# 2. 查看Railway构建日志
Railway Dashboard → Deployments → 点击失败的部署

# 3. 常见原因：
- 端口配置错误
- 依赖安装失败
- 内存不足
```

### 问题2：数据库连接失败

**错误：** `Cannot connect to database`

**解决：**
```javascript
// 1. 确认环境变量已设置
console.log('DB_HOST:', process.env.DB_HOST);
console.log('MYSQL_URL:', process.env.MYSQL_URL);

// 2. 检查Railway数据库状态
Railway Dashboard → MySQL服务 → 确认运行中

// 3. 确认连接配置正确
// 使用Railway提供的环境变量
```

### 问题3：502 Bad Gateway

**原因：** 应用未正确监听端口

**解决：**
```javascript
// 确保使用 Railway 的 PORT 环境变量
const PORT = process.env.PORT || 8080;

// 监听所有接口
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
```

### 问题4：超出免费额度

**解决方案：**

**A. 优化资源使用**
```javascript
// 1. 减少内存占用
NODE_OPTIONS=--max-old-space-size=384

// 2. 启用压缩
app.use(compression());

// 3. 限制日志
console.log = process.env.NODE_ENV === 'production' 
  ? () => {} 
  : console.log;
```

**B. 升级到付费计划**
```
Developer Plan: $5/月
- 更多资源
- 更长运行时间
```

**C. 休眠策略**
```
低流量时让应用休眠
唤醒时间：约10-30秒
```

---

## 💰 成本优化建议

### 1. 资源优化

```dockerfile
# Dockerfile - 使用轻量级镜像
FROM node:20-alpine  # 比node:20小很多

# 限制内存
ENV NODE_OPTIONS=--max-old-space-size=384
```

### 2. 数据库优化

```javascript
// 使用连接池
const pool = mysql.createPool({
  connectionLimit: 5,  // 限制连接数
  waitForConnections: true,
  queueLimit: 0
});
```

### 3. 缓存策略

```javascript
// 使用Redis缓存热点数据
// 减少数据库查询
```

### 4. 限流保护

```javascript
// 防止滥用
const rateLimit = require('express-rate-limit');
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100  // 每分钟最多100请求
});
app.use(limiter);
```

---

## 🎯 完整部署清单

### 部署前
- [ ] 代码推送到GitHub
- [ ] 确认Dockerfile正确
- [ ] 确认docker-compose.yml存在

### Railway配置
- [ ] 注册Railway账号
- [ ] 创建新项目
- [ ] 连接GitHub仓库
- [ ] 添加MySQL数据库
- [ ] 添加Redis缓存
- [ ] 配置环境变量

### 代码适配
- [ ] 修改database.js适配Railway
- [ ] 修改server.js端口配置
- [ ] 提交并推送代码

### 验证
- [ ] 检查部署状态（SUCCESS）
- [ ] 测试健康检查
- [ ] 访问管理后台
- [ ] 测试API端点
- [ ] 查看日志确认无错误

### 完成
- [ ] 生成公共URL
- [ ] 配置自定义域名（可选）
- [ ] 设置监控告警
- [ ] 记录访问地址

---

## 📞 获取帮助

### Railway文档
```
https://docs.railway.app
```

### Railway社区
```
https://discord.gg/railway
```

### Railway状态
```
https://status.railway.app
```

---

## 🎉 部署成功！

**访问你的应用：**
```
API: https://your-app.railway.app
管理后台: https://your-app.railway.app/admin
密码: 199411.lin
```

**下一步：**
1. ✅ 修改管理密码
2. ✅ 生成CDK码
3. ✅ 配置账号池
4. ✅ 测试所有功能
5. ✅ 监控资源使用

**祝你使用愉快！** 🚀

