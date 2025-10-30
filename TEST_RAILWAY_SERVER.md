# Railway 云端服务器测试指南

## 📋 当前状态

根据数据库对比结果，发现 **18 处差异**：

### 主要问题
1. **表缺失**: 
   - Railway 缺少: `code_retrievals`, `restore_code_retrievals`, `restore_file_verifications`
   - 本地缺少: `admin_logs`

2. **表结构不同**:
   - `account_pools` 结构完全不同
   - `account_usage` 结构完全不同  
   - `users` 表缺少 `cursor_max_enabled` 字段

3. **数据差异**: 两个数据库的数据行数不同

## 🔧 解决方案

### 步骤 1: 同步数据库结构到 Railway

运行同步脚本，将本地数据库结构复制到 Railway：

```bash
node sync-to-railway.js
```

**此脚本会：**
- ✅ 读取本地 `database/init.sql`
- ✅ 连接到 Railway 数据库
- ✅ 创建缺失的表
- ✅ 执行数据库迁移脚本
- ✅ 验证所有关键表是否存在

**预期输出：**
```
🔄 同步数据库结构到 Railway 云端
================================================================================
⚠️  警告: 这将会修改 Railway 云端数据库的表结构
================================================================================

📡 正在连接到 Railway 数据库...
   主机: trolley.proxy.rlwy.net
   端口: 37996
   数据库: railway

✅ Railway 数据库连接成功！

⚙️  开始同步表结构...
   [1/120] CREATE TABLE users...  ✅
   [2/120] CREATE TABLE generated_cdks...  ✅
   ...
   
📊 同步统计:
   成功: 85 条
   跳过: 30 条
   失败: 0 条

🎉 同步完成！Railway 数据库结构已更新
```

### 步骤 2: 验证数据库同步

再次运行对比脚本，确认同步成功：

```bash
node compare-databases.js
```

**预期结果：**
- ✅ 表数量一致
- ✅ 表结构一致
- ⚠️  数据行数可能仍不同（这是正常的，因为是不同环境）

### 步骤 3: 测试 Railway 服务器

运行服务器测试脚本：

```bash
node test-railway-server.js
```

**此脚本会测试：**
1. 🔌 数据库连接
2. 🌐 服务器健康检查
3. 📄 管理后台访问
4. 🔐 API 端点响应

**预期输出：**
```
🧪 Railway 云端服务器测试工具
================================================================================
🌐 服务器地址: https://nity-server-production.up.railway.app
================================================================================

🗄️  测试 Railway 数据库连接...
   ✅ 数据库连接成功
   ✅ 数据库有 12 个表
   ✅ 用户表有 1 条记录

📝 测试 1/3: 健康检查
   GET /
   ✅ 通过 (200) - 120ms

📝 测试 2/3: 管理后台访问
   GET /admin/
   ✅ 通过 (200) - 85ms

📝 测试 3/3: 获取系统设置
   POST /get_settings
   ✅ 通过 (401) - 95ms

📊 测试结果汇总:
   总测试数: 3
   ✅ 通过: 3
   ❌ 失败: 0
   成功率: 100.0%

🎉 所有测试通过！Railway 服务器运行正常。
```

## 🎯 完整测试流程

### 方法 1: 逐步测试（推荐）

```bash
# 1. 测试连接
node test-railway-connection.js

# 2. 对比数据库
node compare-databases.js

# 3. 同步数据库结构
node sync-to-railway.js

# 4. 再次对比确认
node compare-databases.js

# 5. 测试服务器
node test-railway-server.js
```

### 方法 2: 快速测试

如果数据库已初始化，直接测试：

```bash
node test-railway-server.js
```

## 📊 测试检查清单

- [ ] Railway 数据库连接成功
- [ ] 所有必需的表都已创建
- [ ] 表结构与本地一致
- [ ] 服务器健康检查通过 (/)
- [ ] 管理后台可访问 (/admin/)
- [ ] API 端点响应正常

## ⚠️ 常见问题

### 1. 数据库连接失败

**错误**: `ECONNREFUSED` 或 `ETIMEDOUT`

**解决方案**:
- 检查网络连接
- 确认 Railway 服务状态
- 验证数据库凭据

### 2. 服务器无法访问

**错误**: `ENOTFOUND`

**可能原因**:
- Railway 服务未部署
- 服务器地址不正确
- 服务器正在启动中

**解决方案**:
```bash
# 检查 Railway 项目状态
railway status

# 查看部署日志
railway logs
```

### 3. 表结构不一致

**解决方案**:
```bash
# 重新同步数据库
node sync-to-railway.js
```

### 4. API 端点返回错误

**可能原因**:
- 数据库未初始化
- 配置文件缺失
- 环境变量未设置

**解决方案**:
- 检查 Railway 环境变量
- 查看服务器日志
- 验证数据库数据

## 🔍 调试技巧

### 查看 Railway 数据库内容

使用 MySQL 客户端直接连接：

```bash
mysql -h trolley.proxy.rlwy.net -u root -p --port 37996 railway
```

### 常用 SQL 查询

```sql
-- 查看所有表
SHOW TABLES;

-- 查看表结构
DESCRIBE users;

-- 查看数据
SELECT * FROM users;
SELECT * FROM generated_cdks LIMIT 10;
SELECT * FROM system_configs;

-- 检查数据统计
SELECT 
  TABLE_NAME, 
  TABLE_ROWS 
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = 'railway';
```

### 查看服务器日志

在 Railway 控制台查看实时日志，或使用 CLI：

```bash
railway logs --follow
```

## 📝 测试报告模板

完成测试后，记录结果：

```
测试日期: 2025-10-29
测试人员: [您的名字]

✅ 数据库连接: 成功/失败
✅ 表结构同步: 成功/失败  
✅ 服务器健康: 成功/失败
✅ 管理后台: 成功/失败
✅ API端点: 成功/失败

问题记录:
1. [描述任何问题]
2. [解决方案]

总结: [整体评估]
```

## 🎉 测试成功后

1. ✅ 访问管理后台: `https://nity-server-production.up.railway.app/admin/`
2. ✅ 生成 CDK 测试
3. ✅ 测试激活流程
4. ✅ 测试 API 端点
5. ✅ 监控服务器性能

## 📞 需要帮助？

如果遇到问题：
1. 查看本文档的"常见问题"部分
2. 检查 Railway 控制台日志
3. 运行诊断脚本: `node compare-databases.js`

---

**祝测试顺利！** 🚀

