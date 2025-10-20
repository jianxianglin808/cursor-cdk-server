# Cursor Server Vercel - Complete Documentation

Welcome to the comprehensive documentation for the Cursor Server Vercel project. This documentation covers all APIs, functions, components, and usage examples.

## 📚 Documentation Index

### Core Documentation

1. **[API Documentation](./API_DOCUMENTATION.md)** - Complete API reference
   - All public API endpoints with examples
   - Request/response formats
   - Authentication and security
   - Error handling
   - CDK types and permissions

2. **[Library Functions](./LIBRARY_FUNCTIONS.md)** - Utility functions reference
   - Signature management and verification
   - Encryption and nonce generation
   - CDK management and activation
   - Database operations and caching
   - API utilities

3. **[Components Documentation](./COMPONENTS_DOCUMENTATION.md)** - React components guide
   - CDKManager component
   - KeysManager component
   - ContentEditor component
   - LogsViewer component
   - Usage examples and styling

### Quick Links

- 🏠 [Main README](../README.md) - Project overview
- 🚀 [Deployment Guide](../DEPLOYMENT_READY.md) - Deployment instructions
- 🗄️ [Database Setup](../DATABASE_SETUP_GUIDE.md) - Database configuration
- 🔐 [GitHub Secrets](../GITHUB_SECRETS_SETUP.md) - Security setup

---

## 🎯 Quick Start Guide

### For API Developers

If you're building a client that integrates with this server:

1. **Read the [API Documentation](./API_DOCUMENTATION.md)** first
2. Understand the signature generation process
3. Implement encryption/decryption for responses
4. Test with the provided examples
5. Review error handling patterns

**Quick Example:**
```javascript
import { SignatureManager } from './lib/signature.js';
import { CRYPTO_CONFIG } from './lib/constants.js';

// Generate signature for request
const params = {
  cdk: 'MONTHPRO-1234-5678-9012',
  timestamp: Date.now(),
  device_code: 'my_device'
};

params.sign = SignatureManager.generateSignature(params, CRYPTO_CONFIG.HMAC_KEY);

// Make API request
const response = await fetch('/api/activate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(params)
});
```

### For Backend Developers

If you're extending or maintaining the server:

1. **Read the [Library Functions](./LIBRARY_FUNCTIONS.md)** documentation
2. Understand the database schema and operations
3. Review the CDK management system
4. Study the encryption implementation
5. Follow security best practices

**Quick Example:**
```javascript
import { CDKManager } from './lib/cdk-manager.js';

// Activate a CDK
const result = await CDKManager.activateCDK({
  cdk: 'MONTHPRO-1234-5678-9012',
  device_code: 'device_abc',
  author_id: 'author_456',
  version: '1.0.0',
  client_hashes: []
});

if (result.success) {
  console.log('Activation successful!');
}
```

### For Frontend Developers

If you're working on the admin dashboard:

1. **Read the [Components Documentation](./COMPONENTS_DOCUMENTATION.md)**
2. Understand the component architecture
3. Review the styling guidelines
4. Study the API utility functions
5. Implement proper error handling

**Quick Example:**
```javascript
import CDKManager from '../components/admin/CDKManager';
import KeysManager from '../components/admin/KeysManager';

export default function AdminDashboard() {
  return (
    <div>
      <CDKManager />
      <KeysManager />
    </div>
  );
}
```

---

## 🔑 Key Concepts

### Three-Key Cryptographic System

The system uses three separate keys for different purposes:

1. **HMAC_KEY** - Request/response signature verification
   - Prevents tampering with requests
   - Validates response integrity
   - Used for JWT token signing

2. **WEB_AES_KEY** - Frontend response decryption
   - AES-CBC-256 encryption
   - Used by client to decrypt server responses
   - 64-character hex string (32 bytes)

3. **NODE_AES_KEY** - Backend data encryption
   - AES-CTR-256 encryption
   - Used for internal data encryption
   - 64-character hex string (32 bytes)

### CDK Types

Nine types of CDKs with different features:

