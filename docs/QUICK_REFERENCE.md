# Quick Reference Guide

Fast reference for common operations and code snippets.

## 📑 Table of Contents

- [Common API Requests](#common-api-requests)
- [Signature Generation](#signature-generation)
- [Encryption/Decryption](#encryptiondecryption)
- [Database Queries](#database-queries)
- [CDK Operations](#cdk-operations)
- [Admin Operations](#admin-operations)
- [Error Handling](#error-handling)
- [Environment Variables](#environment-variables)

---

## Common API Requests

### Activate CDK

```javascript
const params = {
  cdk: 'MONTHPRO-1234-5678-9012',
  version: '1.0.0',
  timestamp: Date.now(),
  device_code: 'device_abc123',
  author_id: 'author_456',
  client_hashes: ['hash1', 'hash2']
};

params.sign = SignatureManager.generateSignature(params, HMAC_KEY);

const response = await fetch('/api/activate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(params)
});
```

### Get Points Balance

```javascript
const params = {
  cdk: 'MONTHPRO-1234-5678-9012',
  timestamp: Date.now(),
  device_code: 'device_abc123'
};

params.sign = SignatureManager.generateSignature(params, HMAC_KEY);

const response = await fetch('/api/get_points', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(params)
});
```

### Get System Settings

```javascript
const params = {
  timestamp: Date.now(),
  device_code: 'device_abc123',
  author_id: 'author_456'
};

params.sign = SignatureManager.generateSignature(params, HMAC_KEY);

const response = await fetch('/api/get_settings', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(params)
});
```

### Toggle Magic Free Mode

```javascript
const params = {
  cdk: 'MONTHPRO-1234-5678-9012',
  device_code: 'device_abc123',
  enabled: 1, // 1 = enable, 0 = disable
  timestamp: Date.now()
};

params.sign = SignatureManager.generateSignature(params, HMAC_KEY);

const response = await fetch('/api/toggle_magic_free_mode', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(params)
});
```

---

## Signature Generation

### Generate Request Signature

```javascript
import crypto from 'crypto';

function generateSignature(params, hmacKey) {
  // 1. Sort keys
  const sortedKeys = Object.keys(params).sort();
  
  // 2. Build URLSearchParams
  const urlParams = new URLSearchParams();
  sortedKeys.forEach(key => {
    urlParams.set(key, params[key]);
  });
  
  // 3. Generate HMAC-SHA256
  return crypto.createHmac('sha256', hmacKey)
               .update(urlParams.toString(), 'utf8')
               .digest('hex');
}
```

### Verify Request Signature

```javascript
function verifySignature(req, hmacKey) {
  const { sign, ...params } = req.body;
  const expectedSign = generateSignature(params, hmacKey);
  return sign === expectedSign;
}
```

### Generate Response Signature

```javascript
function generateResponseSignature(encrypted, iv, nonce, timestamp, hmacKey) {
  const signData = { 
    encrypted, 
    iv: iv.toString(), 
    nonce, 
    timestamp: timestamp.toString() 
  };
  return generateSignature(signData, hmacKey);
}
```

---

## Encryption/Decryption

### Encrypt Response (Server)

```javascript
import crypto from 'crypto';

function encryptResponse(data, aesKey) {
  // Generate IV
  const iv = crypto.randomBytes(16);
  
  // Create cipher
  const keyBuffer = Buffer.from(aesKey, 'hex');
  const cipher = crypto.createCipheriv('aes-256-cbc', keyBuffer, iv);
  
  // Encrypt
  let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  return {
    encrypted,
    iv: iv.toString('hex')
  };
}
```

### Decrypt Response (Client)

```javascript
import crypto from 'crypto';

function decryptResponse(encrypted, iv, aesKey) {
  // Prepare buffers
  const keyBuffer = Buffer.from(aesKey, 'hex');
  const ivBuffer = Buffer.from(iv, 'hex');
  
  // Create decipher
  const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, ivBuffer);
  
  // Decrypt
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return JSON.parse(decrypted);
}
```

### Complete Response Creation

```javascript
function createEncryptedResponse(businessData, aesKey, hmacKey) {
  // 1. Encrypt data
  const { encrypted, iv } = encryptResponse(businessData, aesKey);
  
  // 2. Generate nonce
  const nonce = crypto.randomBytes(16).toString('hex');
  
  // 3. Get timestamp
  const timestamp = Date.now();
  
  // 4. Sign response
  const sign = generateResponseSignature(encrypted, iv, nonce, timestamp, hmacKey);
  
  return { encrypted, iv, nonce, timestamp, sign };
}
```

---

## Database Queries

### Insert CDK

```javascript
await DatabaseManager.query(
  'INSERT INTO cdks (cdk_code, cdk_type, status, created_at) VALUES ($1, $2, $3, $4)',
  ['MONTHPRO-1234-5678-9012', 'MONTHPRO', 'UNUSED', new Date()]
);
```

### Query CDK

```javascript
const result = await DatabaseManager.query(
  'SELECT * FROM cdks WHERE cdk_code = $1',
  ['MONTHPRO-1234-5678-9012']
);

const cdk = result.rows[0];
```

### Update CDK Status

```javascript
await DatabaseManager.query(
  'UPDATE cdks SET status = $1, activated_at = $2 WHERE cdk_code = $3',
  ['ACTIVATED', new Date(), 'MONTHPRO-1234-5678-9012']
);
```

### Count Devices

```javascript
const result = await DatabaseManager.query(
  'SELECT COUNT(*) FROM user_devices WHERE cdk_code = $1 AND is_active = true',
  ['MONTHPRO-1234-5678-9012']
);

const deviceCount = parseInt(result.rows[0].count);
```

### Deduct Points

```javascript
const result = await DatabaseManager.query(
  'UPDATE points_records SET points_balance = points_balance - $1 WHERE cdk_code = $2 AND points_balance >= $1 RETURNING points_balance',
  [100, 'MONTHPRO-1234-5678-9012']
);

if (result.rows.length > 0) {
  console.log('New balance:', result.rows[0].points_balance);
}
```

### List CDKs with Pagination

```javascript
const result = await DatabaseManager.query(
  'SELECT * FROM cdks WHERE status = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
  ['UNUSED', 20, 0]
);

const cdks = result.rows;
```

---

## CDK Operations

### Validate CDK Format

```javascript
function validateCDKFormat(cdk) {
  // Format: TYPE-XXXX-XXXX-XXXX
  const pattern = /^(DAYPRO|WEEKPRO|MONTHPRO|QUARTERPRO|YEARPRO|DAY|WEEK|MONTH|QUARTER)-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
  return pattern.test(cdk);
}
```

### Get CDK Type Info

```javascript
function getCDKType(cdk) {
  const prefix = cdk.split('-')[0];
  const types = {
    'DAYPRO': { duration: 1, points: 500, magic_free: true },
    'MONTHPRO': { duration: 30, points: 15000, magic_free: true },
    // ... more types
  };
  return types[prefix] || null;
}
```

### Generate CDK Code

```javascript
function generateCDKCode(type) {
  const randomPart = () => {
    return Math.random().toString(36).substring(2, 6).toUpperCase();
  };
  
  return `${type}-${randomPart()}-${randomPart()}-${randomPart()}`;
}

// Example: MONTHPRO-A3F9-B2E1-C7D4
```

### Check CDK Permission

```javascript
async function checkCDKPermission(cdk, permission) {
  const cdkType = getCDKType(cdk);
  if (!cdkType) return false;
  
  switch (permission) {
    case 'magic_free':
      return cdkType.magic_free;
    case 'cursor_max':
      return cdkType.cursor_max;
    default:
      return false;
  }
}
```

---

## Admin Operations

### Admin Login

```javascript
const response = await fetch('/api/admin/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    username: 'admin',
    password: 'admin123456'
  })
});

const data = await response.json();
if (data.success) {
  localStorage.setItem('admin_token', data.token);
}
```

### Authenticated Admin Request

```javascript
const token = localStorage.getItem('admin_token');

const response = await fetch('/api/admin/get-keys', {
  method: 'GET',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  }
});
```

### Update Encryption Keys

```javascript
const token = localStorage.getItem('admin_token');

await fetch('/api/admin/update-keys', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({
    keys: {
      HMAC_KEY: 'new_key_64_chars...',
      WEB_AES_KEY: 'new_key_64_chars...',
      NODE_AES_KEY: 'new_key_64_chars...'
    }
  })
});
```

### Generate CDKs (Admin)

```javascript
const token = localStorage.getItem('admin_token');

await fetch('/api/admin/cdks/generate', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({
    type: 'MONTHPRO',
    count: 10
  })
});
```

---

## Error Handling

### API Error Handler

```javascript
async function handleAPIRequest(url, options) {
  try {
    const response = await fetch(url, options);
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Request failed');
    }
    
    return await response.json();
  } catch (error) {
    console.error('API Error:', error.message);
    throw error;
  }
}
```

### Validate Timestamp

```javascript
function validateTimestamp(timestamp, offsetMs = 20000) {
  const now = Date.now();
  const diff = Math.abs(now - timestamp);
  
  if (diff > offsetMs) {
    throw new Error('Timestamp out of range');
  }
  
  return true;
}
```

### Database Error Handler

```javascript
async function safeQuery(query, params) {
  try {
    return await DatabaseManager.query(query, params);
  } catch (error) {
    console.error('Database error:', error);
    
    if (error.code === '23505') {
      throw new Error('Duplicate entry');
    } else if (error.code === '23503') {
      throw new Error('Foreign key violation');
    } else {
      throw new Error('Database operation failed');
    }
  }
}
```

### Signature Verification Error

```javascript
function verifyOrThrow(req, hmacKey) {
  const { sign, timestamp, ...params } = req.body;
  
  // Check timestamp
  if (Math.abs(Date.now() - timestamp) > 20000) {
    throw new Error('Timestamp expired');
  }
  
  // Verify signature
  const expectedSign = generateSignature({ timestamp, ...params }, hmacKey);
  if (sign !== expectedSign) {
    throw new Error('Invalid signature');
  }
  
  return true;
}
```

---

## Environment Variables

### Required Variables

```bash
# Encryption Keys (64-char hex)
HMAC_KEY=9c5f66da591ea9f793959ec358abe1c14989d13642dcd92272e9f02a9811993e
WEB_AES_KEY=bcfd1f8dd31c6917b714b38dbf5c87e533831f1c151320a3b172ad082041b072
NODE_AES_KEY=b065e8b242c7b887a9e06618e37f7f3b4930f5804ec115d4410017214e04aeff

# Database
POSTGRES_URL=postgres://user:pass@host:5432/dbname

# Redis Cache
KV_URL=redis://default:pass@host:6379
```

### Load Environment Variables

```javascript
// Next.js automatically loads .env.local
import { CRYPTO_CONFIG } from './lib/constants.js';

console.log(CRYPTO_CONFIG.HMAC_KEY); // From process.env.HMAC_KEY
```

### Validate Environment

```javascript
function validateEnvironment() {
  const required = ['HMAC_KEY', 'WEB_AES_KEY', 'NODE_AES_KEY', 'POSTGRES_URL'];
  
  for (const key of required) {
    if (!process.env[key]) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }
  
  // Validate key format
  const hexRegex = /^[a-fA-F0-9]{64}$/;
  if (!hexRegex.test(process.env.HMAC_KEY)) {
    throw new Error('Invalid HMAC_KEY format');
  }
}
```

---

## Common Patterns

### Complete API Handler

```javascript
import { SignatureManager } from '../../lib/signature.js';
import { NonceManager } from '../../lib/nonce.js';
import { CRYPTO_CONFIG } from '../../lib/constants.js';

export default async function handler(req, res) {
  // 1. Check method
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }
  
  try {
    // 2. Extract and validate parameters
    const { timestamp, ...params } = req.body;
    
    // 3. Validate timestamp
    if (Math.abs(Date.now() - timestamp) > 20000) {
      return res.status(400).json({
        code: 400,
        message: "Timestamp out of range"
      });
    }
    
    // 4. Verify signature
    if (!SignatureManager.verifyRequestSignature(req)) {
      return res.status(403).json({
        code: 403,
        message: "Invalid signature"
      });
    }
    
    // 5. Process business logic
    const result = await processBusinessLogic(params);
    
    // 6. Encrypt and return response
    const encrypted = NonceManager.createResponse(
      result,
      CRYPTO_CONFIG.WEB_AES_KEY,
      CRYPTO_CONFIG.HMAC_KEY
    );
    
    res.json(encrypted);
  } catch (error) {
    res.status(500).json({
      code: 500,
      message: "Internal server error"
    });
  }
}
```

### Complete Client Request

```javascript
async function makeAPIRequest(endpoint, params) {
  // 1. Add timestamp
  params.timestamp = Date.now();
  
  // 2. Generate signature
  params.sign = generateSignature(params, HMAC_KEY);
  
  // 3. Send request
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  // 4. Parse response
  const encrypted = await response.json();
  
  // 5. Verify signature
  const expectedSign = generateResponseSignature(
    encrypted.encrypted,
    encrypted.iv,
    encrypted.nonce,
    encrypted.timestamp,
    HMAC_KEY
  );
  
  if (encrypted.sign !== expectedSign) {
    throw new Error('Invalid response signature');
  }
  
  // 6. Decrypt data
  return decryptResponse(
    encrypted.encrypted,
    encrypted.iv,
    WEB_AES_KEY
  );
}
```

### React Component Pattern

```javascript
import { useState, useEffect } from 'react';
import { apiGet, apiPost } from '../../lib/api-utils';

export default function MyComponent() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  
  useEffect(() => {
    loadData();
  }, []);
  
  const loadData = async () => {
    setLoading(true);
    try {
      const result = await apiGet('/api/endpoint');
      if (result.success) {
        setData(result.data);
      } else {
        setMessage('Error: ' + result.message);
      }
    } catch (error) {
      setMessage('Failed: ' + error.message);
    } finally {
      setLoading(false);
    }
  };
  
  const handleAction = async (params) => {
    try {
      const result = await apiPost('/api/endpoint', params);
      if (result.success) {
        setMessage('Success!');
        loadData();
      }
    } catch (error) {
      setMessage('Error: ' + error.message);
    }
  };
  
  return (
    <div>
      {message && <div className="message">{message}</div>}
      {loading ? (
        <div>Loading...</div>
      ) : (
        <div>{/* Render data */}</div>
      )}
    </div>
  );
}
```

---

## Testing Snippets

### Test Signature Generation

```javascript
const params = {
  cdk: 'TEST-1234-5678-9012',
  timestamp: 1729425600000
};

const signature = generateSignature(params, 'test_key_64_chars...');
console.log('Signature:', signature);

// Verify
const isValid = signature === generateSignature(params, 'test_key_64_chars...');
console.log('Valid:', isValid);
```

### Test Encryption

```javascript
const data = { test: 'Hello World' };
const key = '9c5f66da591ea9f793959ec358abe1c14989d13642dcd92272e9f02a9811993e';

const { encrypted, iv } = encryptResponse(data, key);
console.log('Encrypted:', encrypted);

const decrypted = decryptResponse(encrypted, iv, key);
console.log('Decrypted:', decrypted);
```

### Test Database Connection

```javascript
try {
  const result = await DatabaseManager.query('SELECT NOW()');
  console.log('Database connected:', result.rows[0].now);
} catch (error) {
  console.error('Database error:', error.message);
}
```

---

## Quick Commands

```bash
# Development
npm run dev              # Start dev server
npm run build            # Build for production
npm run start            # Start production server

# Database
npm run db:init          # Initialize database
npm run db:health        # Check database health
npm run db:setup         # Full database setup

# Deployment
npm run deploy:preview   # Deploy to preview
npm run deploy:prod      # Deploy to production

# Vercel
vercel login            # Login to Vercel
vercel link             # Link project
vercel env add          # Add environment variable
```

---

## Status Codes

| Code | Meaning | Action |
|------|---------|--------|
| 200 | Success | Request processed successfully |
| 400 | Bad Request | Check parameters and timestamp |
| 403 | Forbidden | Verify signature and permissions |
| 404 | Not Found | Check endpoint URL |
| 405 | Method Not Allowed | Use correct HTTP method (POST/GET) |
| 500 | Server Error | Check server logs |

---

## Common CDK Types

```javascript
const CDK_TYPES = {
  'DAYPRO':      { duration: 1,   points: 500,    magic_free: true },
  'WEEKPRO':     { duration: 7,   points: 3500,   magic_free: true },
  'MONTHPRO':    { duration: 30,  points: 15000,  magic_free: true },
  'QUARTERPRO':  { duration: 90,  points: 45000,  magic_free: true },
  'YEARPRO':     { duration: 365, points: 180000, magic_free: true },
  'DAY':         { duration: 1,   points: 500,    magic_free: false },
  'WEEK':        { duration: 7,   points: 3500,   magic_free: false },
  'MONTH':       { duration: 30,  points: 15000,  magic_free: false },
  'QUARTER':     { duration: 90,  points: 45000,  magic_free: false }
};
```

---

**For more detailed information, see:**
- [API Documentation](./API_DOCUMENTATION.md)
- [Library Functions](./LIBRARY_FUNCTIONS.md)
- [Components Documentation](./COMPONENTS_DOCUMENTATION.md)
