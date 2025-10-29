// src/routes/getMaxConfig.js - Max权限检查端点路由
// 严格按照架构文件.md和api_get_max_config拦截数据标准实现

const express = require('express');
const router = express.Router();

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const PermissionEngine = require('../engines/permissionEngine');
const CodePatchEngine = require('../engines/codePatchEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');

// 创建引擎实例
const cdkEngine = new CDKEngine();
const permissionEngine = new PermissionEngine(mysqlPool, redis);
const codePatchEngine = new CodePatchEngine(permissionEngine);

/**
 * CursorMax配置获取端点处理器
 * 端点: POST /api/get_max_config
 * 协议: HTTPS
 * 参数: cdk, device_code, timestamp, version, sign (5参数签名)
 * 响应格式: 明文JSON（不加密）
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 参数验证
    const { cdk, device_code, timestamp, version } = req.body;
    
    if (!cdk || !device_code || !timestamp || !version) {
      return res.status(400).json({
        code: 400,
        status: 'error',
        message: 'Missing required parameters',
        success: false,
        required: ['cdk', 'device_code', 'timestamp', 'version', 'sign']
      });
    }

    // 2. CDK验证
    const cdkValidation = cdkEngine.validateCDK(cdk);
    if (!cdkValidation.valid) {
      return res.status(400).json({
        code: 400,
        status: 'error',
        message: 'Invalid CDK format',
        success: false,
        errors: cdkValidation.errors
      });
    }

    // 3. 检查用户是否已激活
    const userQuery = `SELECT id, cdk_type FROM users WHERE cdk = ?`;
    const [userRows] = await mysqlPool.execute(userQuery, [cdk]);
    
    if (userRows.length === 0) {
      return res.status(401).json({
        code: 401,
        status: 'error',
        message: 'CDK not activated',
        success: false
      });
    }

    const user = userRows[0];

    // 4. 检查CursorMax功能权限（核心权限检查）
    const maxPermission = await permissionEngine.checkPermission(cdk, 'cursor_max', {
      version: version,
      deviceCode: device_code
    });

    if (!maxPermission.allowed) {
      // 权限不足响应（严格匹配api_get_max_config拦截数据格式）
      const permissionDeniedResponse = {
        code: 403,
        status: "error",
        message: "🤖MAX模型 | 仅对【月/季/年卡】用户开放",
        success: false
      };

      // 记录权限拒绝日志
      const logQuery = `
        INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      
      const logParams = JSON.stringify({
        cdk: cdk,
        cdk_type: user.cdk_type,
        device_code: device_code,
        version: version,
        permission_denied: true,
        reason: 'insufficient_permissions'
      });

      try {
        await mysqlPool.execute(logQuery, [
          'get_max_config',
          user.id,
          device_code,
          req.ip,
          logParams,
          403,
          Date.now() - startTime
        ]);
      } catch (logError) {
        console.error('Failed to log permission denied:', logError);
      }

      // 返回403错误 - 直接返回JSON（不经过加密中间件）
      return res.status(403).json(permissionDeniedResponse);
    }

    // 5. 生成Max配置响应（权限充足时）
    const maxConfigResponse = await codePatchEngine.generateMaxConfigResponse(cdk, version, device_code);
    
    if (!maxConfigResponse.success) {
      return res.status(500).json({
        code: 500,
        status: 'error',
        message: 'Failed to generate Max configuration',
        success: false,
        error: maxConfigResponse.error
      });
    }

    // 6. 构造成功响应数据（使用codePatchEngine返回的正确数据）
    // 注意：nonce和timestamp由encryptionHandler统一生成并自动添加
    // 直接构造格式化的JSON字符串（像cookies一样，不使用JSON.stringify）
    const modification = maxConfigResponse.data.config.modifications[0];
    const maxConfigData = {
      config: `{\r\n    "modifications": [\r\n        {\r\n            "originalCode": "${modification.originalCode}",\r\n            "modifiedCode": "${modification.modifiedCode}"\r\n        }\r\n    ]\r\n}`
    };

    // 7. 记录成功日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      cdk_type: user.cdk_type,
      device_code: device_code,
      version: version,
      permission_granted: true,
      modifications_count: 1
    });

    try {
      await mysqlPool.execute(logQuery, [
        'get_max_config',
        user.id,
        device_code,
        req.ip,
        logParams,
        200,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log success:', logError);
    }

    // 8. 返回加密的JSON响应（通过encryptionHandler中间件自动处理）
    // 注意：encryptionHandler会自动添加code, message, status字段
    return res.json(maxConfigData);

  } catch (error) {
    console.error('Get max config endpoint error:', error);
    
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
        'get_max_config',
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
      status: 'error',
      message: 'Internal server error',
      success: false,
      error: error.message
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'get_max_config',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    params: 5,
    signature: 'HMAC-SHA256',
    encryption: '❌ 明文JSON响应',
    description: 'CursorMax配置获取 - 代码修改指令',
    permissionRequired: '月卡/季卡用户',
    timestamp: Date.now()
  });
});

module.exports = router;
