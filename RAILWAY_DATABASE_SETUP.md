# Railway 数据库连接配置指南

## 📋 概述

本指南将帮助您配置项目连接到 Railway 云端 MySQL 数据库。

## 🔗 数据库连接信息

```
连接 URL: mysql://root:KyTdopbyQBNDZkeyeiudAvsxpybXahdu@trolley.proxy.rlwy.net:37996/railway

解析后的信息：
- 主机 (Host): trolley.proxy.rlwy.net
- 端口 (Port): 37996
- 用户名 (User): root
- 密码 (Password): KyTdopbyQBNDZkeyeiudAvsxpybXahdu
- 数据库名 (Database): railway
```

## 🚀 快速开始

### 步骤 1: 测试数据库连接

首先测试是否能连接到 Railway 数据库：

```bash
node test-railway-connection.js
```

**预期输出：**
- ✅ 连接成功
- 显示 MySQL 版本
- 显示服务器时间
- 列出数据库和表

**如果连接失败：**
- 检查网络连接（需要能访问外网）
- 确认数据库服务是否正常运行
- 检查防火墙设置

### 步骤 2: 初始化数据库表结构

如果数据库是空的（没有表），运行初始化脚本：

```bash
node init-railway-db.js
```

**此脚本会：**
1. 连接到 Railway 数据库
2. 读取 `database/init.sql` 或 `database/init-railway.sql`
3. 创建所有必需的表
4. 执行数据库迁移
5. 验证表结构

**关键表：**
- `users` - 用户表
- `generated_cdks` - CDK 卡密表
- `account_pools` - 账号池
- `account_usage` - 账号使用记录
- `device_bindings` - 设备绑定
- `system_configs` - 系统配置

### 步骤 3: 启动服务器

配置完成后，使用 Railway 配置启动服务器：

**方法 1: 修改 `railway-adapter.js`**

在 `railway-adapter.js` 开头添加：

```javascript
// 加载 Railway 数据库配置
require('./railway-db-config');
```

**方法 2: 在服务器启动文件中引入**

在 `src/server.js` 最顶部添加：

```javascript
// 加载 Railway 数据库配置（必须在最开头）
require('../railway-db-config');
```

然后正常启动服务器：

```bash
node src/server.js
```

或使用启动脚本：

```bash
node 一键启动服务器脚本.js
```

## 📁 配置文件说明

### `railway-db-config.js`
- 包含 Railway 数据库的连接配置
- 自动设置环境变量 (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_PORT)
- 被其他脚本引用

### `test-railway-connection.js`
- 测试数据库连接的独立脚本
- 显示详细的连接信息和诊断
- 列出数据库中的表

### `init-railway-db.js`
- 初始化数据库表结构的脚本
- 执行 SQL 创建表语句
- 应用数据库迁移
- 验证关键表是否存在

## 🔐 环境变量配置（可选）

如果您想使用环境变量而不是硬编码配置，可以创建 `.env` 文件：

```env
DB_HOST=trolley.proxy.rlwy.net
DB_USER=root
DB_PASSWORD=KyTdopbyQBNDZkeyeiudAvsxpybXahdu
DB_PORT=37996
DB_NAME=railway
```

然后在项目中使用 `dotenv`：

```javascript
require('dotenv').config();
```

## 🔍 验证配置

### 检查数据库连接

```bash
node test-railway-connection.js
```

### 查看表结构

使用 MySQL 客户端：

```bash
mysql -h trolley.proxy.rlwy.net -u root -p --port 37996 railway
```

或使用可视化工具（如 MySQL Workbench, DBeaver）连接。

## ⚠️ 注意事项

1. **网络连接**
   - 确保您的网络可以访问外网
   - Railway 数据库是公网可访问的（通过指定的域名和端口）

2. **数据安全**
   - 不要将包含密码的配置文件提交到公开的 Git 仓库
   - 建议使用环境变量或加密配置文件

3. **连接限制**
   - Railway 免费计划可能有连接数限制
   - 项目使用连接池管理数据库连接（最大 50 个连接）

4. **数据备份**
   - 定期备份数据库数据
   - Railway 提供自动备份功能（需查看您的计划）

## 🐛 常见问题

### 连接超时
- 检查网络连接
- 确认防火墙没有阻止 37996 端口
- 验证 Railway 服务状态

### 表已存在错误
- 正常情况，初始化脚本会跳过已存在的表
- 如需重建表，请先删除现有表（小心操作！）

### 权限错误
- 确认用户名和密码正确
- 检查数据库用户权限

## 📊 监控和维护

### 检查数据库状态

```sql
-- 查看所有表
SHOW TABLES;

-- 查看表行数
SELECT 
  TABLE_NAME, 
  TABLE_ROWS 
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = 'railway';

-- 查看数据库大小
SELECT 
  table_schema AS 'Database',
  ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS 'Size (MB)'
FROM information_schema.tables
WHERE table_schema = 'railway'
GROUP BY table_schema;
```

## 🎯 下一步

1. ✅ 测试数据库连接
2. ✅ 初始化数据库表
3. ✅ 启动服务器
4. 访问管理后台（如果有的话）
5. 测试 API 端点

---

**创建时间:** 2025-10-29
**更新时间:** 2025-10-29

