# 部署修复到 Railway

## 问题
Railway 管理后台账号池无法读取，错误：`Unknown column 'email' in 'field list'`

## 已修复
✅ 修改了 `src/routes/admin.js` 以适配 Railway 数据库字段名称

## 部署方法

### 方法1: 使用 Railway CLI（最快）

```bash
cd "D:\备份\Gitub  仓库\nity-server-main"

# 安装 Railway CLI（如果未安装）
npm install -g @railway/cli

# 登录 Railway
railway login

# 链接到你的项目
railway link

# 部署
railway up
```

### 方法2: 通过 Railway 控制台

1. 打开 https://railway.app/dashboard
2. 选择你的项目 "nity-server-production"
3. 点击 "Deployments" 标签
4. 点击右上角的 "Deploy" 或 "Redeploy" 按钮
5. 选择 "Deploy from GitHub" 或上传文件

### 方法3: 手动替换文件

1. 打开 Railway 控制台
2. 进入你的项目
3. 找到文件浏览器
4. 导航到 `src/routes/admin.js`
5. 用修改后的文件替换

### 方法4: 如果有 GitHub 仓库

```bash
# 配置远程仓库
git remote add origin https://github.com/你的用户名/仓库名.git

# 推送代码
git push -u origin master

# Railway 会自动检测并重新部署
```

## 验证部署

部署完成后（约2-3分钟），访问：

**https://nity-server-production.up.railway.app/admin/**

使用密码 `199411.lin` 登录，点击"账号池"菜单，应该能看到账号列表。

## 测试脚本

运行以下脚本验证修复：

```bash
node test-railway-admin-api.js
```

预期输出：
```
✅ 登录成功！
✅ 获取成功！
账号数量: 5
前5个账号:
  1. ltbpnc9751@yyful.asia - in_use
  2. nztpuu029412@yyful.asia - available
  ...
```

## 如果还有问题

1. 检查 Railway 日志
2. 确认数据库连接正常
3. 运行 `check-railway-account-usage-structure.js` 验证数据库结构

