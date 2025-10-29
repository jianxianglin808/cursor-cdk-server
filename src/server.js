// src/server.js - 协议分离服务器
// 严格按照架构文件.md和各个端点拦截数据标准实现

const express = require('express');
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const config = require('./config/index');

// 导入中间件
const SignatureValidator = require('./middleware/signatureValidator');
const EncryptionHandler = require('./middleware/encryptionHandler');

// 创建中间件实例
const signatureValidator = new SignatureValidator(config.crypto.hmacKey);
const encryptionHandler = new EncryptionHandler(config.crypto.aesKey, config.crypto.hmacKey);

// ===================================================================
// HTTPS服务器配置 (8个端点)
// ===================================================================

const httpsApp = express();

// HTTPS服务器中间件配置
httpsApp.use(helmet());
httpsApp.use(compression());
httpsApp.use(cors(config.security.cors));
httpsApp.use(express.json({ limit: '10mb' }));

// 管理后台静态文件服务
httpsApp.use('/admin', express.static(path.join(__dirname, '../public/admin')));

// HTTPS服务器限流配置
const httpsRateLimit = rateLimit({
  windowMs: config.security.rateLimit.windowMs,
  max: config.security.rateLimit.max,
  message: {
    error: 'Too many requests from this IP',
    retryAfter: Math.ceil(config.security.rateLimit.windowMs / 1000)
  }
});
httpsApp.use(httpsRateLimit);

// HTTPS服务器签名验证中间件（使用正确的密钥和算法）
httpsApp.use('/api', signatureValidator.createValidationMiddleware());

// HTTPS服务器加密处理中间件
httpsApp.use('/api', encryptionHandler.createEncryptionMiddleware());

// HTTPS端点路由配置（9个端点，不包括get_auth）
httpsApp.use('/api/activate', require('./routes/activate'));
httpsApp.use('/api/get_code', require('./routes/getCode'));
httpsApp.use('/api/get_restore_code', require('./routes/getRestoreCode'));  // 新增：还原代码端点
httpsApp.use('/api/get_max_config', require('./routes/getMaxConfig'));
httpsApp.use('/api/get_points', require('./routes/getPoints'));
httpsApp.use('/api/get_settings', require('./routes/getSettings'));
httpsApp.use('/api/refresh_auth', require('./routes/refreshAuth'));
httpsApp.use('/api/toggle_magic_free_mode', require('./routes/toggleMagicFree'));
httpsApp.use('/api/unbind_device', require('./routes/unbindDevice'));

// 管理后台路由配置
httpsApp.use('/admin', require('./routes/admin'));

// HTTPS健康检查端点
httpsApp.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    protocol: 'HTTPS',
    port: config.server.httpsPort,
    endpoints: 9,  // 更新：新增 get_restore_code 端点
    timestamp: new Date().toISOString()
  });
});

// HTTPS错误处理
httpsApp.use((err, req, res, next) => {
  console.error('HTTPS Server Error:', err);
  res.status(500).json({
    success: false,
    error: 'HTTPS server error',
    message: err.message,
    timestamp: Date.now()
  });
});

// ===================================================================
// HTTP服务器配置 (get_auth专用 - 8080端口)
// ===================================================================

const httpApp = express();

// HTTP服务器中间件配置（支持所有端点，解决自签名证书问题）
httpApp.use(compression());
httpApp.use(cors(config.security.cors));
httpApp.use(express.json({ limit: '10mb' }));

// HTTP服务器限流配置
const httpRateLimit = rateLimit({
  windowMs: config.security.rateLimit.windowMs,
  max: config.security.rateLimit.max * 2, // HTTP端点限制放宽
  message: {
    error: 'Too many requests from this IP',
    retryAfter: Math.ceil(config.security.rateLimit.windowMs / 1000)
  }
});
httpApp.use(httpRateLimit);

// ⚠️ get_auth 端点必须在中间件之前注册（使用独立的 main.js 密钥）
httpApp.use('/api/get_auth', require('./routes/getAuth'));

