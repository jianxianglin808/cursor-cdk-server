// src/routes/getRestoreCode.js - 还原代码获取端点路由
// 对应"停用插件"按钮功能

const express = require('express');
const router = express.Router();

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const FileEngine = require('../engines/fileEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');

// 创建引擎实例
const cdkEngine = new CDKEngine();
const fileEngine = new FileEngine(mysqlPool, redis);

/**
 * 智能还原代码获取/验证端点处理器
 * 端点: POST /api/get_restore_code
 * 协议: HTTPS
 * 
 * 🔥 工作原理：
 * - 客户端发送: cdk, client_restore_hashes, device_code, timestamp, version, sign
 * - client_restore_hashes: 客户端本地还原文件的哈希值
 *   - 首次停用/清空缓存: client_restore_hashes 为空对象 {} 或空哈希
 *   - 日常停用: client_restore_hashes 包含实际哈希值
 * 
 * 🎯 智能响应策略：
 * - 对比客户端哈希 vs 服务器哈希
 * - 只返回需要更新的还原文件内容
 * - 哈希一致的文件不返回内容（节省流量）
 * 
 * 响应格式: 明文JSON（不加密）
 * 
 * 文件映射：
 *   r1 -> f1_extensionDist.js 原版代码
 *   r2 -> f3_workbench.js 原版代码
 *   r3 -> f4_extensionHost.js 原版代码
 *   注意：只有3个还原文件，没有 f2_main.js 的还原版本
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 基础参数验证
    const { cdk, client_restore_hashes = {}, device_code, timestamp, version } = req.body;
    
    console.log(`\n📦 [get_restore_code] 收到还原代码请求`);
    console.log(`   客户端还原哈希数量: ${Object.keys(client_restore_hashes).length}`);
    
    if (!cdk || !device_code || !version || !timestamp) {
      return res.status(400).json({
        code: 400,
        message: 'Missing required parameters',
        success: false,
        required: ['cdk', 'device_code', 'timestamp', 'version', 'sign']
      });
    }

    // 2. 版本支持检查
    if (!fileEngine.isVersionSupported(version)) {
      const versionErrorResponse = {
        code: 404,
        message: "目前仅支持Cursor：1.1.3、1.0.0 到 1.7.99版本"
      };

      // 记录版本错误日志
      try {
        await mysqlPool.execute(
          `INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            'get_restore_code',
            null,
            device_code,
            req.ip,
            JSON.stringify({ cdk, version, error: 'version_not_supported' }),
            404,
            Date.now() - startTime
          ]
        );
      } catch (logError) {
        console.error('Failed to log version error:', logError);
      }

      return res.status(404).json(versionErrorResponse);
    }

    // 3. CDK验证
    const cdkValidation = cdkEngine.validateCDK(cdk);
    if (!cdkValidation.valid) {
      return res.status(400).json({
        code: 400,
        message: 'Invalid CDK format',
        success: false,
        errors: cdkValidation.errors
      });
    }

    // 4. 检查用户是否已激活
    const userQuery = `SELECT id FROM users WHERE cdk = ?`;
    const [userRows] = await mysqlPool.execute(userQuery, [cdk]);
    
    if (userRows.length === 0) {
      return res.status(401).json({
        code: 401,
        message: 'CDK not activated',
        success: false
      });
    }

    const user = userRows[0];

    // 5. 验证还原文件哈希格式
    const hashValidation = fileEngine.validateRestoreFileHashes(client_restore_hashes);
    
    if (!hashValidation.valid) {
      return res.status(400).json({
        code: 400,
        message: 'Invalid restore file hashes format',
        success: false,
        errors: hashValidation.errors
      });
    }

    // 6. 智能还原文件获取/验证处理
    // - 如果 client_restore_hashes 为空对象：返回所有还原文件（首次停用场景）
    // - 如果 client_restore_hashes 有值：只返回需要更新的还原文件（增量更新场景）
    console.log('🎯 执行智能还原文件处理逻辑...');
    
    const processingResult = await fileEngine.processRestoreFileVerification(
      user.id,
      device_code,
      version,
      client_restore_hashes
    );

    // 7. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      device_code: device_code,
      version: version,
      client_restore_hashes_count: Object.keys(client_restore_hashes).length,
      result: processingResult.success ? 'success' : 'failed'
    });

    try {
      await mysqlPool.execute(logQuery, [
        'get_restore_code',
        user.id,
        device_code,
        req.ip,
        logParams,
        processingResult.success ? 200 : 400,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log access:', logError);
    }

    // 8. 返回智能响应结果（明文JSON响应）
    if (processingResult.success) {
      // 成功响应格式
      res.status(200).json({
        code: 200,
        data: processingResult.data,  // { file_hashes: {...}, files: {...}, version: "1.7.12" }
        message: "获取成功",
        success: true
      });
    } else {
      // 失败响应格式
      res.status(processingResult.code).json({
        code: processingResult.code,
        message: processingResult.message,
        success: false
      });
    }

  } catch (error) {
    console.error('Get restore code endpoint error:', error);
    
    // 记录错误日志
    try {
      await mysqlPool.execute(
        `INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          'get_restore_code',
          null,
          req.body.device_code,
          req.ip,
          JSON.stringify({ cdk: req.body.cdk, error: error.message, timestamp: Date.now() }),
          500,
          Date.now() - startTime
        ]
      );
    } catch (logError) {
      console.error('Failed to log error:', logError);
    }

    // 错误响应（明文JSON格式）
    res.status(500).json({
      code: 500,
      message: 'Smart restore file processing failed',
      success: false,
      error: error.message
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'get_restore_code',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    mode: '智能增量还原',
    params: {
      required: ['cdk', 'device_code', 'timestamp', 'version', 'sign'],
      optional: ['client_restore_hashes']
    },
    signature: 'HMAC-SHA256',
    encryption: '❌ 明文JSON响应',
    description: '智能还原代码获取接口 - 根据客户端哈希返回需要还原的文件',
    features: [
      '客户端无哈希（首次停用）：返回所有还原文件',
      '客户端有哈希（日常停用）：只返回差异文件'
    ],
    restoreFiles: {
      r1: 'f1_extensionDist.js 原版',
      r2: 'f3_workbench.js 原版',
      r3: 'f4_extensionHost.js 原版'
    },
    note: '只有3个还原文件，没有 f2_main.js 的还原版',
    supportedVersions: {
      special: ['1.1.3'],
      range: '1.0.0 - 1.7.99'
    },
    timestamp: Date.now()
  });
});

module.exports = router;

