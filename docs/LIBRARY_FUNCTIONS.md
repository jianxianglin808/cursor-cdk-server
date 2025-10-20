# Library Functions Documentation

Complete documentation for all utility functions and classes in the `lib/` directory. These functions provide core functionality for encryption, signature verification, CDK management, and database operations.

## Table of Contents

- [Signature Management](#signature-management)
- [Nonce & Encryption](#nonce--encryption)
- [CDK Management](#cdk-management)
- [Database Operations](#database-operations)
- [API Utilities](#api-utilities)
- [Constants & Configuration](#constants--configuration)

---

## Signature Management

**File:** `lib/signature.js`

The `SignatureManager` class provides HMAC-SHA256 signature generation and verification for API requests and responses.

### Class: SignatureManager

#### generateSignature(params, hmacKey)

Generates HMAC-SHA256 signature for given parameters.

**Parameters:**
- `params` (Object) - Key-value pairs to sign
- `hmacKey` (String) - HMAC key (default: from CRYPTO_CONFIG)

**Returns:** `String` - Hex-encoded signature

**Algorithm:**
1. Sort parameter keys alphabetically
2. Create URLSearchParams from sorted keys
3. Generate HMAC-SHA256 signature

**Example:**
```javascript
import { SignatureManager } from './lib/signature.js';

const params = {
  cdk: 'MONTHPRO-1234-5678-9012',
  timestamp: Date.now(),
  device_code: 'device_123'
};

const signature = SignatureManager.generateSignature(params);
console.log(signature); // 'abc123def456...'
```

**Implementation Details:**
```javascript
static generateSignature(params, hmacKey = CRYPTO_CONFIG.HMAC_KEY) {
  // Sort keys alphabetically
  const sortedKeys = Object.keys(params).sort();
  
  // Build URLSearchParams
  const urlParams = new URLSearchParams();
  sortedKeys.forEach(key => {
    urlParams.set(key, params[key]);
  });
  const signString = urlParams.toString();
  
  // Generate HMAC-SHA256
  return crypto.createHmac('sha256', hmacKey)
               .update(signString, 'utf8')
               .digest('hex');
}
```

---

#### verifyRequestSignature(req)

Verifies the signature of an incoming request.

**Parameters:**
- `req` (Object) - Express request object with `body` containing parameters and `sign`

**Returns:** `Boolean` - `true` if signature is valid, `false` otherwise

**Example:**
```javascript
export default async function handler(req, res) {
  if (!SignatureManager.verifyRequestSignature(req)) {
    return res.status(403).json({
      code: 403,
      message: "签名验证失败，拒绝访问",
      success: false
    });
  }
  
  // Process request...
}
```

**Implementation:**
```javascript
static verifyRequestSignature(req) {
  const { sign, ...params } = req.body;
  const expectedSign = this.generateSignature(params);
  return sign === expectedSign;
}
```

---

#### generateResponseSignature(encrypted, iv, nonce, timestamp)

Generates signature for encrypted response.

**Parameters:**
- `encrypted` (String) - Hex-encoded encrypted data
- `iv` (String) - Initialization vector as string
- `nonce` (String) - Random nonce string
- `timestamp` (Number) - Timestamp in milliseconds

**Returns:** `String` - Response signature

**Example:**
```javascript
const signature = SignatureManager.generateResponseSignature(
  'abc123...',  // encrypted data
  'def456...',  // IV
  'xyz789...',  // nonce
  Date.now()    // timestamp
);
```

---

## Nonce & Encryption

**File:** `lib/nonce.js`

The `NonceManager` class handles nonce generation and response encryption using AES-CBC-256.

### Class: NonceManager

#### generateNonce()

Generates a random 32-character hex nonce.

**Returns:** `String` - 32-character hex string

**Example:**
```javascript
import { NonceManager } from './lib/nonce.js';

const nonce = NonceManager.generateNonce();
console.log(nonce); // '4a3f8b2c1d9e7f6a5b4c3d2e1f0a9b8c'
console.log(nonce.length); // 32
```

**Implementation:**
```javascript
static generateNonce() {
  return crypto.randomBytes(16).toString('hex');
}
```

---

#### createResponse(businessData, aesKey, hmacKey)

Creates an encrypted response with signature verification.

**Parameters:**
- `businessData` (Object) - Data to encrypt
- `aesKey` (String) - AES-256 key (64-char hex)
- `hmacKey` (String) - HMAC key for signature

**Returns:** `Object` - Encrypted response structure

**Response Structure:**
```javascript
{
  encrypted: String,   // Hex-encoded encrypted data
  iv: String,          // Hex-encoded IV (32 chars)
  nonce: String,       // Random nonce (32 chars)
  timestamp: Number,   // Current timestamp
  sign: String         // HMAC signature
}
```

**Example:**
```javascript
import { NonceManager } from './lib/nonce.js';
import { CRYPTO_CONFIG } from './lib/constants.js';

const businessData = {
  user_id: 'auth0|user_123',
  points: 1400,
  status: 'active'
};

const encryptedResponse = NonceManager.createResponse(
  businessData,
  CRYPTO_CONFIG.WEB_AES_KEY,
  CRYPTO_CONFIG.HMAC_KEY
);

console.log(encryptedResponse);
// {
//   encrypted: 'abc123...',
//   iv: 'def456...',
//   nonce: 'xyz789...',
//   timestamp: 1729425600000,
//   sign: 'signature...'
// }
```

**Decryption (Client-Side):**
```javascript
function decryptResponse(response, aesKey) {
  const { encrypted, iv, sign, nonce, timestamp } = response;
  
  // 1. Verify signature
  const expectedSign = generateSignature({ 
    encrypted, 
    iv, 
    nonce, 
    timestamp: timestamp.toString() 
  });
  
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

**Implementation Details:**
```javascript
static createResponse(businessData, aesKey, hmacKey) {
  // 1. AES-CBC-256 encryption
  const iv = crypto.randomBytes(16);
  const keyBuffer = Buffer.from(aesKey, 'hex');
  const cipher = crypto.createCipheriv('aes-256-cbc', keyBuffer, iv);
  let encrypted = cipher.update(JSON.stringify(businessData), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  // 2. Generate nonce and timestamp
  const nonce = this.generateNonce();
  const timestamp = Date.now();
  
  // 3. Calculate signature
  const sign = SignatureManager.generateResponseSignature(
    encrypted, 
    iv.toString('hex'), 
    nonce, 
    timestamp
  );
  
  // 4. Return complete response
  return { encrypted, iv: iv.toString('hex'), nonce, timestamp, sign };
}
```

---

## CDK Management

**File:** `lib/cdk-manager.js`

The `CDKManager` class handles CDK activation, validation, and points management.

### Class: CDKManager

#### activateCDK(options)

Activates a CDK and binds it to a device.

**Parameters:**
- `options` (Object):
  - `cdk` (String) - CDK code
  - `device_code` (String) - Device identifier
  - `author_id` (String) - Author/user identifier
  - `version` (String) - Client version
  - `client_hashes` (Array) - Client file hashes

**Returns:** `Promise<Object>` - Activation result

**Success Response:**
```javascript
{
  success: true,
  message: "激活成功",
  data: {
    cdk_code: String,
    status: "ACTIVATED",
    activated_at: Date,
    expires_at: Date,
    user_id: String,
    device_code: String,
    activation_data: Object
  }
}
```

**Error Response:**
```javascript
{
  success: false,
  message: "Error message"
}
```

**Example:**
```javascript
import { CDKManager } from './lib/cdk-manager.js';

const result = await CDKManager.activateCDK({
  cdk: 'MONTHPRO-1234-5678-9012',
  device_code: 'device_abc123',
  author_id: 'author_456',
  version: '1.0.0',
  client_hashes: ['hash1', 'hash2']
});

if (result.success) {
  console.log('Activation successful!');
  console.log('Expires at:', result.data.expires_at);
} else {
  console.error('Activation failed:', result.message);
}
```

**Process Flow:**
1. Validate CDK format and type
2. Check if CDK is already used
3. Check device binding limit (max 2 devices)
4. Insert activation record into database
5. Record device binding
6. Initialize points balance
7. Return activation data

**Error Messages:**
- "激活码格式错误" - Invalid CDK format
- "激活码已被使用" - CDK already activated
- "设备绑定数量已达上限(2台)" - Device limit reached

---

#### getCDKType(cdk)

Gets CDK type information from CDK code.

**Parameters:**
- `cdk` (String) - CDK code (e.g., "MONTHPRO-1234-5678-9012")

**Returns:** `Object|null` - CDK type info or null if invalid

**Response Structure:**
```javascript
{
  name: String,        // Type name (e.g., "MONTHPRO")
  duration: Number,    // Days valid
  accounts: Number,    // Number of accounts
  points: Number,      // Initial points
  magic_free: Boolean, // Supports VPN-free mode
  cursor_max: Boolean  // Supports CursorMax
}
```

**Example:**
```javascript
const cdkType = CDKManager.getCDKType('MONTHPRO-1234-5678-9012');
console.log(cdkType);
// {
//   name: 'MONTHPRO',
//   duration: 30,
//   accounts: 150,
//   points: 15000,
//   magic_free: true,
//   cursor_max: true
// }

const invalidType = CDKManager.getCDKType('INVALID-1234');
console.log(invalidType); // null
```

**Implementation:**
```javascript
static getCDKType(cdk) {
  const cdkPrefix = cdk.split('-')[0];
  const cdkConfig = BUSINESS_CONFIG.CDK_TYPES[cdkPrefix];
  return cdkConfig ? { name: cdkPrefix, ...cdkConfig } : null;
}
```

---

#### checkCDKPermission(cdk, permission)

Checks if a CDK has a specific permission.

**Parameters:**
- `cdk` (String) - CDK code
- `permission` (String) - Permission to check ("magic_free" or "cursor_max")

**Returns:** `Promise<Boolean>` - `true` if CDK has permission

**Example:**
```javascript
const hasMagicFree = await CDKManager.checkCDKPermission(
  'MONTHPRO-1234-5678-9012',
  'magic_free'
);
console.log(hasMagicFree); // true (MONTHPRO supports magic_free)

const hasCursorMax = await CDKManager.checkCDKPermission(
  'DAYPRO-1234-5678-9012',
  'cursor_max'
);
console.log(hasCursorMax); // false (DAYPRO doesn't support cursor_max)
```

**Supported Permissions:**
- `magic_free` - VPN-free mode (Pro versions only)
- `cursor_max` - CursorMax features (MONTH+ types)

---

#### consumePoints(cdk, operation)

Consumes points for an operation.

**Parameters:**
- `cdk` (String) - CDK code
- `operation` (String) - Operation type ("ai_chat" or "account_switch")

**Returns:** `Promise<Object>` - Consumption result

**Success Response:**
```javascript
{
  success: true,
  remaining: Number  // Remaining points balance
}
```

**Error Response:**
```javascript
{
  success: false,
  message: String
}
```

**Example:**
```javascript
// AI chat doesn't consume points
const chatResult = await CDKManager.consumePoints(
  'MONTHPRO-1234-5678-9012',
  'ai_chat'
);
console.log(chatResult); // { success: true, remaining: null }

// Account switching consumes 100 points
const switchResult = await CDKManager.consumePoints(
  'MONTHPRO-1234-5678-9012',
  'account_switch'
);
console.log(switchResult); // { success: true, remaining: 14900 }

// Insufficient points
const failResult = await CDKManager.consumePoints(
  'MONTHPRO-LOW-POINTS-CDK',
  'account_switch'
);
console.log(failResult); // { success: false, message: "积分不足" }
```

**Points Consumption Rules:**
```javascript
{
  'ai_chat': 0,           // Free
  'account_switch': 100   // 100 points per switch
}
```

---

## Database Operations

**File:** `lib/database.js`

The `DatabaseManager` class provides database query and caching operations.

### Class: DatabaseManager

#### query(text, params)

Executes a PostgreSQL query.

**Parameters:**
- `text` (String) - SQL query with $1, $2, etc. placeholders
- `params` (Array) - Query parameters

**Returns:** `Promise<Object>` - Query result

**Example:**
```javascript
import { DatabaseManager } from './lib/database.js';

// SELECT query
const result = await DatabaseManager.query(
  'SELECT * FROM cdks WHERE cdk_code = $1',
  ['MONTHPRO-1234-5678-9012']
);
console.log(result.rows[0]);

// INSERT query
await DatabaseManager.query(
  'INSERT INTO cdks (cdk_code, cdk_type, status) VALUES ($1, $2, $3)',
  ['MONTHPRO-1234-5678-9012', 'MONTHPRO', 'ACTIVATED']
);

// UPDATE query
const updateResult = await DatabaseManager.query(
  'UPDATE points_records SET points_balance = points_balance - $1 WHERE cdk_code = $2 RETURNING points_balance',
  [100, 'MONTHPRO-1234-5678-9012']
);
console.log('New balance:', updateResult.rows[0].points_balance);

// COUNT query
const countResult = await DatabaseManager.query(
  'SELECT COUNT(*) FROM user_devices WHERE cdk_code = $1',
  ['MONTHPRO-1234-5678-9012']
);
console.log('Device count:', countResult.rows[0].count);
```

**Error Handling:**
```javascript
try {
  const result = await DatabaseManager.query(
    'SELECT * FROM cdks WHERE id = $1',
    [123]
  );
} catch (error) {
  console.error('Database error:', error.message);
  // Handle error appropriately
}
```

---

#### setCache(key, value, ttl)

Stores a value in Redis cache.

**Parameters:**
- `key` (String) - Cache key
- `value` (Any) - Value to cache (will be JSON stringified)
- `ttl` (Number) - Time to live in seconds (default: 3600)

**Returns:** `Promise<void>`

**Example:**
```javascript
// Cache user data for 1 hour
await DatabaseManager.setCache('user:123', {
  id: 123,
  name: 'John Doe',
  points: 1400
}, 3600);

// Cache CDK info for 30 minutes
await DatabaseManager.setCache('cdk:MONTHPRO-1234', {
  type: 'MONTHPRO',
  status: 'active'
}, 1800);
```

---

#### getCache(key)

Retrieves a value from Redis cache.

**Parameters:**
- `key` (String) - Cache key

**Returns:** `Promise<Any|null>` - Cached value or null if not found

**Example:**
```javascript
const userData = await DatabaseManager.getCache('user:123');
if (userData) {
  console.log('Cache hit:', userData);
} else {
  console.log('Cache miss, querying database...');
  // Query database and cache result
}
```

**Complete Caching Pattern:**
```javascript
async function getUserData(userId) {
  const cacheKey = `user:${userId}`;
  
  // Try cache first
  let userData = await DatabaseManager.getCache(cacheKey);
  
  if (!userData) {
    // Cache miss - query database
    const result = await DatabaseManager.query(
      'SELECT * FROM users WHERE id = $1',
      [userId]
    );
    userData = result.rows[0];
    
    // Cache for future requests
    await DatabaseManager.setCache(cacheKey, userData, 3600);
  }
  
  return userData;
}
```

---

#### checkSignatureReplay(signature)

Checks and prevents signature replay attacks.

**Parameters:**
- `signature` (String) - Request signature

**Returns:** `Promise<Boolean>` - `true` if signature was already used (replay detected)

**Example:**
```javascript
const signature = req.body.sign;

if (await DatabaseManager.checkSignatureReplay(signature)) {
  return res.status(403).json({
    code: 403,
    message: "重放攻击检测到",
    success: false
  });
}

// Process request...
```

**Implementation:**
- Stores signature in Redis for 20 seconds
- If signature exists, it's a replay attack
- If signature doesn't exist, stores it and allows request

**Usage in API Handler:**
```javascript
export default async function handler(req, res) {
  const { sign, ...params } = req.body;
  
  // Verify signature
  const expectedSign = SignatureManager.generateSignature(params);
  if (sign !== expectedSign) {
    return res.status(403).json({ message: "Invalid signature" });
  }
  
  // Check replay
  if (await DatabaseManager.checkSignatureReplay(sign)) {
    return res.status(403).json({ message: "Replay detected" });
  }
  
  // Process request...
}
```

---

#### initDatabase()

Initializes the database schema.

**Returns:** `Promise<Object>` - Initialization result

**Example:**
```javascript
const result = await DatabaseManager.initDatabase();
if (result.success) {
  console.log('Database initialized successfully');
} else {
  console.error('Initialization failed:', result.message);
}
```

**Created Tables:**
- `cdks` - CDK activation records
- `user_devices` - Device bindings
- `points_records` - Points balances
- `content_settings` - Admin content settings
- `admin_logs` - Admin operation logs

---

## API Utilities

**File:** `lib/api-utils.js`

Utility functions for making authenticated API requests.

### safeJsonParse(response)

Safely parses JSON response with error handling.

**Parameters:**
- `response` (Response) - Fetch API response object

**Returns:** `Promise<Object>` - Parsed JSON data

**Throws:** Error if response is not valid JSON

**Example:**
```javascript
import { safeJsonParse } from './lib/api-utils.js';

const response = await fetch('/api/some-endpoint');
try {
  const data = await safeJsonParse(response);
  console.log(data);
} catch (error) {
  console.error('Failed to parse:', error.message);
}
```

---

### authenticatedRequest(url, options)

Makes an authenticated API request with JWT token.

**Parameters:**
- `url` (String) - Request URL
- `options` (Object) - Fetch options

**Returns:** `Promise<Object>` - Parsed response

**Example:**
```javascript
import { authenticatedRequest } from './lib/api-utils.js';

const data = await authenticatedRequest('/api/admin/cdks', {
  method: 'GET'
});
console.log(data.cdks);
```

---

### apiGet(url)

Convenience method for GET requests.

**Example:**
```javascript
import { apiGet } from './lib/api-utils.js';

const keys = await apiGet('/api/admin/get-keys');
console.log(keys);
```

---

### apiPost(url, data)

Convenience method for POST requests.

**Example:**
```javascript
import { apiPost } from './lib/api-utils.js';

const result = await apiPost('/api/admin/update-keys', {
  keys: {
    HMAC_KEY: 'new_key...',
    WEB_AES_KEY: 'new_key...',
    NODE_AES_KEY: 'new_key...'
  }
});
```

---

### apiPut(url, data)

Convenience method for PUT requests.

**Example:**
```javascript
import { apiPut } from './lib/api-utils.js';

await apiPut('/api/admin/cdks/update', {
  cdk_code: 'MONTHPRO-1234',
  status: 'disabled'
});
```

---

### apiDelete(url)

Convenience method for DELETE requests.

**Example:**
```javascript
import { apiDelete } from './lib/api-utils.js';

await apiDelete('/api/admin/logs/clear');
```

---

## Constants & Configuration

**File:** `lib/constants.js`

Configuration constants for the application.

### CRYPTO_CONFIG

Encryption keys configuration.

```javascript
export const CRYPTO_CONFIG = {
  // HMAC signature key (all endpoints)
  HMAC_KEY: process.env.HMAC_KEY || "default_hmac_key_64_chars...",
  
  // Web Crypto AES decryption key (frontend)
  WEB_AES_KEY: process.env.WEB_AES_KEY || "default_web_aes_key_64_chars...",
  
  // Node.js AES encryption key (backend)
  NODE_AES_KEY: process.env.NODE_AES_KEY || "default_node_aes_key_64_chars..."
};
```

**Usage:**
```javascript
import { CRYPTO_CONFIG } from './lib/constants.js';

const signature = generateSignature(params, CRYPTO_CONFIG.HMAC_KEY);
const encrypted = encryptData(data, CRYPTO_CONFIG.WEB_AES_KEY);
```

---

### BUSINESS_CONFIG

Business logic configuration.

```javascript
export const BUSINESS_CONFIG = {
  TIMESTAMP_OFFSET: 20000,  // 20 seconds
  MAX_CONCURRENT: 50,       // Max concurrent requests
  
  CDK_TYPES: {
    'DAYPRO': { 
      duration: 1, 
      accounts: 5, 
      points: 500, 
      magic_free: true, 
      cursor_max: false 
    },
    'MONTHPRO': { 
      duration: 30, 
      accounts: 150, 
      points: 15000, 
      magic_free: true, 
      cursor_max: true 
    },
    // ... more types
  },
  
  POINTS_CONSUMPTION: {
    'ai_chat': 0,           // AI chat is free
    'account_switch': 100   // 100 points per switch
  }
};
```

**Usage:**
```javascript
import { BUSINESS_CONFIG } from './lib/constants.js';

// Check timestamp validity
const isValid = Math.abs(Date.now() - timestamp) < BUSINESS_CONFIG.TIMESTAMP_OFFSET;

// Get CDK type info
const cdkType = BUSINESS_CONFIG.CDK_TYPES['MONTHPRO'];

// Get points consumption
const pointsCost = BUSINESS_CONFIG.POINTS_CONSUMPTION['account_switch'];
```

---

## Complete Usage Examples

### Full API Request Flow

```javascript
import { SignatureManager } from './lib/signature.js';
import { NonceManager } from './lib/nonce.js';
import { CRYPTO_CONFIG } from './lib/constants.js';

// 1. Prepare request
const params = {
  cdk: 'MONTHPRO-1234-5678-9012',
  timestamp: Date.now(),
  device_code: 'device_abc123'
};

// 2. Sign request
params.sign = SignatureManager.generateSignature(
  params,
  CRYPTO_CONFIG.HMAC_KEY
);

// 3. Send request
const response = await fetch('/api/get_points', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(params)
});

// 4. Parse encrypted response
const encrypted = await response.json();

// 5. Decrypt response
const decrypted = decryptResponse(encrypted, CRYPTO_CONFIG.WEB_AES_KEY);
console.log('Points:', decrypted.points);
```

### CDK Activation with Error Handling

```javascript
import { CDKManager } from './lib/cdk-manager.js';

async function activateCDKWithErrorHandling(cdk, deviceCode, authorId) {
  try {
    const result = await CDKManager.activateCDK({
      cdk,
      device_code: deviceCode,
      author_id: authorId,
      version: '1.0.0',
      client_hashes: []
    });
    
    if (!result.success) {
      // Handle business logic errors
      switch (result.message) {
        case "激活码格式错误":
          console.error('Invalid CDK format');
          break;
        case "激活码已被使用":
          console.error('CDK already used');
          break;
        case "设备绑定数量已达上限(2台)":
          console.error('Device limit reached');
          break;
        default:
          console.error('Activation failed:', result.message);
      }
      return null;
    }
    
    return result.data;
  } catch (error) {
    // Handle system errors
    console.error('System error:', error);
    return null;
  }
}
```

### Database with Caching Pattern

```javascript
import { DatabaseManager } from './lib/database.js';

async function getCDKWithCache(cdkCode) {
  const cacheKey = `cdk:${cdkCode}`;
  
  // Try cache
  let cdkData = await DatabaseManager.getCache(cacheKey);
  
  if (!cdkData) {
    // Query database
    const result = await DatabaseManager.query(
      'SELECT * FROM cdks WHERE cdk_code = $1',
      [cdkCode]
    );
    
    if (result.rows.length === 0) {
      return null;
    }
    
    cdkData = result.rows[0];
    
    // Cache for 1 hour
    await DatabaseManager.setCache(cacheKey, cdkData, 3600);
  }
  
  return cdkData;
}
```

---

## Best Practices

1. **Always validate inputs** before processing
2. **Use constants** instead of magic numbers
3. **Handle errors gracefully** with try-catch
4. **Cache frequently accessed data** with appropriate TTL
5. **Verify signatures** for all sensitive operations
6. **Check timestamp validity** to prevent replay attacks
7. **Use parameterized queries** to prevent SQL injection
8. **Log important operations** for audit trails
9. **Encrypt sensitive data** before transmission
10. **Regularly rotate keys** for enhanced security

---

## Performance Tips

1. **Batch database queries** when possible
2. **Use Redis caching** for frequently accessed data
3. **Set appropriate cache TTL** based on data volatility
4. **Minimize signature verifications** by caching results
5. **Use connection pooling** for database connections
6. **Implement rate limiting** to prevent abuse
7. **Monitor query performance** and add indexes as needed

---

## Security Considerations

1. **Never log sensitive data** (keys, passwords, tokens)
2. **Always use HTTPS** for API communications
3. **Validate all user inputs** before processing
4. **Implement rate limiting** on sensitive endpoints
5. **Use prepared statements** for database queries
6. **Rotate encryption keys** periodically
7. **Monitor for suspicious activity** via logs
8. **Implement proper error handling** without exposing system details
9. **Use environment variables** for sensitive configuration
10. **Keep dependencies updated** to patch security vulnerabilities