| Type | Pro? | Duration | Points | Magic Free | Cursor Max |
|------|------|----------|--------|------------|------------|
| DAYPRO | ✅ | 1 day | 500 | ✅ | ❌ |
| WEEKPRO | ✅ | 7 days | 3,500 | ✅ | ❌ |
| MONTHPRO | ✅ | 30 days | 15,000 | ✅ | ✅ |
| QUARTERPRO | ✅ | 90 days | 45,000 | ✅ | ✅ |
| YEARPRO | ✅ | 365 days | 180,000 | ✅ | ✅ |
| DAY | ❌ | 1 day | 500 | ❌ | ❌ |
| WEEK | ❌ | 7 days | 3,500 | ❌ | ❌ |
| MONTH | ❌ | 30 days | 15,000 | ❌ | ✅ |
| QUARTER | ❌ | 90 days | 45,000 | ❌ | ✅ |

### Request Flow

```
Client Request
    ↓
1. Generate Timestamp
    ↓
2. Sign Parameters (HMAC-SHA256)
    ↓
3. Send to Server
    ↓
4. Server Validates Timestamp (±20s)
    ↓
5. Server Verifies Signature
    ↓
6. Process Business Logic
    ↓
7. Encrypt Response (AES-CBC-256)
    ↓
8. Sign Response (HMAC-SHA256)
    ↓
9. Return to Client
    ↓
10. Client Verifies Signature
    ↓
11. Client Decrypts Response
```

---

## 📖 Documentation Structure

### API Documentation

Contains detailed information about:
- Authentication mechanisms
- All 9 core API endpoints
- Admin API endpoints
- Request/response formats
- Error codes and handling
- Security best practices

**Best for:** API consumers, client developers, integration partners

### Library Functions

Documents all utility functions:
- SignatureManager class
- NonceManager class
- CDKManager class
- DatabaseManager class
- API utilities
- Configuration constants

**Best for:** Backend developers, contributors, code reviewers

### Components Documentation

Covers React components:
- CDKManager - CDK list and generation
- KeysManager - Encryption key management
- ContentEditor - Content editing interface
- LogsViewer - Admin operation logs
- Styling guidelines
- Usage examples

**Best for:** Frontend developers, UI/UX designers, component users

---

## 🛠️ Development Workflow

### Setting Up Development Environment

1. **Clone Repository**
   ```bash
   git clone https://github.com/yourusername/cursor-server-vercel.git
   cd cursor-server-vercel
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Configure Environment**
   ```bash
   cp env.example .env.local
   # Edit .env.local with your keys and database URLs
   ```

4. **Initialize Database**
   ```bash
   npm run db:init
   ```

5. **Start Development Server**
   ```bash
   npm run dev
   ```

### Testing Your Changes

1. **Read relevant documentation**
   - API docs for API changes
   - Library docs for backend logic
   - Components docs for UI changes

2. **Write unit tests**
   ```bash
   npm test
   ```

3. **Test API endpoints**
   ```bash
   # Use the examples in API_DOCUMENTATION.md
   ```

4. **Test in browser**
   ```
   Visit http://localhost:3000/admin
   ```

---

## 🔐 Security Guidelines

### API Security

1. **Always validate signatures** before processing requests
2. **Check timestamp** to prevent replay attacks (±20 seconds)
3. **Use HTTPS** in production
4. **Rate limit** sensitive endpoints
5. **Log suspicious activity**

### Key Management

1. **Rotate keys regularly** (every 90 days minimum)
2. **Store keys in environment variables** (never in code)
3. **Backup keys securely** before rotation
4. **Use different keys** for dev/staging/production
5. **Validate key format** (64-char hex)

### Database Security

1. **Use parameterized queries** to prevent SQL injection
2. **Limit database permissions** (principle of least privilege)
3. **Encrypt sensitive data** at rest
4. **Regular backups** with encryption
5. **Monitor database access** logs

### Admin Dashboard

1. **JWT authentication** for all admin routes
2. **Strong password policy** (minimum 12 characters)
3. **Session timeout** (30 minutes idle)
4. **Log all admin actions** for audit trail
5. **Two-factor authentication** (recommended)

---

## 📊 Database Schema

### Tables Overview

```sql
-- CDK activation records
CREATE TABLE cdks (
    id SERIAL PRIMARY KEY,
    cdk_code VARCHAR(50) UNIQUE NOT NULL,
    cdk_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'UNUSED',
    created_at TIMESTAMP DEFAULT NOW(),
    activated_at TIMESTAMP NULL,
    expires_at TIMESTAMP NULL,
    user_id VARCHAR(100) NULL,
    device_code VARCHAR(200) NULL,
    activation_data JSONB NULL
);

