// src/routes/getCode.js - 文件验证端点路由
// 严格按照架构文件.md和api_get_code拦截数据标准实现

const express = require('express');
const router = express.Router();

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const FileEngine = require('../engines/fileEngine');
const PermissionEngine = require('../engines/permissionEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');

// 创建引擎实例
const cdkEngine = new CDKEngine();
const fileEngine = new FileEngine(mysqlPool, redis);
const permissionEngine = new PermissionEngine(mysqlPool, redis);

/**
 * 智能文件获取/验证端点处理器
 * 端点: POST /api/get_code
 * 协议: HTTPS
 * 
 * 🔥 工作原理：
 * - 客户端发送: cdk, client_hashes, device_code, timestamp, version, sign
 * - client_hashes: 客户端本地文件的哈希值
 *   - 首次激活/清空缓存: client_hashes 为空对象 {} 或空哈希
 *   - 日常使用/重置: client_hashes 包含实际哈希值
 * 
 * 🎯 智能响应策略：
 * - 对比客户端哈希 vs 服务器哈希
 * - 只返回需要更新的文件内容
 * - 哈希一致的文件不返回内容（节省流量）
 * 
 * 响应格式: 明文JSON（不加密）
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 基础参数验证（支持 client_restore_hashes 和 client_hashes）
    const { 
      cdk, 
      client_hashes = {}, 
      client_restore_hashes,
      device_code, 
      timestamp, 
      version, 
      max_status 
    } = req.body;
    
    // 优先使用 client_restore_hashes（新版本），兼容 client_hashes（旧版本）
    const effectiveClientHashes = client_restore_hashes || client_hashes || {};
    
    console.log(`\n📦 收到 get_code 请求`);
    console.log(`   客户端哈希字段: ${client_restore_hashes ? 'client_restore_hashes' : 'client_hashes'}`);
    console.log(`   客户端哈希数量: ${Object.keys(effectiveClientHashes).length}`);
    
    if (!cdk || !device_code || !version || !timestamp) {
      return res.status(400).json({
        code: 400,
        message: 'Missing required parameters',
        success: false,
        required: ['cdk', 'device_code', 'timestamp', 'version', 'sign']
      });
    }

    // 2. 版本支持检查（严格按照架构文件.md规则）
    if (!fileEngine.isVersionSupported(version)) {
      // 版本不兼容响应（完全匹配api_get_code拦截数据格式）
      const versionErrorResponse = {
        code: 404,
        message: "目前仅支持Cursor：1.1.3、1.0.0 到 1.7.99版本"
      };

      // 记录版本错误日志
      const logQuery = `
        INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      
      const logParams = JSON.stringify({
        cdk: cdk,
        version: version,
        error: 'version_not_supported'
      });

      try {
        await mysqlPool.execute(logQuery, [
          'get_code',
          null,
          device_code,
          req.ip,
          logParams,
          404,
          Date.now() - startTime
        ]);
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

    // 5. 验证文件哈希格式
    const hashValidation = fileEngine.validateFileHashes(effectiveClientHashes);
    
    if (!hashValidation.valid) {
      return res.status(400).json({
        code: 400,
        message: 'Invalid file hashes format',
        success: false,
        errors: hashValidation.errors
      });
    }

    // 6. 智能文件获取/验证处理（严格按照原服务器逻辑）
    // - 如果 client_restore_hashes/client_hashes 为空对象：返回所有文件（首次激活场景）
    // - 如果哈希不一致：只返回需要更新的文件（增量更新场景）
    // - 如果所有哈希一致：返回空 files 对象
    console.log('🎯 执行原服务器哈希比较逻辑...');
    
    const processingResult = await fileEngine.processFileVerification(
      user.id,
      device_code,
      version,
      effectiveClientHashes
    );
    
    const verificationResult = processingResult;

    // 7. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      device_code: device_code,
      version: version,
      hash_field: client_restore_hashes ? 'client_restore_hashes' : 'client_hashes',
      client_hashes_count: Object.keys(effectiveClientHashes).length,
      max_status: max_status,
      result: verificationResult.success ? 'success' : 'failed'
    });

    try {
      await mysqlPool.execute(logQuery, [
        'get_code',
        user.id,
        device_code,
        req.ip,
        logParams,
        verificationResult.success ? 200 : 400,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log access:', logError);
    }

    // 8. 返回智能响应结果（明文JSON响应）
    if (verificationResult.success) {
      // 成功响应格式
      res.status(200).json({
        code: 200,
        data: verificationResult.data,  // { file_hashes: {...}, files: {...}, version: "1.6.35" }
        message: "获取成功",
        success: true
      });
    } else {
      // 失败响应格式
      res.status(verificationResult.code).json({
        code: verificationResult.code,
        message: verificationResult.message,
        success: false
      });
    }

  } catch (error) {
    console.error('Get code endpoint error:', error);
    
    // 记录错误日志
    const errorLogQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const errorParams = JSON.stringify({
      cdk: req.body.cdk,
      error: error.message,
      timestamp: Date.now()
    });

    try {
      await mysqlPool.execute(errorLogQuery, [
        'get_code',
        null,
        req.body.device_code,
        req.ip,
        errorParams,
        500,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log error:', logError);
    }

    // 错误响应（明文JSON格式）
    res.status(500).json({
      code: 500,
      message: 'Smart file processing failed',
      success: false,
      error: error.message
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'get_code',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    mode: '原服务器逻辑 - 智能增量更新',
    params: {
      required: ['cdk', 'device_code', 'timestamp', 'version', 'sign'],
      optional: ['client_hashes', 'client_restore_hashes', 'max_status']
    },
    signature: 'HMAC-SHA256 (cdk + version + timestamp)',
    encryption: '❌ 明文JSON响应',
    description: '智能文件获取接口 - 严格按照原服务器逻辑实现',
    features: [
      '✅ 支持 client_restore_hashes（新版本）和 client_hashes（旧版本）',
      '✅ 空对象或无字段：返回所有文件',
      '✅ 哈希不一致：只返回不一致的文件',
      '✅ 所有哈希一致：返回空 files 对象',
      '✅ file_hashes 始终返回服务器真实哈希值'
    ],
    logic: {
      emptyOrNoField: '返回所有4个文件',
      mismatch: '只返回哈希不一致的文件',
      allMatch: '返回空对象 files: {}'
    },
    supportedVersions: {
      special: ['1.1.3'],
      range: '1.0.0 - 1.7.99'
    },
    timestamp: Date.now()
  });
});

module.exports = router;
