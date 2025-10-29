// src/routes/refreshAuth.js - 无感换号端点路由
// 严格按照架构文件.md和api_refresh_auth拦截数据标准实现

const express = require('express');
const router = express.Router();

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const AccountPoolEngine = require('../engines/accountPoolEngine');
const PointsEngine = require('../engines/pointsEngine');
const JWTEngine = require('../engines/jwtEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');
const config = require('../config');  // 添加config导入

// 创建引擎实例
const cdkEngine = new CDKEngine();
const accountPoolEngine = new AccountPoolEngine(mysqlPool, redis);
const pointsEngine = new PointsEngine(mysqlPool, redis);

// JWT引擎将在获取到accountPoolEngine后创建
let jwtEngine;

/**
 * 无感换号端点处理器
 * 端点: POST /api/refresh_auth
 * 协议: HTTPS
 * 参数: cdk, device_code, timestamp, sign (4参数签名)
 * 新增参数: version, forced
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 参数验证
    const { cdk, device_code, version, forced, timestamp } = req.body;
    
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
    const userQuery = `SELECT id, points, email FROM users WHERE cdk = ?`;
    const [userRows] = await mysqlPool.execute(userQuery, [cdk]);
    
    if (userRows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: '请先激活CDK'
      });
    }

    const user = userRows[0];
    const currentEmail = user.email;

    // 4. 验证换号权限（积分检查）
    const switchPermission = await accountPoolEngine.validateSwitchPermission(cdk);
    
    if (!switchPermission.valid) {
      return res.status(403).json({
        status: 'error',
        message: `积分不足，需要${switchPermission.requiredPoints || 100}积分，当前仅有${switchPermission.currentPoints || user.points}积分`
      });
    }

    // 5. 执行积分扣除（事务安全）
    const pointsDeductionResult = await pointsEngine.deductPoints(cdk, 100, '无感换号积分消耗');
    
    if (!pointsDeductionResult.success) {
      return res.status(500).json({
        status: 'error',
        message: '积分扣除失败，请稍后重试'
      });
    }

    // 6. 执行无感换号（账号池切换）
    console.log('开始执行账号切换...');
    const switchResult = await accountPoolEngine.switchAccount(cdk, forced || false);
    console.log('账号切换结果:', JSON.stringify(switchResult, null, 2));
    
    if (!switchResult.success) {
      // 换号失败，退还积分
      try {
        await pointsEngine.addPoints(cdk, 100, '无感换号失败积分退还');
        console.log('✅ 已退还100积分');
      } catch (refundError) {
        console.error('❌ 积分退还失败:', refundError);
      }
      
      return res.status(500).json({
        status: 'error',
        message: '账号切换失败，请稍后重试'
      });
    }

    // 7. 更新用户邮箱记录和相关统计
    const updateUserQuery = `
      UPDATE users 
      SET email = ?, 
          updated_at = NOW()
      WHERE id = ?
    `;
    await mysqlPool.execute(updateUserQuery, [switchResult.currentEmail, user.id]);

    // 7.1. 记录积分交易历史（无感换号消费记录）
    const pointsTransactionQuery = `
      INSERT INTO points_transactions (user_id, transaction_type, amount, balance_before, balance_after, description, created_at)
      VALUES (?, 'switch_account', 100, ?, ?, '无感换号积分消耗', NOW())
    `;
    
    try {
      await mysqlPool.execute(pointsTransactionQuery, [
        user.id,
        user.points, // 消费前余额
        pointsDeductionResult.currentPoints // 消费后余额
      ]);
    } catch (transactionLogError) {
      console.error('Failed to log points transaction:', transactionLogError);
      // 不影响主流程，继续执行
    }

    // 7.5. 初始化JWT引擎（如果尚未初始化）
    if (!jwtEngine) {
      jwtEngine = new JWTEngine(config.jwt.secret, accountPoolEngine);
    }

    // 7.6. 为新邮箱生成新的JWT令牌（关键：每个邮箱对应独特的Auth0用户ID）
    console.log('开始生成JWT令牌...');
    const jwtResult = await jwtEngine.generateJWT(cdk);
    console.log('JWT生成结果:', JSON.stringify(jwtResult, null, 2));
    
    if (!jwtResult.success) {
      // JWT生成失败，退还积分
      try {
        await pointsEngine.addPoints(cdk, 100, '无感换号JWT生成失败积分退还');
        console.log('✅ 已退还100积分');
      } catch (refundError) {
        console.error('❌ 积分退还失败:', refundError);
      }
      
      return res.status(500).json({
        status: 'error',
        message: 'JWT令牌生成失败，请稍后重试'
      });
    }

    // 8. 构造无感换号响应数据（严格匹配api_refresh_auth拦截数据格式）
    // 注意：nonce和timestamp由encryptionHandler统一生成并自动添加到加密数据中
    const refreshResponseData = {
      cookies: `[{'name': 'WorkosCursorSessionToken', 'value': '${jwtResult.cookie.value}', 'domain': 'www.cursor.com'}, {'name': 'NEXT_LOCALE', 'value': 'cn', 'domain': 'www.cursor.com'}]`,
      email: switchResult.currentEmail,              // 新分配的邮箱
      points: pointsDeductionResult.currentPoints    // 扣费后剩余积分
    };

    // 9. 构造成功消息（匹配拦截数据的HTML格式）
    const successMessage = `无感换号成功，已扣除100积分<br><div style="color: #666;font-size: 13px;margin-top: 10px;padding: 8px;background-color: #f5dcdc;border-radius: 4px;">💡 无感换号对接的是号池，不要管Cursor登录的号变没变，请直接使用！</div>`;

    // 10. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      device_code: device_code,
      version: version,
      forced: forced || false,
      fromEmail: currentEmail,
      toEmail: switchResult.currentEmail,
      pointsDeducted: 100,
      remainingPoints: pointsDeductionResult.currentPoints
    });

    try {
      await mysqlPool.execute(logQuery, [
        'refresh_auth',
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

    // 11. 返回AES加密响应（严格匹配实际拦截数据格式）
    // 需要加密的数据（不包含message和deviceUnbound）
    const dataToEncrypt = {
      cookies: refreshResponseData.cookies,
      email: refreshResponseData.email,
      points: refreshResponseData.points
    };
    
    // 完整响应格式（由encryptionHandler中间件处理加密）
    const finalResponse = {
      status: 'success',
      message: successMessage,
      data: {
        deviceUnbound: false,
        ...dataToEncrypt  // 这部分会被中间件加密
      }
    };

    // 由encryptionHandler中间件自动处理AES加密
    return res.json(finalResponse);

  } catch (error) {
    console.error('Refresh auth endpoint error:', error);
    
    // 尝试退还已扣除的积分
    if (req.body.cdk) {
      try {
        await pointsEngine.addPoints(req.body.cdk, 100, '无感换号异常失败积分退还');
        console.log('✅ 已退还100积分');
      } catch (refundError) {
        console.error('❌ 积分退还失败:', refundError);
      }
    }
    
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
        'refresh_auth',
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
      message: '无感换号失败，请稍后重试'
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'refresh_auth',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    params: {
      required: ['cdk', 'device_code', 'timestamp', 'sign'],
      optional: ['version', 'forced']
    },
    signature: 'HMAC-SHA256',
    encryption: 'AES-256-CBC (data字段加密)',
    description: '无感换号核心接口 - 账号池循环分配',
    cost: '100积分/次（所有卡类统一）',
    responseFormat: {
      success: {
        status: 'success',
        message: '操作结果消息（HTML格式）',
        data: {
          deviceUnbound: false,
          encrypted: '加密的cookies/email/points',
          iv: 'AES初始化向量',
          nonce: '随机nonce',
          sign: 'HMAC签名',
          timestamp: '时间戳'
        }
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
