# API Documentation

Complete API documentation for the Cursor Server Vercel project. This documentation covers all public API endpoints with examples and usage instructions.

## Table of Contents

- [Authentication](#authentication)
- [Core API Endpoints](#core-api-endpoints)
  - [GET Settings](#get-settings)
  - [Activate CDK](#activate-cdk)
  - [Get Points](#get-points)
  - [Get Code](#get-code)
  - [Get Restore Code](#get-restore-code)
  - [Unbind Device](#unbind-device)
  - [Toggle Magic Free Mode](#toggle-magic-free-mode)
  - [Get Max Config](#get-max-config)
  - [Get Auth](#get-auth)
- [Admin API Endpoints](#admin-api-endpoints)
  - [Admin Login](#admin-login)
  - [Get Keys](#get-keys)
  - [Update Keys](#update-keys)
  - [Get Content](#get-content)
  - [Update Content](#update-content)
  - [CDK Management](#cdk-management)
  - [Database Operations](#database-operations)
  - [Logs Management](#logs-management)
- [Response Format](#response-format)
- [Error Codes](#error-codes)

---

## Authentication

All API requests must include:
1. **Timestamp** - Current timestamp in milliseconds
2. **Signature** - HMAC-SHA256 signature of sorted parameters
3. **Request Body** - JSON payload with required parameters

### Signature Generation

```javascript
import crypto from 'crypto';

function generateSignature(params, hmacKey) {
  // 1. Sort parameters by key name
  const sortedKeys = Object.keys(params).sort();
  
  // 2. Create URLSearchParams
  const urlParams = new URLSearchParams();
  sortedKeys.forEach(key => {
    urlParams.set(key, params[key]);
  });
  
  // 3. Generate HMAC-SHA256 signature
  const signString = urlParams.toString();
  return crypto.createHmac('sha256', hmacKey)
               .update(signString, 'utf8')
               .digest('hex');
}
```

### Example Request

```javascript
const params = {
  cdk: 'MONTHPRO-XXXX-YYYY-ZZZZ',
  timestamp: Date.now(),
  device_code: 'device_123456'
};

const signature = generateSignature(params, HMAC_KEY);
const requestBody = { ...params, sign: signature };

const response = await fetch('https://your-domain.vercel.app/api/activate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(requestBody)
});
```

---

## Core API Endpoints

### GET Settings

Retrieves system settings and configuration.

**Endpoint:** `POST /api/get_settings`

**Request Parameters:**
```json
{
  "timestamp": 1729425600000,
  "device_code": "device_123456",
  "author_id": "author_123",
  "sign": "generated_signature"
}
```

**Response (Encrypted):**
```json
{
  "encrypted": "hex_encrypted_data",
  "iv": "hex_initialization_vector",
  "nonce": "random_nonce_32_chars",
  "timestamp": 1729425600000,
  "sign": "response_signature"
}
```

**Decrypted Response:**
```json
{
  "active_account_pool": "cursor_accounts",
  "buy_url": "https://pay.ldxp.cn/shop/HS67LQ6L",
  "cdk_expiration_prompt": "激活码已过期，请购买激活码",
  "common_problem": "💡重要提示: 为优化使用体验...",
  "cursor_max_enabled": true,
  "magic_free_enabled": true,
  "claude_4_max_support": true
}
```

**Usage Example:**
```javascript
const params = {
  timestamp: Date.now(),
  device_code: 'my_device_123',
  author_id: 'auth_456'
};

params.sign = generateSignature(params, HMAC_KEY);

const response = await fetch('/api/get_settings', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(params)
});

const encrypted = await response.json();
// Decrypt using AES-CBC-256 with WEB_AES_KEY
```

---

### Activate CDK

Activates a CDK (activation code) for a user device.

**Endpoint:** `POST /api/activate`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "version": "1.0.0",
  "timestamp": 1729425600000,
  "device_code": "device_123456",
  "author_id": "author_123",
  "client_hashes": ["hash1", "hash2"],
  "sign": "generated_signature"
}
```

**Response (Encrypted):**
```json
{
  "encrypted": "hex_encrypted_data",
  "iv": "hex_initialization_vector",
  "nonce": "random_nonce_32_chars",
  "timestamp": 1729425600000,
  "sign": "response_signature"
}
```

**Decrypted Response (Success):**
```json
{
  "activatedAt": "2025-10-20 12:00:00",
  "boundDevices": 1,
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "cookies": "[{'name': 'WorkosCursorSessionToken', 'value': 'eyJhbGciOiJIUzI1NiJ9...'}]",
  "user_id": "auth0|user_01K59VNGE1XQYTSNXPQEP66BBV",
  "access_token": "gho_xxxxxxxxxxxxxxxx",
  "refresh_token": "ghr_xxxxxxxxxxxxxxxx",
  "expires_in": 1732104000,
  "scope": "openid profile email offline_access"
}
```

**Error Response:**
```json
{
  "code": 400,
  "message": "激活码已被使用",
  "success": false
}
```

**Usage Example:**
```javascript
const activationParams = {
  cdk: 'MONTHPRO-1234-5678-9012',
  version: '1.0.0',
  timestamp: Date.now(),
  device_code: 'my_device_123',
  author_id: 'auth_456',
  client_hashes: ['abc123', 'def456']
};

activationParams.sign = generateSignature(activationParams, HMAC_KEY);

try {
  const response = await fetch('/api/activate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(activationParams)
  });
  
  const result = await response.json();
  
  if (response.ok) {
    // Decrypt and use activation data
    console.log('Activation successful!');
  } else {
    console.error('Activation failed:', result.message);
  }
} catch (error) {
  console.error('Request error:', error);
}
```

---

### Get Points

Queries the remaining points balance for a CDK.

**Endpoint:** `POST /api/get_points`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "timestamp": 1729425600000,
  "device_code": "device_123456",
  "sign": "generated_signature"
}
```

**Response (Encrypted):**
```json
{
  "encrypted": "hex_encrypted_data",
  "iv": "hex_initialization_vector",
  "nonce": "random_nonce_32_chars",
  "timestamp": 1729425600000,
  "sign": "response_signature"
}
```

**Decrypted Response:**
```json
{
  "nonce": "random_nonce_32_chars",
  "points": 1400,
  "timestamp": 1729425600000
}
```

**Usage Example:**
```javascript
async function checkPoints(cdk, deviceCode) {
  const params = {
    cdk: cdk,
    timestamp: Date.now(),
    device_code: deviceCode
  };
  
  params.sign = generateSignature(params, HMAC_KEY);
  
  const response = await fetch('/api/get_points', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  const encrypted = await response.json();
  const decrypted = decryptResponse(encrypted, WEB_AES_KEY);
  
  console.log(`Remaining points: ${decrypted.points}`);
  return decrypted.points;
}
```

---

### Get Code

Retrieves file hash verification codes.

**Endpoint:** `POST /api/get_code`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "timestamp": 1729425600000,
  "file_hash": "abc123def456",
  "sign": "generated_signature"
}
```

**Response (Encrypted):**
```json
{
  "encrypted": "hex_encrypted_data",
  "iv": "hex_initialization_vector",
  "nonce": "random_nonce_32_chars",
  "timestamp": 1729425600000,
  "sign": "response_signature"
}
```

---

### Get Restore Code

Deactivates the plugin/service.

**Endpoint:** `POST /api/get_restore_code`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "timestamp": 1729425600000,
  "device_code": "device_123456",
  "sign": "generated_signature"
}
```

**Response:**
```json
{
  "status": "success",
  "message": "Plugin deactivated successfully"
}
```

---

### Unbind Device

Unbinds a device from a CDK.

**Endpoint:** `POST /api/unbind_device`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "version": "1.0.0",
  "timestamp": 1729425600000,
  "author_id": "author_123",
  "sign": "generated_signature"
}
```

**Response:**
```json
{
  "status": "success",
  "message": "解绑成功"
}
```

**Usage Example:**
```javascript
async function unbindDevice(cdk, authorId) {
  const params = {
    cdk: cdk,
    version: '1.0.0',
    timestamp: Date.now(),
    author_id: authorId
  };
  
  params.sign = generateSignature(params, HMAC_KEY);
  
  const response = await fetch('/api/unbind_device', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  const result = await response.json();
  return result.status === 'success';
}
```

---

### Toggle Magic Free Mode

Toggles the "Magic Free Mode" (VPN-free mode) for Pro users.

**Endpoint:** `POST /api/toggle_magic_free_mode`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "device_code": "device_123456",
  "enabled": 1,
  "timestamp": 1729425600000,
  "sign": "generated_signature"
}
```

**Response (Enabled):**
```json
{
  "status": "success",
  "message": "免魔法模式已开启，重启Cursor生效！",
  "data": {
    "enabled": 1
  }
}
```

**Response (Disabled):**
```json
{
  "status": "success",
  "message": "免魔法模式已关闭，必须挂魔法才可使用！",
  "data": {
    "enabled": 0
  }
}
```

**Error (No Permission):**
```json
{
  "code": 403,
  "message": "🤖免魔法功能 | 仅对【Pro版】用户开放",
  "success": false
}
```

**Usage Example:**
```javascript
async function toggleMagicFree(cdk, deviceCode, enable) {
  const params = {
    cdk: cdk,
    device_code: deviceCode,
    enabled: enable ? 1 : 0,
    timestamp: Date.now()
  };
  
  params.sign = generateSignature(params, HMAC_KEY);
  
  const response = await fetch('/api/toggle_magic_free_mode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  const result = await response.json();
  console.log(result.message);
  return result.status === 'success';
}
```

---

### Get Max Config

Retrieves CursorMax configuration (for eligible CDK types).

**Endpoint:** `POST /api/get_max_config`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "timestamp": 1729425600000,
  "device_code": "device_123456",
  "sign": "generated_signature"
}
```

**Response (Encrypted):**
```json
{
  "encrypted": "hex_encrypted_data",
  "iv": "hex_initialization_vector",
  "nonce": "random_nonce_32_chars",
  "timestamp": 1729425600000,
  "sign": "response_signature"
}
```

---

### Get Auth

Generates AI conversation authorization token.

**Endpoint:** `POST /api/get_auth`

**Request Parameters:**
```json
{
  "cdk": "MONTHPRO-XXXX-YYYY-ZZZZ",
  "timestamp": 1729425600000,
  "sign": "generated_signature"
}
```

**Response:**
```json
{
  "status": "success",
  "data": {
    "encrypted": "hex_encrypted_data",
    "iv": "hex_initialization_vector",
    "nonce": "random_nonce_32_chars",
    "timestamp": 1729425600000,
    "sign": "response_signature"
  }
}
```

**Decrypted Response:**
```json
{
  "checksum": "c2xud6XCf...",
  "forwarded": "xxxx-0000-4000-xx-xxxxxxxxxxxx",
  "nonce": "random_nonce_32_chars",
  "timestamp": 1729425600000,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**JWT Token Payload:**
```json
{
  "sub": "auth0|user_1729425600000",
  "time": "1729425600",
  "randomness": "abc123-def456",
  "exp": 1729512000,
  "iss": "https://authentication.cursor.sh",
  "scope": "openid profile email offline_access"
}
```

**Usage Example:**
```javascript
async function getAuthToken(cdk) {
  const params = {
    cdk: cdk,
    timestamp: Date.now()
  };
  
  params.sign = generateSignature(params, HMAC_KEY);
  
  const response = await fetch('/api/get_auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  const result = await response.json();
  
  if (result.status === 'success') {
    const decrypted = decryptResponse(result.data, WEB_AES_KEY);
    return decrypted.token;
  }
  
  throw new Error('Failed to get auth token');
}
```

---

## Admin API Endpoints

### Admin Login

Authenticates admin users.

**Endpoint:** `POST /api/admin/login`

**Request:**
```json
{
  "username": "admin",
  "password": "admin123456"
}
```

**Response (Success):**
```json
{
  "success": true,
  "token": "jwt_token_here",
  "message": "登录成功"
}
```

**Response (Failure):**
```json
{
  "success": false,
  "message": "用户名或密码错误"
}
```

---

### Get Keys

Retrieves the current encryption keys (admin only).

**Endpoint:** `GET /api/admin/get-keys`

**Headers:**
```
Authorization: Bearer jwt_token
```

**Response:**
```json
{
  "success": true,
  "keys": {
    "HMAC_KEY": "9c5f66da591ea9f793959ec358abe1c14989d13642dcd92272e9f02a9811993e",
    "WEB_AES_KEY": "bcfd1f8dd31c6917b714b38dbf5c87e533831f1c151320a3b172ad082041b072",
    "NODE_AES_KEY": "b065e8b242c7b887a9e06618e37f7f3b4930f5804ec115d4410017214e04aeff"
  }
}
```

---

### Update Keys

Updates the encryption keys (admin only).

**Endpoint:** `POST /api/admin/update-keys`

**Headers:**
```
Authorization: Bearer jwt_token
```

**Request:**
```json
{
  "keys": {
    "HMAC_KEY": "new_hmac_key_64_chars_hex",
    "WEB_AES_KEY": "new_web_aes_key_64_chars_hex",
    "NODE_AES_KEY": "new_node_aes_key_64_chars_hex"
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "密钥更新成功"
}
```

---

### Get Content

Retrieves current content settings (admin only).

**Endpoint:** `GET /api/admin/get-content`

**Headers:**
```
Authorization: Bearer jwt_token
```

**Response:**
```json
{
  "success": true,
  "content": {
    "common_problem": "💡重要提示...",
    "buy_url": "https://pay.ldxp.cn/shop/HS67LQ6L",
    "cdk_expiration_prompt": "激活码已过期，请购买激活码",
    "maintenance_notice": "",
    "update_announcement": ""
  }
}
```

---

### Update Content

Updates content settings (admin only).

**Endpoint:** `POST /api/admin/update-content`

**Headers:**
```
Authorization: Bearer jwt_token
```

**Request:**
```json
{
  "content": {
    "common_problem": "New message...",
    "buy_url": "https://new-url.com",
    "cdk_expiration_prompt": "New prompt..."
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "内容更新成功"
}
```

---

### CDK Management

#### List CDKs

**Endpoint:** `GET /api/admin/cdks?page=1&limit=20&status=all&type=all`

**Response:**
```json
{
  "success": true,
  "cdks": [
    {
      "cdk_code": "MONTHPRO-1234-5678-9012",
      "cdk_type": "MONTHPRO",
      "status": "unused",
      "created_at": "2025-10-20T12:00:00.000Z",
      "activated_at": null,
      "expires_at": null
    }
  ],
  "total": 150,
  "page": 1,
  "limit": 20
}
```

#### Generate CDK

**Endpoint:** `POST /api/admin/cdks/generate`

**Request:**
```json
{
  "type": "MONTHPRO",
  "count": 10
}
```

**Response:**
```json
{
  "success": true,
  "message": "成功生成 10 个 MONTHPRO 类型的CDK",
  "cdks": [
    "MONTHPRO-XXXX-YYYY-ZZZZ",
    "MONTHPRO-AAAA-BBBB-CCCC"
  ]
}
```

#### Update CDK Status

**Endpoint:** `POST /api/admin/cdks/update`

**Request:**
```json
{
  "cdk_code": "MONTHPRO-1234-5678-9012",
  "status": "disabled"
}
```

**Response:**
```json
{
  "success": true,
  "message": "CDK状态更新成功"
}
```

---

### Database Operations

#### Initialize Database

**Endpoint:** `POST /api/admin/init-database`

**Response:**
```json
{
  "success": true,
  "message": "数据库初始化成功"
}
```

#### Database Status

**Endpoint:** `GET /api/admin/database-status`

**Response:**
```json
{
  "success": true,
  "status": "connected",
  "tables": ["cdks", "user_devices", "points_records"],
  "health": "good"
}
```

---

### Logs Management

#### Get Logs

**Endpoint:** `GET /api/admin/logs?page=1&limit=50`

**Response:**
```json
{
  "success": true,
  "logs": [
    {
      "id": 1,
      "admin_username": "admin",
      "action": "update_keys",
      "details": {},
      "ip_address": "127.0.0.1",
      "created_at": "2025-10-20T12:00:00.000Z"
    }
  ],
  "total": 250
}
```

#### Clear Logs

**Endpoint:** `POST /api/admin/logs/clear`

**Response:**
```json
{
  "success": true,
  "message": "日志清除成功"
}
```

---

## Response Format

### Encrypted Response Structure

All sensitive API responses use AES-CBC-256 encryption:

```json
{
  "encrypted": "hex_encrypted_data",
  "iv": "hex_initialization_vector_32_chars",
  "nonce": "random_nonce_32_chars",
  "timestamp": 1729425600000,
  "sign": "hmac_sha256_signature"
}
```

### Decryption Process

```javascript
import crypto from 'crypto';

function decryptResponse(encryptedResponse, aesKey) {
  const { encrypted, iv, nonce, timestamp, sign } = encryptedResponse;
  
  // 1. Verify signature
  const expectedSign = generateSignature({ encrypted, iv, nonce, timestamp }, HMAC_KEY);
  if (sign !== expectedSign) {
    throw new Error('Invalid signature');
  }
  
  // 2. Decrypt data
  const keyBuffer = Buffer.from(aesKey, 'hex');
  const ivBuffer = Buffer.from(iv, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, ivBuffer);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return JSON.parse(decrypted);
}
```

---

## Error Codes

| Code | Description | Common Causes |
|------|-------------|---------------|
| 400 | Bad Request | Invalid parameters, expired timestamp |
| 403 | Forbidden | Invalid signature, no permission |
| 404 | Not Found | Endpoint doesn't exist |
| 405 | Method Not Allowed | Wrong HTTP method (e.g., GET instead of POST) |
| 500 | Internal Server Error | Database error, server malfunction |

### Common Error Messages

```json
{
  "code": 400,
  "message": "请求时间戳超出允许范围",
  "success": false
}
```

```json
{
  "code": 403,
  "message": "签名验证失败，拒绝访问",
  "success": false
}
```

```json
{
  "code": 403,
  "message": "🤖免魔法功能 | 仅对【Pro版】用户开放",
  "success": false
}
```

---

## CDK Types Reference

| Type | Duration | Accounts | Points | Magic Free | Cursor Max |
|------|----------|----------|--------|------------|------------|
| DAYPRO | 1 day | 5 | 500 | ✅ | ❌ |
| WEEKPRO | 7 days | 35 | 3500 | ✅ | ❌ |
| MONTHPRO | 30 days | 150 | 15000 | ✅ | ✅ |
| QUARTERPRO | 90 days | 450 | 45000 | ✅ | ✅ |
| YEARPRO | 365 days | 1800 | 180000 | ✅ | ✅ |
| DAY | 1 day | 5 | 500 | ❌ | ❌ |
| WEEK | 7 days | 35 | 3500 | ❌ | ❌ |
| MONTH | 30 days | 150 | 15000 | ❌ | ✅ |
| QUARTER | 90 days | 450 | 45000 | ❌ | ✅ |

---

## Rate Limiting

- Maximum concurrent requests: 50
- Timestamp validation window: ±20 seconds
- Signature replay protection: 20 seconds cache

---

## Security Best Practices

1. **Always validate timestamps** - Reject requests outside the 20-second window
2. **Verify signatures** - All requests must have valid HMAC-SHA256 signatures
3. **Use HTTPS** - Never send requests over unencrypted HTTP
4. **Rotate keys regularly** - Update encryption keys periodically
5. **Monitor logs** - Check admin logs for suspicious activity
6. **Limit device bindings** - Maximum 2 devices per CDK
7. **Implement rate limiting** - Prevent abuse and DoS attacks

---

## Support

For technical support and questions:
- 📧 Email: support@example.com
- 💬 GitHub Issues: [Repository Issues](https://github.com/yourusername/cursor-server-vercel/issues)
- 📚 Wiki: [Documentation Wiki](https://github.com/yourusername/cursor-server-vercel/wiki)