// HTTP服务器签名验证中间件（其他端点需要）
httpApp.use('/api', signatureValidator.createValidationMiddleware());

// HTTP服务器加密处理中间件（其他端点需要）
httpApp.use('/api', encryptionHandler.createEncryptionMiddleware());

// HTTP端点路由配置（其他8个端点使用中间件）
httpApp.use('/api/activate', require('./routes/activate'));
httpApp.use('/api/get_code', require('./routes/getCode'));
httpApp.use('/api/get_restore_code', require('./routes/getRestoreCode'));  // 新增：还原代码端点
httpApp.use('/api/get_max_config', require('./routes/getMaxConfig'));
httpApp.use('/api/get_points', require('./routes/getPoints'));
httpApp.use('/api/get_settings', require('./routes/getSettings'));
httpApp.use('/api/refresh_auth', require('./routes/refreshAuth'));
httpApp.use('/api/toggle_magic_free_mode', require('./routes/toggleMagicFree'));
httpApp.use('/api/unbind_device', require('./routes/unbindDevice'));

// HTTP健康检查端点
httpApp.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    protocol: 'HTTP',
    port: config.server.httpPort,
    endpoints: 9,
    specialNote: 'HTTP服务器（解决自签名证书问题）',
    timestamp: new Date().toISOString()
  });
});

// 数据库健康检查端点（用于诊断）
httpApp.get('/health/database', async (req, res) => {
  const status = {
    mysql: { connected: false, error: null },
    redis: { connected: false, error: null },
    timestamp: new Date().toISOString()
  };
  
  // 测试MySQL连接
  try {
    const { mysqlPool } = require('./config/database');
    const connection = await mysqlPool.getConnection();
    await connection.ping();
    connection.release();
    status.mysql.connected = true;
  } catch (error) {
    status.mysql.error = error.message;
  }
  
  // 测试Redis连接
  try {
    const { redisClient } = require('./config/database');
    await redisClient.ping();
    status.redis.connected = true;
  } catch (error) {
    status.redis.error = error.message;
  }
  
  const allConnected = status.mysql.connected && status.redis.connected;
  res.status(allConnected ? 200 : 503).json({
    success: allConnected,
    database: status
  });
});

// ===================================================================
// 管理后台路由（合并到主HTTP服务器，Railway环境优化）
// ===================================================================

// 管理后台静态文件服务
httpApp.use('/admin', express.static(path.join(__dirname, '../public/admin')));

// 管理后台路由配置
httpApp.use('/admin', require('./routes/admin'));

// HTTP错误处理（放在所有路由之后）
httpApp.use((err, req, res, next) => {
  console.error('HTTP Server Error:', err);
  res.status(500).json({
    success: false,
    error: 'HTTP server error',
    message: err.message,
    timestamp: Date.now()
  });
});

// ===================================================================
// 服务器启动配置
// ===================================================================

// HTTPS服务器配置选项 - 严格按照架构文件.md
// 注意：Railway环境会自动提供HTTPS，不需要在应用层配置SSL
const certPath = path.join(__dirname, '../certs/server.pfx');
let httpsOptions = null;

// 只在证书文件存在且不在Railway环境时加载SSL
if (fs.existsSync(certPath) && !process.env.RAILWAY_ENVIRONMENT_NAME) {
  httpsOptions = {
    // 使用生成的SSL证书
    pfx: fs.readFileSync(certPath),
    passphrase: 'cursor-infinity-ssl',
    // 备选配置（如果使用单独的cert和key文件）
    // cert: fs.readFileSync(path.join(__dirname, '../certs/server.crt')),
    // key: fs.readFileSync(path.join(__dirname, '../certs/server.key'))
  };
  console.log('✅ SSL证书已加载');
} else {
  console.log('ℹ️  跳过SSL证书加载（Railway环境或证书不存在）');
}

