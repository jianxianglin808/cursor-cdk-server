// src/routes/activate.js - CDK激活端点路由
// 严格按照架构文件.md和api_activate拦截数据标准实现

const express = require('express');
const router = express.Router();

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const AccountPoolEngine = require('../engines/accountPoolEngine');
const PointsEngine = require('../engines/pointsEngine');
const DeviceEngine = require('../engines/deviceEngine');
const JWTEngine = require('../engines/jwtEngine');
const ConfigEngine = require('../engines/configEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');
const config = require('../config');  // 添加config导入

// 创建引擎实例
const cdkEngine = new CDKEngine();
const accountPoolEngine = new AccountPoolEngine(mysqlPool, redis);
const pointsEngine = new PointsEngine(mysqlPool, redis);
const deviceEngine = new DeviceEngine(mysqlPool, redis);
const configEngine = new ConfigEngine(mysqlPool, redis);

// JWT引擎将在获取到accountPoolEngine后创建
let jwtEngine;

/**
 * CDK激活端点处理器
 * 端点: POST /api/activate
 * 协议: HTTPS
 * 参数: author_id, cdk, device_code, timestamp, version, sign (6参数签名)
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 参数验证
    const { author_id, cdk, device_code, timestamp, version } = req.body;
    
    if (!author_id || !cdk || !device_code || !version) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters',
        required: ['author_id', 'cdk', 'device_code', 'timestamp', 'version', 'sign']
      });
    }

    // 2. CDK格式验证和解析
    const cdkValidation = cdkEngine.validateCDK(cdk);
    if (!cdkValidation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid CDK format',
        errors: cdkValidation.errors
      });
    }

    const cdkInfo = cdkValidation.info;
    
    // 3. 设备码格式验证
    if (!deviceEngine.isValidDeviceCode(device_code)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid device code format',
        expectedFormat: 'CI_[64位十六进制字符]'
      });
    }

    // 4. 🔑 检查CDK是否在库存中存在（关键验证步骤）
    const cdkInventoryQuery = `SELECT id, cdk_type, is_used, used_by FROM generated_cdks WHERE cdk_code = ?`;
    const [cdkInventoryRows] = await mysqlPool.execute(cdkInventoryQuery, [cdk]);
    
    if (cdkInventoryRows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'CDK不存在于系统库存中',
        message: '请检查CDK是否正确或联系管理员'
      });
    }
    
    const cdkInventory = cdkInventoryRows[0];
    
    // 验证CDK类型一致性
    if (cdkInventory.cdk_type !== cdkInfo.type) {
      return res.status(400).json({
        success: false,
        error: 'CDK类型不匹配',
        expectedType: cdkInfo.type,
        actualType: cdkInventory.cdk_type
      });
    }

    // 5. 检查CDK激活状态（CDK是真正的用户标识）
    let user;
    let isExisting = false;
    
    // 检查该CDK是否已经激活过
    const existingQuery = `SELECT * FROM users WHERE cdk = ?`;
    const [existingRows] = await mysqlPool.execute(existingQuery, [cdk]);
    
    if (existingRows.length > 0) {
      // CDK已激活，支持重复激活（换设备等场景）
      user = existingRows[0];
      isExisting = true;
      
      if (cdkEngine.isExpired(user.cdk_type, user.activated_at.getTime())) {
        return res.status(410).json({
          success: false,
          error: 'CDK已过期，无法重复激活',
          message: '已激活的CDK已超过有效期',
          activatedAt: user.activated_at,
          expiresAt: user.expires_at
        });
      } else {
        // 已激活且未过期，允许重复激活（主要用于换设备等场景）
        console.log(`🔄 CDK重复激活: ${cdk}, 剩余时间: ${cdkEngine.getRemainingTime(user.cdk_type, user.activated_at.getTime())}ms`);
      }
    } else {
      // 6. 新CDK首次激活 - 检查CDK使用状态
      if (cdkInventory.is_used) {
        return res.status(409).json({
          success: false,
          error: 'CDK已被其他用户使用',
          message: 'このCDKは既に他のユーザーに使用されています',
          usedBy: cdkInventory.used_by || 'unknown'
        });
      }
    }

    // 7. 设备绑定检查和处理
    let deviceBindingResult;
    
    if (isExisting) {
      // 检查设备是否已绑定
      const deviceBinding = await deviceEngine.checkDeviceBinding(user.id, device_code);
      
      if (!deviceBinding.bound) {
        // 检查设备数量限制（现在方法已经实现）
        const devicePermission = await deviceEngine.checkDeviceBindingPermission(user.id, device_code);
        
        if (!devicePermission.allowed) {
          return res.status(403).json({
            success: false,
            error: devicePermission.errorMessage,
            currentDevices: devicePermission.currentDeviceCount,
            maxDevices: devicePermission.maxDevices
          });
        }
        
        // 绑定新设备
        deviceBindingResult = await deviceEngine.bindDevice(user.id, device_code, version);
        
        if (!deviceBindingResult.success) {
          return res.status(500).json({
            success: false,
            error: 'Device binding failed',
            details: deviceBindingResult.error
          });
        }
      } else {
        // 更新设备最后使用时间
        await deviceEngine.updateDeviceLastUsed(user.id, device_code);
      }
      
      // 🔑 重要：同步用户邮箱为账号池当前邮箱（解决换号后再次激活的邮箱不一致问题）
      try {
        const currentPool = await accountPoolEngine.getAccountPool(cdk);
        if (currentPool && currentPool.emailPool && currentPool.emailPool.length > 0) {
          const currentEmail = currentPool.emailPool[currentPool.currentIndex];
          
          // 如果当前邮箱与数据库中的邮箱不一致，则更新
          if (user.email !== currentEmail) {
            console.log(`🔄 同步邮箱: ${user.email} → ${currentEmail}`);
            const updateEmailQuery = `UPDATE users SET email = ? WHERE id = ?`;
            await mysqlPool.execute(updateEmailQuery, [currentEmail, user.id]);
            user.email = currentEmail; // 更新内存中的用户对象
          }
        }
      } catch (emailSyncError) {
        console.error('邮箱同步失败:', emailSyncError);
        // 不影响主流程，继续执行
      }
    } else {
      // 8. 新CDK激活流程
      const activatedAt = Date.now();
      const expiresAt = cdkEngine.calculateExpiresAt(cdkInfo.type, activatedAt);
      const initialPoints = cdkEngine.getInitialPoints(cdkInfo.type);
      const maxAccounts = cdkEngine.getAccountCount(cdkInfo.type);  // 改名：accountCount → maxAccounts

      // 🔑 优化：先分配账号（事务外），再创建用户（事务内）
      // 这样可以避免临时邮箱，并减少事务持有时间
      
      // 1. 创建账号池（按需分配模式：只分配1个账号）
      const accountPoolResult = await accountPoolEngine.createAccountPool(cdk, cdkInfo.type, maxAccounts);
      
      if (!accountPoolResult.success) {
        return res.status(500).json({
          success: false,
          error: 'Account pool creation failed',
          details: accountPoolResult.error
        });
      }

      // 2. 开始事务（使用真实邮箱）
      const connection = await mysqlPool.getConnection();
      await connection.beginTransaction();

      try {
        // 插入新用户（直接使用真实邮箱，无需临时邮箱）
        const insertUserQuery = `
          INSERT INTO users (author_id, email, cdk, cdk_type, points, initial_points, activated_at, expires_at, magic_free_enabled, is_existing)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        const [userResult] = await connection.execute(insertUserQuery, [
          author_id,
          accountPoolResult.currentEmail,  // ✅ 直接使用真实邮箱
          cdk,
          cdkInfo.type,
          initialPoints,
          initialPoints,
          new Date(activatedAt),
          new Date(expiresAt),
          cdkEngine.isProType(cdkInfo.type), // Pro版默认启用免魔法
          false
        ]);

        const userId = userResult.insertId;

        // 绑定设备（传入现有连接，避免嵌套事务）
        deviceBindingResult = await deviceEngine.bindDevice(userId, device_code, version, connection);
        
        if (!deviceBindingResult.success) {
          await connection.rollback();
          connection.release();
          
          // ⚠️ 回滚账号分配
          await accountPoolEngine.releaseAccount(accountPoolResult.currentAccountId);
          
          return res.status(500).json({
            success: false,
            error: 'Device binding failed during activation',
            details: deviceBindingResult.error
          });
        }

        // 🔑 标记CDK为已使用（关键步骤）
        const markCDKUsedQuery = `
          UPDATE generated_cdks 
          SET is_used = TRUE, used_by = ?, used_at = CURRENT_TIMESTAMP 
          WHERE cdk_code = ?
        `;
        await connection.execute(markCDKUsedQuery, [cdk, cdk]);

        // 提交事务
        await connection.commit();

        // 重新查询用户信息
        const [newUserRows] = await connection.execute('SELECT * FROM users WHERE id = ?', [userId]);
        user = newUserRows[0];

      } catch (error) {
        await connection.rollback();
        
        // ⚠️ 回滚账号分配
        await accountPoolEngine.releaseAccount(accountPoolResult.currentAccountId);
        
        throw new Error(`User activation failed: ${error.message}`);
      } finally {
        connection.release();
      }
    }

    // 7. 初始化JWT引擎（如果尚未初始化）
    if (!jwtEngine) {
      jwtEngine = new JWTEngine(config.jwt.secret, accountPoolEngine);
    }

    // 8. 生成JWT令牌和Cookie
    const jwtResult = await jwtEngine.generateJWT(cdk);
    
    if (!jwtResult.success) {
      return res.status(500).json({
        success: false,
        error: 'JWT generation failed',
        details: jwtResult.error
      });
    }

    // 9. 生成登录提示HTML（匹配拦截数据格式）
    const loginPromptHtml = `
<div class="cursor-login-warning" style="font-size: 14px;">
    <div class="login-header" style="display: flex; align-items: center; gap: 8px; padding: 12px 16px; background-color: #F56143; color: white; border-radius: 8px; margin-bottom: 12px; font-weight: 600;">
        <span style="font-size: 16px;">🔐</span>
        <span>Cursor登录提醒</span>
    </div>
    <div class="login-content" style="padding: 12px 16px; background-color: #FFF3CD; color: #664D03; border-radius: 8px; margin-bottom: 16px;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
            <span style="font-size: 14px; flex-shrink: 0;">👤</span>
            <span>请先登录一个Cursor账号，可以是任意账号</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
            <span style="font-size: 14px; flex-shrink: 0;">🔄</span>
            <span>插件会自动对接后端号池，走的是号池账号</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 14px; flex-shrink: 0;">💬</span>
            <span>登录目的是为了可以正常使用Cursor问答功能</span>
        </div>
    </div>
    <div class="login-confirm" style="color: #dc3545; font-weight: 600; text-align: center; font-size: 14px;">
        请先登录Cursor账号后重新激活
    </div>
</div>`.trim();

    // 10. 构造激活响应数据（严格匹配api_activate拦截数据格式）
    // 注意：nonce和timestamp由encryptionHandler统一生成并自动添加到加密数据中
    const activateResponseData = {
      activatedAt: user.activated_at.toISOString().slice(0, 19).replace('T', ' '),
      boundDevices: deviceBindingResult ? deviceBindingResult.currentDeviceCount : 1,
      cdk: user.cdk,
      cookies: `[{'name': 'WorkosCursorSessionToken', 'value': '${jwtResult.cookie.value}', 'domain': 'www.cursor.com'}, {'name': 'NEXT_LOCALE', 'value': 'cn', 'domain': 'www.cursor.com'}]`,
      email: user.email,
      expiresAt: user.expires_at.toISOString().slice(0, 19).replace('T', ' '),
      isExisting: isExisting,
      loginPromptHtml: loginPromptHtml,
      magicFreeEnabled: Boolean(user.magic_free_enabled),
      message: "激活成功",
      points: user.points,
      source: ""
    };

    // 11. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      version: version,
      isExisting: isExisting,
      boundDevices: activateResponseData.boundDevices
    });

    await mysqlPool.execute(logQuery, [
      'activate',
      user.id,
      device_code,
      req.ip,
      logParams,
      200,
      Date.now() - startTime
    ]);

    // 12. 返回AES加密响应（严格匹配拦截数据格式）
    if (res.encryptResponse) {
      // 测试环境使用Mock加密
      return res.json(res.encryptResponse(activateResponseData));
    } else {
      // 生产环境由encryptionHandler中间件自动处理
      return res.json(activateResponseData);
    }

  } catch (error) {
    console.error('Activate endpoint error:', error);
    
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
        'activate',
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
      error: 'Activation failed',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'activate',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    params: 6,
    signature: 'HMAC-SHA256',
    encryption: 'AES-256-CBC',
    timestamp: Date.now()
  });
});

module.exports = router;
