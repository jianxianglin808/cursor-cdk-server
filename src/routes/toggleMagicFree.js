// src/routes/toggleMagicFree.js - 免魔法切换端点路由
// 严格按照架构文件.md和api_toggle_magic_free_mode拦截数据标准实现

const express = require('express');
const router = express.Router();

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const PermissionEngine = require('../engines/permissionEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');

// 创建引擎实例
const cdkEngine = new CDKEngine();
const permissionEngine = new PermissionEngine(mysqlPool, redis);

/**
 * 免魔法模式切换端点处理器
 * 端点: POST /api/toggle_magic_free_mode
 * 协议: HTTPS
 * 参数: cdk, device_code, enabled, timestamp, sign
 * 权限要求: 仅Pro版用户（DAYPRO, WEEKPRO, MONTHPRO, QUARTERPRO）
 * 响应格式: 明文JSON（不加密）
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 参数验证
    const { cdk, device_code, enabled, timestamp } = req.body;
    
    if (!cdk || !device_code || !timestamp) {
      return res.status(400).json({
        status: 'error',
        message: '缺少必填参数'
      });
    }

    // 2. CDK验证
    const cdkValidation = cdkEngine.validateCDK(cdk);
    if (!cdkValidation.valid) {
      return res.status(400).json({
        status: 'error',
        message: 'CDK格式错误'
      });
    }

    // 3. 检查用户是否存在
    const userQuery = `SELECT id, cdk_type, magic_free_enabled FROM users WHERE cdk = ?`;
    const [userRows] = await mysqlPool.execute(userQuery, [cdk]);
    
    if (userRows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: '请先激活CDK'
      });
    }

    const user = userRows[0];
    const currentMagicFreeStatus = user.magic_free_enabled;

    // 4. 检查免魔法功能权限（仅Pro版用户）
    const magicFreePermission = await permissionEngine.checkPermission(cdk, 'magic_free');
    
    if (!magicFreePermission.allowed) {
      return res.status(403).json({
        status: 'error',
        message: '免魔法功能仅对Pro版用户开放'
      });
    }

    // 5. 设置免魔法模式状态（根据用户输入的enabled参数）
    const newMagicFreeStatus = Boolean(enabled);
    
    const updateQuery = `UPDATE users SET magic_free_enabled = ?, updated_at = NOW() WHERE id = ?`;
    const [updateResult] = await mysqlPool.execute(updateQuery, [newMagicFreeStatus, user.id]);
    
    if (updateResult.affectedRows === 0) {
      return res.status(500).json({
        status: 'error',
        message: '更新免魔法模式失败，请稍后重试'
      });
    }

    // 6. 生成切换结果消息（严格匹配api_toggle_magic_free_mode拦截数据格式）
    let resultMessage;
    
    if (newMagicFreeStatus) {
      // 开启模式：HTML格式消息
      resultMessage = `免魔法模式已开启，重启Cursor生效！<br><div style="color: #666;font-size: 13px;margin-top: 10px;padding: 8px;background-color: #f5dcdc;border-radius: 4px;">💡 如果还报错锁国区：<strong style="color: #ff0000;">Model not available</strong>，请尝试多问答几次！</div>`;
    } else {
      // 关闭模式：纯文本消息
      resultMessage = "免魔法模式已关闭，必须挂魔法才可使用！";
    }

    // 7. 构造切换响应数据（严格匹配实际拦截数据格式）
    const toggleResponseData = {
      status: 'success',
      message: resultMessage,
      data: {
        enabled: newMagicFreeStatus ? 1 : 0
      }
    };

    // 8. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      cdk_type: user.cdk_type,
      device_code: device_code,
      previous_state: currentMagicFreeStatus,
      new_state: newMagicFreeStatus,
      action: newMagicFreeStatus ? 'enable' : 'disable'
    });

    try {
      await mysqlPool.execute(logQuery, [
        'toggle_magic_free_mode',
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

    // 9. 返回明文JSON响应（严格匹配实际拦截数据格式）
    return res.status(200).json(toggleResponseData);

  } catch (error) {
    console.error('Toggle magic free mode endpoint error:', error);
    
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
        'toggle_magic_free_mode',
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
      status: 'error',
      message: '免魔法模式切换失败，请稍后重试'
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'toggle_magic_free_mode',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    params: {
      required: ['cdk', 'device_code', 'enabled', 'timestamp', 'sign']
    },
    signature: 'HMAC-SHA256',
    encryption: '❌ 明文JSON响应',
    description: '免魔法模式切换接口',
    permissionRequired: '仅Pro版用户 (DAYPRO/WEEKPRO/MONTHPRO/QUARTERPRO)',
    allowedTypes: ['DAYPRO', 'WEEKPRO', 'MONTHPRO', 'QUARTERPRO'],
    deniedTypes: ['DAY', 'WEEK', 'MONTH', 'QUARTER'],
    responseFormat: {
      success: {
        status: 'success',
        message: '操作结果消息（HTML格式）',
        data: { enabled: '0或1' }
      },
      error: {
        status: 'error',
        message: '错误消息'
      }
    },
    timestamp: Date.now()
  });
});

module.exports = router;