// 启动函数
async function startServers() {
  try {
    console.log('======================================');
    console.log('Cursor Infinity Server 启动中...');
    console.log('协议分离服务器 - 模仿外部API架构');
    console.log('======================================\n');

    // 测试数据库连接
    const { initializeDatabase, mysqlPool } = require('./config/database');
    const dbConnected = await initializeDatabase();
    
    if (!dbConnected) {
      console.warn('⚠️  数据库连接失败，服务器仍将启动但功能受限');
    } else {
      // 🔄 自动检测并初始化数据库表结构
      try {
        console.log('\n🔍 检查数据库表结构...');
        const [tables] = await mysqlPool.query('SHOW TABLES');
        
        // 检查关键表是否存在
        const requiredTables = ['users', 'generated_cdks', 'account_pools', 'device_bindings', 'system_configs'];
        const existingTables = tables.map(t => Object.values(t)[0]);
        const missingTables = requiredTables.filter(t => !existingTables.includes(t));
        
        if (missingTables.length > 0 || tables.length === 0) {
          console.log(`⚠️  检测到缺失表: ${missingTables.join(', ') || '所有表'}`);
          console.log('🚀 开始自动初始化数据库...\n');
          
          // 读取并执行初始化脚本
          const fs = require('fs');
          const sqlFile = path.join(__dirname, '../database/init-railway.sql');
          
          if (fs.existsSync(sqlFile)) {
            const sqlScript = fs.readFileSync(sqlFile, 'utf8');
            
            // 分割并逐条执行SQL语句
            const statements = sqlScript
              .split(';')
              .map(s => s.trim())
              .filter(s => s.length > 0 && !s.startsWith('--'));
            
            let successCount = 0;
            let skipCount = 0;
            
            for (const statement of statements) {
              if (!statement || statement.startsWith('--') || statement === 'USE railway') {
                continue;
              }
              
              try {
                await mysqlPool.query(statement);
                successCount++;
              } catch (err) {
                if (err.code === 'ER_TABLE_EXISTS_ERROR' || 
                    err.code === 'ER_DUP_ENTRY' ||
                    err.message.includes('already exists')) {
                  skipCount++;
                } else {
                  console.warn(`   ⚠️  SQL执行警告: ${err.message.substring(0, 100)}`);
                }
              }
            }
            
            console.log(`✅ 数据库初始化完成！`);
            console.log(`   - 成功: ${successCount} 条`);
            console.log(`   - 跳过: ${skipCount} 条\n`);
            
            // 再次验证表结构
            const [newTables] = await mysqlPool.query('SHOW TABLES');
            const newExistingTables = newTables.map(t => Object.values(t)[0]);
            const stillMissing = requiredTables.filter(t => !newExistingTables.includes(t));
            
            if (stillMissing.length === 0) {
              console.log('✅ 所有必需表已创建！');
            } else {
              console.warn(`⚠️  仍缺失表: ${stillMissing.join(', ')}`);
            }
          } else {
            console.warn(`⚠️  初始化脚本不存在: ${sqlFile}`);
          }
        } else {
          console.log(`✅ 数据库表结构完整 (${tables.length} 个表)`);
        }
      } catch (err) {
        console.warn('⚠️  数据库表检查失败:', err.message);
      }
    }

    // 账号池自动同步服务已禁用（改为直接从数据库管理）
    // 管理后台通过 /admin/api/account-pool 直接操作数据库
    let accountPoolSync = null;
    // if (dbConnected) {
    //   const AccountPoolSyncService = require('./services/accountPoolSync');
    //   accountPoolSync = new AccountPoolSyncService(mysqlPool);
    //   await accountPoolSync.start();
    // }

    // 启动HTTP服务器 (所有9个端点 - 8080端口)
    const httpServer = http.createServer(httpApp);
    // 使用Railway分配的端口（重要！）
    const PORT = process.env.PORT || config.server.httpPort || 8080;
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`✅ HTTP API服务器启动成功`);
      console.log(`   - 端口: ${PORT}`);
      console.log(`   - 协议: HTTP`);
      console.log(`   - 端点数量: 9个（所有API端点）`);
      console.log(`   - 端点列表:`);
      console.log(`     • /api/get_auth`);
      console.log(`     • /api/activate`);
      console.log(`     • /api/get_code`);
      console.log(`     • /api/get_max_config`);
      console.log(`     • /api/get_points`);
      console.log(`     • /api/get_settings`);
      console.log(`     • /api/refresh_auth`);
      console.log(`     • /api/toggle_magic_free_mode`);
      console.log(`     • /api/unbind_device`);
      console.log(`     • /admin (管理后台)`);
      console.log(`   - 管理后台密码: 199411.lin`);
    });

    // Railway环境优化说明
    console.log(`\n✅ 服务架构优化`);
    console.log(`   - 单端口设计: API + 管理后台统一使用 ${PORT} 端口`);
    console.log(`   - Railway自动提供HTTPS: 无需应用层SSL证书`);
    console.log(`   - 数据安全: 应用层AES-256加密保护`);
    console.log(`   - 管理后台: /admin 路径访问`);

    console.log('\n🔧 服务器配置:');
    console.log(`   - 签名验证: HMAC-SHA256 (${config.crypto.hmacKey.substring(0, 10)}...)`);
    console.log(`   - 响应加密: AES-256-CBC (${config.crypto.aesKey.substring(0, 10)}...)`);
    console.log(`   - 限流保护: ${config.security.rateLimit.max}请求/${config.security.rateLimit.windowMs / 1000}秒`);
    console.log(`   - CORS配置: ${config.security.cors.origin.join(', ')}`);

    console.log('\n======================================');
    console.log('🚀 服务器启动完成！');
    console.log('📍 单端口统一架构 (API + 管理后台)');
    console.log('======================================');
    console.log(`\n📡 服务访问地址: http://localhost:${PORT}`);
    console.log(`   • API端点: http://localhost:${PORT}/api/*`);
    console.log(`   • 管理后台: http://localhost:${PORT}/admin`);
    console.log(`   • 健康检查: http://localhost:${PORT}/health`);
    console.log(`\n🔑 管理密码: 199411.lin`);
    console.log('======================================');

    // 优雅关闭处理
    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);
    
    // 未捕获异常处理（防止服务器崩溃）
    process.on('uncaughtException', (error) => {
      console.error('\n❌ 未捕获的异常:', error);
      console.error('堆栈:', error.stack);
      console.log('⚠️  服务器继续运行...\n');
      // 不退出服务器，继续运行
    });
    
    process.on('unhandledRejection', (reason, promise) => {
      console.error('\n❌ 未处理的 Promise 拒绝:', reason);
      console.log('Promise:', promise);
      console.log('⚠️  服务器继续运行...\n');
      // 不退出服务器，继续运行
    });

    function gracefulShutdown() {
      console.log('\n📥 收到关闭信号，正在优雅关闭服务器...');
      
      httpServer.close(() => {
        console.log('✅ HTTP服务器已关闭（API + 管理后台）');
      });
      
      // 停止账号池同步服务
      if (accountPoolSync) {
        accountPoolSync.stop().then(() => {
          console.log('✅ 账号池同步服务已停止');
        });
      }
      
      // 关闭数据库连接
      const { closeConnections } = require('./config/database');
      closeConnections().then(() => {
        console.log('✅ 数据库连接已关闭');
        process.exit(0);
      });
    }

  } catch (error) {
    console.error('❌ 服务器启动失败:', error);
    process.exit(1);
  }
}

// 如果直接运行此文件，则启动服务器
if (require.main === module) {
  startServers();
}

// 创建服务器实例的工厂函数（用于测试）
function createHttpServer() {
  return httpApp;
}

function createHttpsServer() {
  return httpsApp;
}

// 导出应用和启动函数（用于测试）
module.exports = {
  httpsApp,
  httpApp,
  createHttpServer,
  createHttpsServer,
  startServers,
  config
};
