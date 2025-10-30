# Railway 云端服务器测试总结

**测试时间:** 2025-10-29  
**服务器地址:** https://nity-server-production.up.railway.app  
**测试 CDK:** WEEKPRO-BF71-ABE5-8036  

---

## 🎯 测试结果

### ✅ 成功连接的端点

#### 1. `activate` - CDK激活端点
- **状态:** ✅ 端点功能正常
- **响应:** 成功解密，返回业务逻辑错误
- **错误信息:** "CDK已被其他用户使用"
- **结论:** 端点工作正常，需要使用未激活的CDK测试完整流程

#### 2. `get_points` - 积分查询端点  
- **状态:** ✅ 端点功能正常
- **响应:** 返回加密的成功数据
- **结论:** 端点工作正常，加密/解密机制正确

---

### ⚠️ 需要修复的问题

#### 主要问题：签名验证失败

以下端点都返回 **"Signature mismatch"** 错误：

3. `get_settings` - 系统设置
4. `get_max_config` - CursorMax配置
5. `refresh_auth` - 无感换号
6. `toggle_magic_free_mode` - 免魔法切换
7. `unbind_device` - 解绑设备  
8. `get_code` - 重置插件
9. `get_restore_code` - 停用插件

#### 特殊问题：get_auth 端点

- **错误:** "Missing URL parameters"
- **要求:** `action=(model|beat)&t=timestamp`
- **问题:** 需要使用 URL 参数而不是 POST body

---

## 🔍 问题分析

### 1. CDK 已被使用
```
错误: CDK已被其他用户使用
解决方案: 
  - 生成新的测试 CDK
  - 或者在数据库中重置该 CDK
  - 查询命令: 
    SELECT * FROM users WHERE cdk='WEEKPRO-BF71-ABE5-8036';
    DELETE FROM users WHERE cdk='WEEKPRO-BF71-ABE5-8036';
```

### 2. 签名规则不匹配

**可能原因:**
1. 签名字符串的参数顺序不正确
2. 某些端点需要特殊的签名规则
3. 签名参数的数据类型不匹配

**需要验证的签名规则:**
- `get_settings`: 当前使用 `cdk + timestamp + device_code`
- `get_max_config`: 当前使用 `cdk + device_code + timestamp + version`
- `refresh_auth`: 当前使用 `cdk + timestamp + device_code`
- 等等...

### 3. get_auth 端点问题

**当前实现:**
```javascript
POST /api/get_auth
Body: { cdk, timestamp, action, sign }
```

**服务器要求:**
```
GET/POST /api/get_auth?action=model&t=timestamp
```

需要修改为 URL 参数形式。

---

## 📋 已验证的配置

### ✅ 正确的配置

1. **服务器地址:** `https://nity-server-production.up.railway.app`
2. **API 路径前缀:** `/api/`
3. **HMAC 密钥 (插件端):** `Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1`
4. **AES 密钥 (插件端):** `zj2F9#aU3$vE5nX3@qR7tY4wF2*hA1cR`
5. **签名字段名:** `sign` (不是 `signature`)
6. **加密格式:** Base64编码
7. **AES 密钥使用:** UTF-8字符串直接作为密钥（不做SHA-256哈希）
8. **设备代码格式:** `CI_[64位十六进制字符]`

---

## 🛠️ 下一步行动

### 立即可做的：

1. **生成新的测试CDK**
   ```bash
   # 在管理后台生成新的WEEKPRO类型CDK
   # 或使用数据库直接插入
   ```

2. **修复get_auth端点**
   - 改为使用URL参数
   - 格式: `/api/get_auth?action=model&t=timestamp&cdk=xxx&sign=xxx`

3. **验证签名规则**
   - 查看服务器日志，确认每个端点期望的签名字符串
   - 逐个端点调试签名生成

### 需要数据库操作：

```sql
-- 查看当前CDK使用情况
SELECT * FROM users WHERE cdk='WEEKPRO-BF71-ABE5-8036';
SELECT * FROM generated_cdks WHERE cdk_code='WEEKPRO-BF71-ABE5-8036';

-- 重置CDK（如需测试完整激活流程）
DELETE FROM users WHERE cdk='WEEKPRO-BF71-ABE5-8036';
UPDATE generated_cdks SET is_used=FALSE, used_by=NULL, used_at=NULL 
WHERE cdk_code='WEEKPRO-BF71-ABE5-8036';

-- 或生成新的测试CDK
INSERT INTO generated_cdks (cdk_code, cdk_type, batch_id, batch_name, is_used)
VALUES ('WEEKPRO-TEST-NEW1-2345', 'WEEKPRO', 'test_batch', '测试批次', FALSE);
```

---

## 📊 数据库连接测试

**已完成的测试:**

✅ **Railway 数据库连接** - 成功
- MySQL 版本: 9.4.0
- 数据库: railway
- 表数量: 10 个

**数据库对比:**
- ⚠️ Railway 与本地数据库结构略有差异
- 已提供同步脚本: `sync-to-railway.js`

---

## 💡 建议

1. **优先级1:** 重置或生成新的测试CDK
2. **优先级2:** 修复get_auth端点的请求格式
3. **优先级3:** 逐个调试其他端点的签名规则
4. **优先级4:** 查看Railway服务器日志以获取详细错误信息

---

## 📞 技术支持

如需调试，可以：
1. 查看 Railway 控制台日志
2. 连接数据库查询状态
3. 使用 `test-railway-simple.js` 逐个测试端点
4. 检查 `src/middleware/signatureValidator.js` 确认签名规则

---

**测试脚本:**
- `test-all-railway-endpoints.js` - 完整端点测试
- `test-railway-simple.js` - 单个端点调试
- `test-railway-connection.js` - 数据库连接测试
- `compare-databases.js` - 数据库对比工具
- `sync-to-railway.js` - 数据库同步工具

