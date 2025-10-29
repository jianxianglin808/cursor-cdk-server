// src/config/index.js - 服务器配置文件
// 严格按照"服务器需要实现的细节.md"标准实现

module.exports = {
  // 服务器端口配置（不同端口，可配置域名）
  server: {
    httpPort: process.env.PORT_HTTP || 8080,    // HTTP服务器端口 (get_auth专用)
    httpsPort: process.env.PORT_HTTPS || 9000,  // HTTPS服务器端口 (其他8个端点)
    httpHost: 'localhost',                      // HTTP服务器域名
    httpsHost: 'localhost',                     // HTTPS服务器域名
  },

  // 加密密钥配置（插件端密钥 - 用于8个HTTPS端点）
  // ⚠️ 注意：getAuth.js 使用独立的 main.js 密钥（已在文件中硬编码）
  crypto: {
    // HMAC签名验证密钥 - 插件端密钥
    hmacKey: 'Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1',
    
    // AES解密密钥 - 插件端密钥
    aesKey: 'zj2F9#aU3$vE5nX3@qR7tY4wF2*hA1cR',
  },

  // 安全策略配置
  security: {
    // CORS配置
    cors: {
      origin: [
        'https://cursor.sh',
        'https://www.cursor.sh',
        'vscode://cursor',
        'cursor://cursor',
        'http://localhost:3000',
        'https://localhost:3000'
      ],
      credentials: true,
      optionsSuccessStatus: 200
    },

    // 限流配置
    rateLimit: {
      windowMs: 60 * 1000,  // 1分钟时间窗口
      max: 100              // 最大请求数
    }
  },

  // 数据库配置（优先使用环境变量，兼容Railway和本地开发）
  database: {
    host: process.env.DB_HOST || process.env.DATABASE_HOST || 'localhost',
    user: process.env.DB_USER || process.env.DATABASE_USER || 'cursor_user',
    password: process.env.DB_PASSWORD || process.env.DATABASE_PASSWORD || 'cursor_pass',
    database: process.env.DB_NAME || process.env.DATABASE_NAME || 'cursor_infinity',
    port: parseInt(process.env.DB_PORT || process.env.DATABASE_PORT || '3306')
  },

  // Redis配置（优先使用环境变量，兼容Railway和本地开发）
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || null,
    db: parseInt(process.env.REDIS_DB || '0')
  },

  // JWT配置（顶层配置，供测试和引擎使用）
  jwt: {
    secret: '9c5f66da591ea9f793959ec358abe1c14989d13642dcd92272e9f02a9811993e', // 使用HMAC密钥
    expiresIn: 60 * 60 * 24 * 60,      // 60天有效期（秒）
    expiresInDays: 60,                 // 60天（供测试使用）
    algorithm: 'HS256',
    issuer: 'https://authentication.cursor.sh',
    audience: 'https://cursor.com',
    scope: 'openid profile email offline_access'
  },

  // CDK类型配置（顶层配置，供测试使用）
  cdk: {
    types: {
      // Pro版 - 支持免魔法功能
      'DAYPRO': { 
        duration: 24*60*60*1000,      // 1天
        accounts: 5, 
        points: 500,                  // 5 × 100积分
        magic_free: true, 
        cursor_max: false, 
        devices: 2 
      },
      'WEEKPRO': { 
        duration: 7*24*60*60*1000,    // 7天
        accounts: 35, 
        points: 3500,                 // 35 × 100积分
        magic_free: true, 
        cursor_max: false, 
        devices: 2 
      },
      'MONTHPRO': { 
        duration: 30*24*60*60*1000,   // 30天
        accounts: 150, 
        points: 15000,                // 150 × 100积分
        magic_free: true, 
        cursor_max: true, 
        devices: 2 
      },
      'QUARTERPRO': { 
        duration: 90*24*60*60*1000,   // 90天
        accounts: 450, 
        points: 45000,                // 450 × 100积分
        magic_free: true, 
        cursor_max: true, 
        devices: 2 
      },
      
      // 普通版 - 不支持免魔法功能
      'DAY': { 
        duration: 24*60*60*1000, 
        accounts: 5, 
        points: 500, 
        magic_free: false, 
        cursor_max: false, 
        devices: 2 
      },
      'WEEK': { 
        duration: 7*24*60*60*1000, 
        accounts: 35, 
        points: 3500, 
        magic_free: false, 
        cursor_max: false, 
        devices: 2 
      },
      'MONTH': { 
        duration: 30*24*60*60*1000, 
        accounts: 150, 
        points: 15000, 
        magic_free: false, 
        cursor_max: true, 
        devices: 2 
      },
      'QUARTER': { 
        duration: 90*24*60*60*1000, 
        accounts: 450, 
        points: 45000, 
        magic_free: false, 
        cursor_max: true, 
        devices: 2 
      }
    }
  },

  // 业务配置（严格按照服务器需要实现的细节.md）
  business: {
    // CDK类型配置 - 8种类型精确配置（100%掌握）
    cdkTypes: {
      // Pro版 - 支持免魔法功能
      'DAYPRO': { 
        duration: 24*60*60*1000,      // 1天
        accounts: 5, 
        points: 500,                  // 5 × 100积分
        magic_free: true, 
        cursor_max: false, 
        devices: 2 
      },
      'WEEKPRO': { 
        duration: 7*24*60*60*1000,    // 7天
        accounts: 35, 
        points: 3500,                 // 35 × 100积分
        magic_free: true, 
        cursor_max: false, 
        devices: 2 
      },
      'MONTHPRO': { 
        duration: 30*24*60*60*1000,   // 30天
        accounts: 150, 
        points: 15000,                // 150 × 100积分
        magic_free: true, 
        cursor_max: true, 
        devices: 2 
      },
      'QUARTERPRO': { 
        duration: 90*24*60*60*1000,   // 90天
        accounts: 450, 
        points: 45000,                // 450 × 100积分
        magic_free: true, 
        cursor_max: true, 
        devices: 2 
      },
      
      // 普通版 - 不支持免魔法功能
      'DAY': { 
        duration: 24*60*60*1000, 
        accounts: 5, 
        points: 500, 
        magic_free: false, 
        cursor_max: false, 
        devices: 2 
      },
      'WEEK': { 
        duration: 7*24*60*60*1000, 
        accounts: 35, 
        points: 3500, 
        magic_free: false, 
        cursor_max: false, 
        devices: 2 
      },
      'MONTH': { 
        duration: 30*24*60*60*1000, 
        accounts: 150, 
        points: 15000, 
        magic_free: false, 
        cursor_max: true, 
        devices: 2 
      },
      'QUARTER': { 
        duration: 90*24*60*60*1000, 
        accounts: 450, 
        points: 45000, 
        magic_free: false, 
        cursor_max: true, 
        devices: 2 
      }
    },

    // 账号池配置 - 邮箱生成分配系统
    accountPool: {
      domainPool: ['@augmenml.icu', '@2925.com', '@gmail.com', '@outlook.com', '@yahoo.com'],
      prefixLength: { min: 8, max: 12 },
      maxRetries: 3,
      refreshInterval: 300000  // 5分钟
    },

    // 积分配置 - 精确计算与扣减（已完全明确）
    points: {
      calculation: 'accounts × 100',    // 积分分配公式：账号数量 × 100积分
      aiChatCost: 0,                   // AI对话：不扣除积分 ✅
      refreshAuthCost: 100,            // 无感换号：100积分/次（所有卡类统一）✅
      deviceLimit: 2                   // 设备绑定：统一2台设备
    },

    // JWT配置（严格按照架构文件.md）
    jwt: {
      expiresIn: 60 * 60 * 24 * 60,    // 60天有效期（秒）
      issuer: 'https://authentication.cursor.sh',
      audience: 'https://cursor.com',
      scope: 'openid profile email offline_access'
    }
  },

  // API端点配置（严格按照服务器需要实现的细节.md - 9个端点100%覆盖）
  endpoints: {
    // 协议分离映射
    https: [
      'activate',               // CDK激活 ✅
      'get_points',            // 积分查询 ✅  
      'get_settings',          // 系统设置 ✅
      'get_code',              // 重置插件 ✅
      'get_restore_code',      // 停用插件 ✅
      'unbind_device',         // 解绑设备 ✅
      'toggle_magic_free_mode',// 免魔法切换 ✅
      'get_max_config',        // CursorMax配置 ✅
      'refresh_auth'           // 无感换号 ✅
    ],
    http: [
      'get_auth'  // AI对话授权（唯一HTTP端点）✅
    ],

    // 签名参数数量配置
    signatureParams: {
      'get_auth': 3,                    // 3参数签名
      'get_points': 4,                  // 4参数签名
      'refresh_auth': 4,
      'get_settings': 4,
      'unbind_device': 4,
      'toggle_magic_free_mode': 4,
      'get_max_config': 5,              // 5参数签名
      'activate': 6,                    // 6参数签名
      'get_code': 6,
      'get_restore_code': 6             // 停用插件端点
    },

    // 响应加密配置
    encryption: {
      aes: [
        'activate',
        'get_auth',
        'get_points',
        'get_settings',
        'refresh_auth',
        'toggle_magic_free_mode',
        'unbind_device',
        'get_restore_code'
      ],
      plain: [
        'get_code',
        'get_max_config'
      ]
    }
  }
};