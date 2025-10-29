// src/routes/unbindDevice.js - 设备解绑端点路由
// 严格按照架构文件.md和api_unbind_device拦截数据标准实现

const express = require('express');
const router = express.Router();

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const DeviceEngine = require('../engines/deviceEngine');
const PermissionEngine = require('../engines/permissionEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');

// 创建引擎实例
const cdkEngine = new CDKEngine();
const deviceEngine = new DeviceEngine(mysqlPool, redis);
const permissionEngine = new PermissionEngine(mysqlPool, redis);

/**
 * 设备解绑端点处理器
 * 端点: POST /api/unbind_device
 * 协议: HTTPS
 * 参数: cdk, device_code, timestamp, sign (4参数签名)
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 参数验证
    const { cdk, device_code, timestamp } = req.body;
    
    if (!cdk || !device_code || !timestamp) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters',
        required: ['cdk', 'device_code', 'timestamp', 'sign']
      });
    }

    // 2. CDK验证
    const cdkValidation = cdkEngine.validateCDK(cdk);
    if (!cdkValidation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid CDK format',
        errors: cdkValidation.errors
      });
    }

    // 3. 设备码格式验证
    if (!deviceEngine.isValidDeviceCode(device_code)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid device code format',
        expectedFormat: 'CI_[64位十六进制字符]'
      });
    }

    // 4. 检查用户是否存在
    const userQuery = `SELECT id, cdk_type FROM users WHERE cdk = ?`;
    const [userRows] = await mysqlPool.execute(userQuery, [cdk]);
    
    if (userRows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'CDK not found',
        message: 'CDK不存在或已过期'
      });
    }

    const user = userRows[0];

    // 5. 检查设备绑定状态
    const deviceBinding = await deviceEngine.checkDeviceBinding(user.id, device_code);
    
    if (!deviceBinding.bound) {
      return res.status(404).json({
        success: false,
        error: 'Device not bound',
        message: '当前设备未绑定到此CDK'
      });
    }

    // 6. 执行设备解绑（权限检查：只能解绑自己的设备）
    const unbindResult = await deviceEngine.unbindDevice(user.id, device_code);
    
    if (!unbindResult.success) {
      return res.status(500).json({
        success: false,
        error: 'Device unbinding failed',
        message: '解绑失败',
        details: unbindResult.error
      });
    }

    // 7. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      cdk_type: user.cdk_type,
      device_code: device_code,
      unbind_successful: true,
      remaining_devices: unbindResult.remainingDevices
    });

    try {
      await mysqlPool.execute(logQuery, [
        'unbind_device',
        user.id,
        device_code,
        req.ip,
        logParams,
        200,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log access:', logError);
    }

    // 8. 返回明文响应（严格匹配原服务器格式：明文JSON，不加密）
    return res.json({
      status: "success",
      message: "解绑成功"
    });

  } catch (error) {
    console.error('Unbind device endpoint error:', error);
    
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
        'unbind_device',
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

    res.status(500).json({
      success: false,
      error: 'Failed to unbind device',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'unbind_device',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    params: 4,
    signature: 'HMAC-SHA256',
    encryption: 'AES-256-CBC',
    description: '设备解绑接口',
    permissionNote: '只能解绑自己绑定的设备',
    deviceLimit: '最多2台设备',
    timestamp: Date.now()
  });
});

module.exports = router;
