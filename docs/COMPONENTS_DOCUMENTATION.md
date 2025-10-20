# Components Documentation

Complete documentation for all React components in the `components/` directory. These components provide the admin dashboard interface for managing the Cursor Server.

## Table of Contents

- [CDKManager Component](#cdkmanager-component)
- [KeysManager Component](#keysmanager-component)
- [ContentEditor Component](#contenteditor-component)
- [LogsViewer Component](#logsviewer-component)
- [Usage Examples](#usage-examples)
- [Styling Guide](#styling-guide)

---

## CDKManager Component

**File:** `components/admin/CDKManager.jsx`

A comprehensive CDK (activation code) management interface with filtering, pagination, and generation capabilities.

### Features

- ✅ List all CDKs with pagination
- ✅ Filter by status (unused, active, expired, disabled)
- ✅ Filter by CDK type (DAYPRO, MONTHPRO, etc.)
- ✅ Generate new CDKs of any type
- ✅ Update CDK status (enable/disable)
- ✅ Real-time updates
- ✅ Beautiful UI with color-coded status indicators

### Props

No props required - standalone component.

### State Management

```javascript
const [cdks, setCdks] = useState([]);           // CDK list
const [loading, setLoading] = useState(false);   // Loading state
const [message, setMessage] = useState('');      // Status messages
const [filters, setFilters] = useState({        // Filter settings
  status: 'all', 
  type: 'all' 
});
const [pagination, setPagination] = useState({  // Pagination
  page: 1, 
  limit: 20, 
  total: 0 
});
```

### Methods

#### loadCDKs()

Loads CDKs from the server with current filters and pagination.

```javascript
const loadCDKs = async () => {
  setLoading(true);
  try {
    const params = new URLSearchParams({
      page: pagination.page,
      limit: pagination.limit,
      ...filters
    });
    
    const data = await apiGet(`/api/admin/cdks?${params}`);
    if (data.success) {
      setCdks(data.cdks);
      setPagination(prev => ({ ...prev, total: data.total }));
    }
  } catch (error) {
    setMessage('加载CDK失败: ' + error.message);
  } finally {
    setLoading(false);
  }
};
```

#### updateCDKStatus(cdkCode, newStatus)

Updates the status of a specific CDK.

```javascript
const updateCDKStatus = async (cdkCode, newStatus) => {
  try {
    const data = await apiPost('/api/admin/cdks/update', { 
      cdk_code: cdkCode, 
      status: newStatus 
    });
    
    if (data.success) {
      setMessage('CDK状态更新成功');
      loadCDKs();
    }
  } catch (error) {
    setMessage('更新失败: ' + error.message);
  }
};
```

#### generateCDK(type, count)

Generates new CDKs of specified type.

```javascript
const generateCDK = async (type, count = 1) => {
  try {
    const data = await apiPost('/api/admin/cdks/generate', { type, count });
    if (data.success) {
      setMessage(`成功生成 ${count} 个 ${type} 类型的CDK`);
      loadCDKs();
    }
  } catch (error) {
    setMessage('生成失败: ' + error.message);
  }
};
```

### Usage Example

```javascript
import CDKManager from '../components/admin/CDKManager';

export default function AdminPage() {
  return (
    <div className="admin-dashboard">
      <h1>Admin Dashboard</h1>
      <CDKManager />
    </div>
  );
}
```

### Status Color Mapping

```javascript
const getStatusColor = (status) => {
  switch (status) {
    case 'unused': return '#28a745';   // Green
    case 'active': return '#007bff';   // Blue
    case 'expired': return '#dc3545';  // Red
    case 'disabled': return '#6c757d'; // Gray
    default: return '#6c757d';
  }
};
```

### CDK Types Supported

```javascript
const cdkTypes = [
  'DAYPRO',      // 1 day Pro
  'WEEKPRO',     // 7 days Pro
  'MONTHPRO',    // 30 days Pro
  'QUARTERPRO',  // 90 days Pro
  'YEARPRO',     // 365 days Pro
  'DAY',         // 1 day Standard
  'WEEK',        // 7 days Standard
  'MONTH',       // 30 days Standard
  'QUARTER'      // 90 days Standard
];
```

### UI Structure

```
┌─────────────────────────────────────────┐
│  🎟️ CDK激活码管理                        │
├─────────────────────────────────────────┤
│  ✅ Success/Error Messages               │
├─────────────────────────────────────────┤
│  🚀 生成新CDK                            │
│  [生成 DAYPRO] [生成 MONTHPRO] ...      │
├─────────────────────────────────────────┤
│  Filters: [Status ▼] [Type ▼] [🔄 刷新] │
├─────────────────────────────────────────┤
│  📋 CDK列表                              │
│  ┌───────────────────────────────────┐  │
│  │ CDK代码 │ 类型 │ 状态 │ 操作    │  │
│  │─────────┼──────┼──────┼─────────│  │
│  │ MONTH.. │ PRO  │ 未使用│ [禁用]  │  │
│  └───────────────────────────────────┘  │
├─────────────────────────────────────────┤
│  Pagination: [上一页] [下一页]          │
└─────────────────────────────────────────┘
```

### Complete Integration Example

```javascript
import { useState, useEffect } from 'react';
import { apiGet, apiPost } from '../../lib/api-utils';

// In your admin dashboard
function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('cdks');
  
  return (
    <div>
      <nav>
        <button onClick={() => setActiveTab('cdks')}>CDK管理</button>
        <button onClick={() => setActiveTab('keys')}>密钥管理</button>
        <button onClick={() => setActiveTab('content')}>内容编辑</button>
      </nav>
      
      {activeTab === 'cdks' && <CDKManager />}
      {activeTab === 'keys' && <KeysManager />}
      {activeTab === 'content' && <ContentEditor />}
    </div>
  );
}
```

---

## KeysManager Component

**File:** `components/admin/KeysManager.jsx`

Secure interface for managing the three-key cryptographic system (HMAC, Web AES, Node AES).

### Features

- 🔐 Manage three encryption keys
- 👁️ Show/hide key values for security
- 🎲 Generate random keys (32 bytes, 64 hex chars)
- ✅ Real-time validation (64-char hex format)
- 🔄 Reset to default keys
- 💾 Save keys with confirmation
- ⚠️ Security warnings and best practices

### Props

No props required - standalone component.

### State Management

```javascript
const [keys, setKeys] = useState({
  HMAC_KEY: '',
  WEB_AES_KEY: '',
  NODE_AES_KEY: ''
});
const [loading, setLoading] = useState(false);
const [message, setMessage] = useState('');
const [showKeys, setShowKeys] = useState({
  HMAC_KEY: false,
  WEB_AES_KEY: false,
  NODE_AES_KEY: false
});
```

### Methods

#### fetchCurrentKeys()

Loads current keys from the server.

```javascript
const fetchCurrentKeys = async () => {
  try {
    const data = await apiGet('/api/admin/get-keys');
    if (data.success) {
      setKeys(data.keys);
    }
  } catch (error) {
    setMessage('获取密钥失败: ' + error.message);
  }
};
```

#### validateKey(keyType, key)

Validates key format (64-character hex string).

```javascript
const validateKey = (keyType, key) => {
  const hexRegex = /^[a-fA-F0-9]{64}$/;
  return hexRegex.test(key);
};
```

**Valid Examples:**
```javascript
validateKey('HMAC_KEY', '9c5f66da591ea9f793959ec358abe1c14989d13642dcd92272e9f02a9811993e'); // true
validateKey('HMAC_KEY', 'invalid'); // false
validateKey('HMAC_KEY', 'too_short'); // false
```

#### generateRandomKey(keyType)

Generates a cryptographically secure random key.

```javascript
const generateRandomKey = (keyType) => {
  // Generate 32 bytes = 64 hex chars
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  const newKey = Array.from(array, byte => 
    byte.toString(16).padStart(2, '0')
  ).join('');
  handleKeyChange(keyType, newKey);
};
```

#### saveKeys()

Saves updated keys to the server.

```javascript
const saveKeys = async () => {
  setLoading(true);
  setMessage('');

  // Validate all keys
  for (const [keyType, key] of Object.entries(keys)) {
    if (!validateKey(keyType, key)) {
      setMessage(`${keyType} 格式错误：必须是64字符十六进制字符串`);
      setLoading(false);
      return;
    }
  }

  try {
    const data = await apiPost('/api/admin/update-keys', { keys });
    if (data.success) {
      setMessage('密钥更新成功！服务器将在30秒内重启生效。');
    }
  } catch (error) {
    setMessage('密钥更新失败: ' + error.message);
  } finally {
    setLoading(false);
  }
};
```

### Usage Example

```javascript
import KeysManager from '../components/admin/KeysManager';

export default function SecurityPage() {
  return (
    <div className="security-settings">
      <h1>🔐 Security Settings</h1>
      <KeysManager />
    </div>
  );
}
```

### Key Descriptions

```javascript
const keyDescriptions = {
  HMAC_KEY: '用于请求签名验证和JWT令牌签名',
  WEB_AES_KEY: '用于响应数据AES-CBC-256解密',
  NODE_AES_KEY: '用于服务器端数据AES-CTR-256加密'
};
```

### Security Warnings

The component displays important security reminders:

1. 密钥更新后服务器将自动重启，所有用户需要重新登录
2. 请确保备份旧密钥，以防需要回滚
3. 密钥必须是64字符的十六进制字符串（32字节）
4. 建议定期更新密钥以提高安全性

### UI Structure

```
┌──────────────────────────────────────────┐
│  🔐 三密钥体系管理                        │
│  管理HMAC签名、Web AES解密和Node.js...   │
├──────────────────────────────────────────┤
│  ✅ Success/Error Messages                │
├──────────────────────────────────────────┤
│  🔏 HMAC_KEY             [👁️] [🎲]       │
│  [••••••••••••••••••••••••••]            │
│  64/64 ✅                                 │
│  用于请求签名验证和JWT令牌签名            │
├──────────────────────────────────────────┤
│  🔓 WEB_AES_KEY          [👁️] [🎲]       │
│  [••••••••••••••••••••••••••]            │
│  64/64 ✅                                 │
│  用于响应数据AES-CBC-256解密              │
├──────────────────────────────────────────┤
│  🔐 NODE_AES_KEY         [👁️] [🎲]       │
│  [••••••••••••••••••••••••••]            │
│  64/64 ✅                                 │
│  用于服务器端数据AES-CTR-256加密          │
├──────────────────────────────────────────┤
│  [🔄 重置为默认密钥] [💾 保存密钥]        │
├──────────────────────────────────────────┤
│  ⚠️ 重要提醒                              │
│  • 密钥更新后服务器将自动重启...          │
└──────────────────────────────────────────┘
```

### Styling Requirements

Include `components/admin/KeysManager.css`:

```css
.keys-manager {
  padding: 24px;
  max-width: 1200px;
  margin: 0 auto;
}

.key-item {
  background: white;
  padding: 20px;
  margin-bottom: 20px;
  border-radius: 8px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

.key-input {
  width: 100%;
  padding: 10px;
  font-family: 'Courier New', monospace;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.key-input.invalid {
  border-color: #dc3545;
  background-color: #fff5f5;
}
```

---

## ContentEditor Component

**File:** `components/admin/ContentEditor.jsx`

Rich text editor for managing promotional content, announcements, and system messages displayed in the plugin interface.

### Features

- 📝 Multi-field content editor
- 👁️ Live preview mode
- 🎨 Quick emoji insertion
- 🔗 Link builder with HTML support
- 📊 Character counter
- 🔄 Reset to defaults
- 💾 Auto-save support

### Props

No props required - standalone component.

### State Management

```javascript
const [content, setContent] = useState({
  common_problem: '',          // Main help/info message
  buy_url: '',                 // Purchase link
  cdk_expiration_prompt: '',   // Expiry message
  maintenance_notice: '',      // Maintenance announcement
  update_announcement: ''      // Version update news
});
const [loading, setLoading] = useState(false);
const [message, setMessage] = useState('');
const [previewMode, setPreviewMode] = useState(false);
```

### Content Fields

```javascript
const contentFields = [
  {
    key: 'common_problem',
    title: '💡 常见问题提示',
    description: '显示在插件界面的主要提示内容',
    placeholder: '输入提示内容，支持HTML标签...',
    rows: 8
  },
  {
    key: 'buy_url',
    title: '🛒 购买链接',
    description: '用户点击购买按钮跳转的URL',
    placeholder: 'https://pay.ldxp.cn/shop/HS67LQ6L',
    rows: 2
  },
  {
    key: 'cdk_expiration_prompt',
    title: '⏰ CDK过期提示',
    description: '激活码过期时显示的提示信息',
    placeholder: '激活码已过期，请购买激活码',
    rows: 2
  },
  {
    key: 'maintenance_notice',
    title: '🔧 维护公告',
    description: '系统维护时显示的公告内容',
    placeholder: '系统维护公告...',
    rows: 4
  },
  {
    key: 'update_announcement',
    title: '📢 更新公告',
    description: '版本更新时显示的公告内容',
    placeholder: '版本更新公告...',
    rows: 4
  }
];
```

### Methods

#### insertLink(key, linkText, url)

Inserts an HTML link into the content.

```javascript
const insertLink = (key, linkText, url) => {
  const currentContent = content[key];
  const linkHtml = `<a href="${url}" target="_blank" style="color: #3182ce; text-decoration: underline;">${linkText}</a>`;
  const newContent = currentContent + linkHtml;
  handleContentChange(key, newContent);
};
```

**Usage:**
```javascript
insertLink('common_problem', '立即购买', 'https://example.com/buy');
// Adds: <a href="https://example.com/buy" target="_blank" style="color: #3182ce; text-decoration: underline;">立即购买</a>
```

#### insertEmoji(key, emoji)

Inserts an emoji at the current cursor position.

```javascript
const insertEmoji = (key, emoji) => {
  const currentContent = content[key];
  const newContent = currentContent + emoji;
  handleContentChange(key, newContent);
};
```

#### saveContent()

Saves all content changes to the server.

```javascript
const saveContent = async () => {
  setLoading(true);
  setMessage('');

  try {
    const data = await apiPost('/api/admin/update-content', { content });
    if (data.success) {
      setMessage('内容更新成功！');
    }
  } catch (error) {
    setMessage('内容更新失败: ' + error.message);
  } finally {
    setLoading(false);
  }
};
```

### Usage Example

```javascript
import ContentEditor from '../components/admin/ContentEditor';

export default function ContentManagement() {
  return (
    <div className="content-management">
      <h1>📝 Content Management</h1>
      <ContentEditor />
    </div>
  );
}
```

### Quick Emoji Palette

```javascript
const quickEmojis = [
  '💡', '🎯', '✅', '🔗', '⚠️', '🎉', 
  '🚀', '💰', '🔥', '⭐', '🎁', '📱'
];
```

### HTML Formatting Examples

```html
<!-- Line break -->
Some text<br>New line

<!-- Bold text -->
<strong>Important text</strong>

<!-- Colored link -->
<a href="https://example.com" target="_blank" style="color: #ff6b6b; font-weight: bold;">
  Click here
</a>

<!-- Styled div -->
<div style="color: #666; font-size: 13px; margin-top: 10px; padding: 8px; background-color: #f5dcdc; border-radius: 4px;">
  💡 Tip: This is a styled tip box
</div>
```

### UI Structure

```
┌──────────────────────────────────────────┐
│  📝 广告内容编辑器          [👁️ 预览模式] │
│  管理插件界面显示的各种提示和广告内容     │
├──────────────────────────────────────────┤
│  ✅ Success/Error Messages                │
├──────────────────────────────────────────┤
│  💡 常见问题提示                          │
│  显示在插件界面的主要提示内容             │
│  ┌────────────────────────────────────┐  │
│  │ [💡][🎯][✅][🔗] [🔗 插入链接]     │  │
│  ├────────────────────────────────────┤  │
│  │ ┌────────────────────────────────┐ │  │
│  │ │ 💡重要提示: 为优化使用体验...  │ │  │
│  │ │                                 │ │  │
│  │ └────────────────────────────────┘ │  │
│  │ 150 字符                           │  │
│  └────────────────────────────────────┘  │
├──────────────────────────────────────────┤
│  [🔄 重置为默认内容] [💾 保存内容]        │
├──────────────────────────────────────────┤
│  💡 编辑提示                              │
│  • HTML支持: <br> 换行, <strong> 加粗... │
└──────────────────────────────────────────┘
```

### Preview Mode

```javascript
// Toggle preview
<button onClick={() => setPreviewMode(!previewMode)}>
  {previewMode ? '📝 编辑模式' : '👁️ 预览模式'}
</button>

// Render preview
{previewMode ? (
  <div 
    className="content-preview"
    dangerouslySetInnerHTML={{ __html: content[field.key] }}
  />
) : (
  <textarea
    value={content[field.key]}
    onChange={(e) => handleContentChange(field.key, e.target.value)}
  />
)}
```

### Styling Requirements

Include `components/admin/ContentEditor.css`:

```css
.content-editor {
  padding: 24px;
  max-width: 1400px;
  margin: 0 auto;
}

.content-textarea {
  width: 100%;
  padding: 12px;
  font-family: 'Arial', sans-serif;
  border: 1px solid #ddd;
  border-radius: 4px;
  resize: vertical;
}

.content-preview {
  padding: 16px;
  background: #f8f9fa;
  border-radius: 4px;
  min-height: 100px;
}

.editor-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
  padding: 8px;
  background: #f8f9fa;
  border-radius: 4px;
}

.emoji-btn {
  padding: 4px 8px;
  border: none;
  background: white;
  cursor: pointer;
  border-radius: 4px;
  font-size: 18px;
}

.emoji-btn:hover {
  background: #e9ecef;
}
```

---

## LogsViewer Component

**File:** `components/admin/LogsViewer.jsx`

View and manage admin operation logs for auditing and security monitoring.

### Features

- 📊 View all admin operations
- 🔍 Filter by admin username
- 📅 Filter by date range
- 🗑️ Clear old logs
- 📄 Pagination support
- 🔄 Auto-refresh

### State Management

```javascript
const [logs, setLogs] = useState([]);
const [loading, setLoading] = useState(false);
const [filters, setFilters] = useState({
  username: '',
  startDate: '',
  endDate: ''
});
const [pagination, setPagination] = useState({
  page: 1,
  limit: 50,
  total: 0
});
```

### Usage Example

```javascript
import LogsViewer from '../components/admin/LogsViewer';

export default function AuditPage() {
  return (
    <div className="audit-logs">
      <h1>📊 Audit Logs</h1>
      <LogsViewer />
    </div>
  );
}
```

### Log Entry Format

```javascript
{
  id: 1,
  admin_username: 'admin',
  action: 'update_keys',
  details: { 
    keys_updated: ['HMAC_KEY', 'WEB_AES_KEY'] 
  },
  ip_address: '127.0.0.1',
  user_agent: 'Mozilla/5.0...',
  created_at: '2025-10-20T12:00:00.000Z'
}
```

---

## Usage Examples

### Complete Admin Dashboard

```javascript
import { useState } from 'react';
import CDKManager from '../components/admin/CDKManager';
import KeysManager from '../components/admin/KeysManager';
import ContentEditor from '../components/admin/ContentEditor';
import LogsViewer from '../components/admin/LogsViewer';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('cdks');
  
  const tabs = [
    { id: 'cdks', label: '🎟️ CDK管理', component: CDKManager },
    { id: 'keys', label: '🔐 密钥管理', component: KeysManager },
    { id: 'content', label: '📝 内容编辑', component: ContentEditor },
    { id: 'logs', label: '📊 操作日志', component: LogsViewer }
  ];
  
  const ActiveComponent = tabs.find(tab => tab.id === activeTab)?.component;
  
  return (
    <div className="admin-dashboard">
      <header className="dashboard-header">
        <h1>⚙️ 管理后台</h1>
        <button onClick={() => {
          localStorage.removeItem('admin_token');
          window.location.href = '/admin/login';
        }}>
          🚪 退出登录
        </button>
      </header>
      
      <nav className="dashboard-nav">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? 'active' : ''}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      
      <main className="dashboard-content">
        {ActiveComponent && <ActiveComponent />}
      </main>
    </div>
  );
}
```

### Custom Styling Example

```css
/* Admin Dashboard Layout */
.admin-dashboard {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 20px;
}

.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: white;
  padding: 20px 30px;
  border-radius: 12px;
  margin-bottom: 20px;
  box-shadow: 0 4px 6px rgba(0,0,0,0.1);
}

.dashboard-nav {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
}

.dashboard-nav button {
  flex: 1;
  padding: 12px 20px;
  background: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 16px;
  transition: all 0.3s ease;
}

.dashboard-nav button:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0,0,0,0.2);
}

.dashboard-nav button.active {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.dashboard-content {
  background: white;
  border-radius: 12px;
  padding: 30px;
  box-shadow: 0 4px 6px rgba(0,0,0,0.1);
}
```

### Protected Admin Route

```javascript
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import AdminDashboard from '../components/AdminDashboard';

export default function AdminPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  
  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      router.push('/admin/login');
    } else {
      setIsAuthenticated(true);
    }
  }, [router]);
  
  if (!isAuthenticated) {
    return <div>Loading...</div>;
  }
  
  return <AdminDashboard />;
}
```

### Admin Login Component

```javascript
import { useState } from 'react';
import { useRouter } from 'next/router';
import { apiPost } from '../lib/api-utils';

export default function AdminLogin() {
  const router = useRouter();
  const [credentials, setCredentials] = useState({
    username: '',
    password: ''
  });
  const [error, setError] = useState('');
  
  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const data = await apiPost('/api/admin/login', credentials);
      if (data.success) {
        localStorage.setItem('admin_token', data.token);
        router.push('/admin');
      } else {
        setError(data.message);
      }
    } catch (error) {
      setError('登录失败: ' + error.message);
    }
  };
  
  return (
    <div className="login-page">
      <form onSubmit={handleLogin} className="login-form">
        <h1>🔐 管理员登录</h1>
        
        {error && <div className="error">{error}</div>}
        
        <input
          type="text"
          placeholder="用户名"
          value={credentials.username}
          onChange={(e) => setCredentials({
            ...credentials,
            username: e.target.value
          })}
        />
        
        <input
          type="password"
          placeholder="密码"
          value={credentials.password}
          onChange={(e) => setCredentials({
            ...credentials,
            password: e.target.value
          })}
        />
        
        <button type="submit">登录</button>
      </form>
    </div>
  );
}
```

---

## Styling Guide

### Recommended Color Palette

```css
:root {
  /* Primary Colors */
  --primary: #667eea;
  --primary-dark: #5568d3;
  --secondary: #764ba2;
  
  /* Status Colors */
  --success: #28a745;
  --warning: #ffc107;
  --danger: #dc3545;
  --info: #007bff;
  
  /* Neutral Colors */
  --gray-100: #f8f9fa;
  --gray-200: #e9ecef;
  --gray-300: #dee2e6;
  --gray-600: #6c757d;
  --gray-900: #212529;
  
  /* Spacing */
  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
  
  /* Border Radius */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
}
```

### Button Styles

```css
.btn {
  padding: 10px 20px;
  border: none;
  border-radius: var(--radius-md);
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.3s ease;
}

.btn-primary {
  background: var(--primary);
  color: white;
}

.btn-primary:hover {
  background: var(--primary-dark);
  transform: translateY(-2px);
  box-shadow: 0 4px 8px rgba(0,0,0,0.2);
}

.btn-success {
  background: var(--success);
  color: white;
}

.btn-danger {
  background: var(--danger);
  color: white;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
```

### Card Styles

```css
.card {
  background: white;
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  transition: box-shadow 0.3s ease;
}

.card:hover {
  box-shadow: 0 4px 8px rgba(0,0,0,0.15);
}

.card-header {
  padding-bottom: var(--spacing-md);
  border-bottom: 1px solid var(--gray-200);
  margin-bottom: var(--spacing-md);
}

.card-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--gray-900);
}
```

### Message Styles

```css
.message {
  padding: 12px 16px;
  border-radius: var(--radius-md);
  margin-bottom: var(--spacing-lg);
  font-size: 14px;
}

.message.success {
  background-color: #d4edda;
  color: #155724;
  border: 1px solid #c3e6cb;
}

.message.error {
  background-color: #f8d7da;
  color: #721c24;
  border: 1px solid #f5c6cb;
}

.message.info {
  background-color: #d1ecf1;
  color: #0c5460;
  border: 1px solid #bee5eb;
}

.message.warning {
  background-color: #fff3cd;
  color: #856404;
  border: 1px solid #ffeaa7;
}
```

---

## Best Practices

### Component Design

1. **Single Responsibility** - Each component handles one specific feature
2. **Reusable** - Design components to be easily reused
3. **Props Validation** - Use PropTypes or TypeScript
4. **Error Boundaries** - Wrap components in error boundaries
5. **Loading States** - Always show loading indicators
6. **Error Handling** - Display user-friendly error messages

### State Management

1. **Local State First** - Use useState for component-specific state
2. **Lift State Up** - Share state between sibling components via parent
3. **Context for Global State** - Use React Context for app-wide state
4. **Avoid Prop Drilling** - Don't pass props through many levels

### Performance

1. **Memoization** - Use React.memo for expensive components
2. **Lazy Loading** - Load components on demand
3. **Debouncing** - Debounce search inputs and filters
4. **Pagination** - Don't load all data at once
5. **Virtual Scrolling** - For very long lists

### Accessibility

1. **Semantic HTML** - Use proper HTML elements
2. **ARIA Labels** - Add labels for screen readers
3. **Keyboard Navigation** - Support Tab/Enter/Escape keys
4. **Focus Management** - Manage focus for modals and dropdowns
5. **Color Contrast** - Ensure sufficient contrast ratios

### Security

1. **XSS Prevention** - Sanitize HTML content
2. **CSRF Protection** - Include CSRF tokens
3. **Input Validation** - Validate all user inputs
4. **Authentication** - Check auth tokens on all requests
5. **Sensitive Data** - Never log sensitive information

---

## Testing Examples

### Unit Test (Jest + React Testing Library)

```javascript
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CDKManager from '../components/admin/CDKManager';

describe('CDKManager', () => {
  test('renders CDK manager title', () => {
    render(<CDKManager />);
    expect(screen.getByText('🎟️ CDK激活码管理')).toBeInTheDocument();
  });
  
  test('loads CDKs on mount', async () => {
    render(<CDKManager />);
    await waitFor(() => {
      expect(screen.getByText(/共 \d+ 个/)).toBeInTheDocument();
    });
  });
  
  test('generates new CDK', async () => {
    render(<CDKManager />);
    const generateBtn = screen.getByText('生成 MONTHPRO');
    fireEvent.click(generateBtn);
    
    await waitFor(() => {
      expect(screen.getByText(/成功生成/)).toBeInTheDocument();
    });
  });
});
```

---

## Troubleshooting

### Common Issues

1. **Component Not Rendering**
   - Check import paths
   - Verify component is exported correctly
   - Check for console errors

2. **API Calls Failing**
   - Verify auth token is present
   - Check network tab for errors
   - Validate request payload

3. **Styling Not Applied**
   - Ensure CSS is imported
   - Check CSS selector specificity
   - Verify className matches CSS

4. **State Not Updating**
   - Don't mutate state directly
   - Use setState/set functions
   - Check for stale closures

---

## Support and Resources

- 📚 React Documentation: https://react.dev
- 🎨 CSS Guidelines: https://cssguidelin.es
- ♿ Accessibility: https://www.w3.org/WAI/WCAG21/quickref/
- 🧪 Testing Library: https://testing-library.com/react
