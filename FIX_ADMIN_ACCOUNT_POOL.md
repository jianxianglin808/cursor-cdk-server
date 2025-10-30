# 修复管理后台账号池读取问题

## 问题原因

Railway 数据库的 `account_usage` 表字段名称与代码不匹配：
- 数据库字段: `account_email`, `account_password`, `access_token`, `refresh_token`, `workos_token`
- 代码期望: `email`, `password`, `auth_info` (JSON)

## 已修复的文件

✅ `src/routes/admin.js` - 已更新以适配 Railway 数据库字段

### 主要修改

1. **GET /admin/api/account-pool** (第966行)
   - 查询字段改为 `account_email as email, account_password as password`
   - 从独立字段构建 `auth_info` 对象

2. **POST /admin/api/refresh-accounts** (第579行)
   - 查询改为使用 `account_email`
   - 直接使用 `workos_token` 字段

3. **POST /admin/api/refresh-tokens** (第787行)
   - 查询改为使用 `account_email`
   - 直接使用 `workos_token` 字段

## 部署到 Railway

### 方法1: 使用 Git 部署（推荐）

```bash
cd "D:\备份\Gitub  仓库\nity-server-main"

# 1. 添加修改的文件
git add src/routes/admin.js

# 2. 提交更改
git commit -m "fix: 修复管理后台账号池API字段名称不匹配问题"

# 3. 推送到远程仓库
git push origin main
```

Railway 会自动检测到更改并重新部署。

### 方法2: 使用 Railway CLI

```bash
# 1. 安装 Railway CLI (如果未安装)
npm install -g @railway/cli

# 2. 登录 Railway
railway login

# 3. 链接项目
railway link

# 4. 部署
railway up
```

### 方法3: 手动在 Railway 控制台重新部署

1. 打开 https://railway.app/dashboard
2. 选择你的项目
3. 点击 "Deployments" 标签
4. 点击 "Redeploy" 按钮

## 验证修复

部署完成后，运行测试脚本：

```bash
node test-railway-admin-api.js
```

预期输出：
```
✅ 登录成功！
✅ 获取成功！
账号数量: 5
前5个账号:
  1. ltbpnc9751@yyful.asia - in_use - 刷新状态: in_use
  2. nztpuu029412@yyful.asia - available - 刷新状态: available
  ...
```

## 数据库字段对照表

| Railway 数据库字段 | 代码期望字段 | 说明 |
|-------------------|------------|------|
| `account_email` | `email` | 账号邮箱 |
| `account_password` | `password` | 账号密码 |
| `access_token` | `auth_info['cursorAuth/accessToken']` | 访问令牌 |
| `refresh_token` | `auth_info['cursorAuth/refreshToken']` | 刷新令牌 |
| `workos_token` | `auth_info['WorkosCursorSessionToken']` | Workos 会话令牌 |
| `status` | `membershipType` 或 `refresh_status` | 账号状态 |
| `created_at` | `register_time` | 注册时间 |
| `updated_at` | `last_refreshed` | 最后更新时间 |

## 测试账号池管理

1. 访问管理后台: https://nity-server-production.up.railway.app/admin/
2. 使用密码 `199411.lin` 登录
3. 点击左侧菜单 "账号池"
4. 应该能看到账号列表

## 如果仍然出现问题

1. 检查 Railway 日志:
   ```bash
   railway logs
   ```

2. 确认数据库表结构:
   ```bash
   node check-railway-account-usage-structure.js
   ```

3. 验证账号池数据:
   ```bash
   node test-railway-admin-api.js
   ```