-- Device bindings
CREATE TABLE user_devices (
    id SERIAL PRIMARY KEY,
    author_id VARCHAR(50) NOT NULL,
    device_code VARCHAR(200) UNIQUE NOT NULL,
    cdk_code VARCHAR(50) NOT NULL,
    bound_at TIMESTAMP DEFAULT NOW(),
    last_active TIMESTAMP DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE
);

-- Points tracking
CREATE TABLE points_records (
    id SERIAL PRIMARY KEY,
    cdk_code VARCHAR(50) NOT NULL,
    points_balance INTEGER DEFAULT 1400,
    last_updated TIMESTAMP DEFAULT NOW(),
    usage_history JSONB DEFAULT '[]'
);

-- Admin content settings
CREATE TABLE content_settings (
    id SERIAL PRIMARY KEY,
    content_data JSONB NOT NULL,
    updated_by VARCHAR(50) NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Admin operation logs
CREATE TABLE admin_logs (
    id SERIAL PRIMARY KEY,
    admin_username VARCHAR(50) NOT NULL,
    action VARCHAR(100) NOT NULL,
    details JSONB,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🚀 Deployment Checklist

Before deploying to production:

- [ ] Read [DEPLOYMENT_READY.md](../DEPLOYMENT_READY.md)
- [ ] Set up Vercel PostgreSQL database
- [ ] Set up Vercel KV (Redis) cache
- [ ] Configure environment variables
- [ ] Generate production encryption keys
- [ ] Test all API endpoints
- [ ] Initialize database schema
- [ ] Set up monitoring and alerts
- [ ] Configure rate limiting
- [ ] Enable HTTPS only
- [ ] Test admin dashboard
- [ ] Backup database
- [ ] Document deployment process
- [ ] Set up CI/CD pipeline
- [ ] Configure error tracking
- [ ] Set up log aggregation

---

## 🐛 Troubleshooting

### Common Issues

#### 1. Signature Verification Failed

**Problem:** `签名验证失败，拒绝访问`

**Solutions:**
- Check HMAC_KEY matches between client and server
- Verify parameter sorting is correct
- Ensure timestamp is current
- Check URLSearchParams encoding

**Example Fix:**
```javascript
// Correct signature generation
const sortedKeys = Object.keys(params).sort();
const urlParams = new URLSearchParams();
sortedKeys.forEach(key => urlParams.set(key, params[key]));
```

#### 2. Timestamp Out of Range

**Problem:** `请求时间戳超出允许范围`

**Solutions:**
- Use current timestamp: `Date.now()`
- Check system time synchronization
- Ensure timestamp is in milliseconds
- Verify 20-second window

**Example Fix:**
```javascript
// Always use current timestamp
const params = {
  cdk: 'MONTHPRO-1234',
  timestamp: Date.now(), // Not Date.now()/1000!
  device_code: 'device_123'
};
```

#### 3. Decryption Failed

**Problem:** Cannot decrypt server response

**Solutions:**
- Check WEB_AES_KEY is correct
- Verify IV is properly decoded from hex
- Ensure cipher mode is AES-CBC-256
- Check padding scheme

**Example Fix:**
```javascript
const keyBuffer = Buffer.from(aesKey, 'hex'); // Not base64!
const ivBuffer = Buffer.from(iv, 'hex');
const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, ivBuffer);
```

#### 4. Database Connection Failed

**Problem:** `Database query error`

**Solutions:**
- Check POSTGRES_URL environment variable
- Verify database is initialized
- Check network connectivity
- Review database permissions

#### 5. Admin Login Failed

**Problem:** Cannot access admin dashboard

**Solutions:**
- Clear browser localStorage
- Check admin credentials
- Verify JWT token generation
- Check token expiration

---

## 📈 Performance Optimization

### API Performance

1. **Use Redis caching** for frequently accessed data
   ```javascript
   const cacheKey = `cdk:${cdkCode}`;
   let data = await DatabaseManager.getCache(cacheKey);
   if (!data) {
     data = await queryDatabase();
     await DatabaseManager.setCache(cacheKey, data, 3600);
   }
   ```

2. **Implement connection pooling** for database
   ```javascript
   const pool = createPool({
     connectionString: process.env.POSTGRES_URL,
     max: 20 // Maximum connections
   });
   ```

3. **Add database indexes**
   ```sql
   CREATE INDEX idx_cdks_code ON cdks(cdk_code);
   CREATE INDEX idx_cdks_status ON cdks(status);
   ```

### Frontend Performance

1. **Code splitting** for admin components
   ```javascript
   const CDKManager = dynamic(() => import('../components/admin/CDKManager'));
   ```

2. **Memoize expensive components**
   ```javascript
   const MemoizedCDKList = React.memo(CDKList);
   ```

3. **Debounce search inputs**
   ```javascript
   const debouncedSearch = useMemo(
     () => debounce(searchFunction, 300),
     []
   );
   ```

---

## 🤝 Contributing

### Documentation Contributions

We welcome improvements to this documentation!

1. **Fork the repository**
2. **Make your changes** to documentation files
3. **Test all code examples** to ensure they work
4. **Submit a pull request** with clear description

### What to Document

- New API endpoints
- New utility functions
- Component changes
- Configuration updates
- Security improvements
- Performance optimizations

### Documentation Standards

- Use clear, concise language
- Provide working code examples
- Include error handling
- Add security considerations
- Document breaking changes
- Update table of contents

---

## 📞 Support

### Getting Help

1. **Check the documentation** first
   - API docs for endpoint issues
   - Library docs for function usage
   - Components docs for UI questions

2. **Search existing issues** on GitHub
   - Someone may have already solved your problem

3. **Create a new issue** with:
   - Clear description of the problem
   - Steps to reproduce
   - Expected vs actual behavior
   - Relevant code snippets
   - Environment details

4. **Join discussions** on GitHub Discussions
   - Ask questions
   - Share ideas
   - Help others

### Contact

- 📧 Email: support@example.com
- 💬 GitHub Issues: [Create Issue](https://github.com/yourusername/cursor-server-vercel/issues)
- 📚 GitHub Discussions: [Join Discussion](https://github.com/yourusername/cursor-server-vercel/discussions)

---

## 📝 License

This project is licensed under the MIT License. See [LICENSE](../LICENSE) file for details.

---

## 🎉 Acknowledgments

- Built with [Next.js](https://nextjs.org/)
- Deployed on [Vercel](https://vercel.com)
- Database: [Vercel Postgres](https://vercel.com/storage/postgres)
- Cache: [Vercel KV](https://vercel.com/storage/kv)

---

## 📚 Additional Resources

### External Documentation

- [Next.js Documentation](https://nextjs.org/docs)
- [React Documentation](https://react.dev)
- [Vercel Documentation](https://vercel.com/docs)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Redis Documentation](https://redis.io/documentation)

### Related Projects

- [Cursor Editor](https://cursor.sh/)
- [Vercel Platform](https://vercel.com)

### Learning Resources

- [Cryptography Best Practices](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)
- [API Security](https://owasp.org/www-project-api-security/)
- [React Best Practices](https://react.dev/learn/thinking-in-react)

---

**Last Updated:** October 20, 2025

**Documentation Version:** 1.0.0

**Project Version:** 1.0.0
