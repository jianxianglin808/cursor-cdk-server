// src/routes/getAuth.js - JWT伪造端点路由 (HTTP专用)
// ⚠️ 本端点使用独立实现，不依赖中间件
// 原因：需要与真实服务器完全一致，使用从main2.js解密的正确密钥

const express = require('express');
const router = express.Router();
const crypto = require('crypto');

// 导入核心引擎
const CDKEngine = require('../engines/cdkEngine');
const AccountPoolEngine = require('../engines/accountPoolEngine');
const JWTEngine = require('../engines/jwtEngine');
const PermissionEngine = require('../engines/permissionEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');

// 创建引擎实例
const cdkEngine = new CDKEngine();
const accountPoolEngine = new AccountPoolEngine(mysqlPool, redis);
const permissionEngine = new PermissionEngine(mysqlPool, redis);

// JWT引擎将在获取到配置后创建
let jwtEngine;

// ============================================
// 真实服务器密钥配置（从 main2.js 解密得到）
// ============================================
const REAL_SERVER_KEYS = {
  // HMAC签名密钥 (main2.js line 166855)
  hmacKey: 'dK5#jM9!sP3$rT6nX2@wQ4zV7%yB8*LpN1',
  
  // AES加密密钥 (main2.js line 166821)
  aesKey: 'pL8mX3@qR$vN6#kZ9sD2%wO7*YtF4eG1jH',
  
  // 来源说明
  source: 'main2.js (IIFE重排后解密)',
  verified: true
};

// ============================================
// 签名验证函数（真实服务器算法）
// ============================================
/**
 * 验证请求签名
 * @param {string} cdk - CDK
 * @param {number} timestamp - 时间戳
 * @param {string} providedSign - 客户端提供的签名
 * @returns {boolean} 签名是否有效
 */
function verifySignature(cdk, timestamp, providedSign) {
  // ✅ 真实服务器算法：直接拼接 cdk + timestamp
  const signatureString = cdk + timestamp;
  
  // 计算HMAC-SHA256签名
  const expectedSign = crypto.createHmac('sha256', REAL_SERVER_KEYS.hmacKey)
                             .update(signatureString, 'utf8')
                             .digest('hex');
  
  console.log('🔑 [签名验证]');
  console.log(`   输入: "${signatureString}"`);
  console.log(`   客户端签名: ${providedSign}`);
  console.log(`   期望签名: ${expectedSign}`);
  console.log(`   匹配: ${expectedSign === providedSign ? '✅' : '❌'}`);
  
  return expectedSign === providedSign;
}

// ============================================
// AES加密函数（真实服务器算法）
// ============================================
/**
 * 加密响应数据
 * @param {object} data - 要加密的数据对象
 * @returns {object} 加密响应
 */
function encryptResponse(data) {
  try {
    // 1. 生成随机IV（16字节）
    const iv = crypto.randomBytes(16);
    
    // 2. 生成随机nonce（32字符十六进制）
    const nonce = crypto.randomBytes(16).toString('hex');
    
    // 3. 当前时间戳
    const timestamp = Date.now();
    
    // 4. 将nonce和timestamp添加到数据中
    const dataWithMeta = {
      ...data,
      nonce: nonce,
      timestamp: timestamp
    };
    
    // 5. JSON序列化
    const plaintext = JSON.stringify(dataWithMeta);
    
    // 6. ✅ 真实服务器方式：对AES密钥进行SHA-256摘要（34字符 → 32字节）
    const keyDigest = crypto.createHash('sha256')
                            .update(Buffer.from(REAL_SERVER_KEYS.aesKey, 'utf8'))
                            .digest();
    
    console.log('🔐 [AES加密]');
    console.log(`   原始密钥长度: ${REAL_SERVER_KEYS.aesKey.length} 字符`);
    console.log(`   SHA-256摘要后: ${keyDigest.length} 字节`);
    
    // 7. 创建AES-256-CBC加密器
    const cipher = crypto.createCipheriv('aes-256-cbc', keyDigest, iv);
    cipher.setAutoPadding(true);
    
    // 8. 执行加密
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    
    // 9. 准备响应数据
    const ivBase64 = iv.toString('base64');
    
    // 10. 生成响应签名（encrypted + iv + nonce + timestamp）
    const signatureData = {
      encrypted: encrypted,
      iv: ivBase64,
      nonce: nonce,
      timestamp: timestamp
    };
    
    // 按字母顺序排序
    const sortedKeys = Object.keys(signatureData).sort();
    const sortedData = {};
    sortedKeys.forEach(key => {
      sortedData[key] = signatureData[key];
    });
    
    // 使用URLSearchParams生成签名字符串
    const signString = new (require('url').URLSearchParams)(sortedData).toString();
    
    // 生成响应签名
    const responseSign = crypto.createHmac('sha256', REAL_SERVER_KEYS.hmacKey)
                               .update(signString, 'utf8')
                               .digest('hex');
    
    console.log('📝 [响应签名]');
    console.log(`   签名: ${responseSign.substring(0, 32)}...`);
    
    // 11. 返回加密响应
    return {
      status: "success",
      data: {
        encrypted: encrypted,
        iv: ivBase64,
        nonce: nonce,
        sign: responseSign,
        timestamp: timestamp
      }
    };
    
  } catch (error) {
    console.error('❌ 加密失败:', error);
    throw error;
  }
}

/**
 * AI对话授权获取端点处理器
 * 端点: POST /api/get_auth
 * 协议: HTTP ⚠️ (唯一非HTTPS端点)
 * 参数: cdk, timestamp, sign (3参数签名)
 * URL参数: action=model, t=timestamp+1
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 参数验证（3参数签名：最简单的端点）
    const { cdk, timestamp, sign } = req.body;
    const { action, t } = req.query;
    
    if (!cdk || !timestamp || !sign) {
      return res.status(400).json({
        code: 400,
        success: false,
        error: 'Missing required parameters',
        required: ['cdk', 'timestamp', 'sign']
      });
    }

    // 验证URL参数 - 支持 model 和 beat 两个端点
    if (!action || !t) {
      return res.status(400).json({
        code: 400,
        success: false,
        error: 'Missing URL parameters',
        required: 'action=(model|beat)&t=timestamp'
      });
    }

    // 验证 action 必须是 model 或 beat
    if (action !== 'model' && action !== 'beat') {
      return res.status(400).json({
        code: 400,
        success: false,
        error: 'Invalid action parameter',
        message: 'action must be "model" or "beat"',
        received: action
      });
    }

    // 2. ✅ 签名验证（使用真实服务器密钥）
    const isValidSignature = verifySignature(cdk, timestamp, sign);
    
    if (!isValidSignature) {
      console.log('❌ 签名验证失败');
      return res.status(401).json({
        code: 401,
        success: false,
        error: 'Invalid signature',
        message: '签名验证失败'
      });
    }
    
    console.log('✅ 签名验证成功');

    // 3. CDK验证
    const cdkValidation = cdkEngine.validateCDK(cdk);
    if (!cdkValidation.valid) {
      return res.status(400).json({
        code: 400,
        success: false,
        error: 'Invalid CDK format',
        errors: cdkValidation.errors
      });
    }

    // 4. 检查用户是否已激活
    const userQuery = `SELECT id, cdk_type, activated_at FROM users WHERE cdk = ?`;
    const [userRows] = await mysqlPool.execute(userQuery, [cdk]);
    
    if (userRows.length === 0) {
      return res.status(401).json({
        code: 401,
        success: false,
        error: 'CDK not activated',
        message: '请先激活CDK后再使用AI功能'
      });
    }

    const user = userRows[0];

    // 5. 检查AI访问权限
    const aiPermission = await permissionEngine.checkPermission(cdk, 'ai_access');
    if (!aiPermission.allowed) {
      return res.status(403).json({
        code: 403,
        success: false,
        error: 'AI access permission denied',
        message: aiPermission.errorMessage || 'CDK无AI访问权限'
      });
    }

    // 6. 初始化JWT引擎（如果尚未初始化）
    if (!jwtEngine) {
      const config = require('../config');
      jwtEngine = new JWTEngine(config.jwt.secret, accountPoolEngine);
    }

    // 7. 生成响应数据（model 和 beat 端点返回相同的数据结构）
    let responseData;

    if (action === 'beat') {
      // ========== beat 端点：心跳检测（返回与model相同的数据结构）==========
      console.log('📡 处理 beat 心跳请求');
      
      // beat 端点也返回完整的 JWT 响应数据（与 model 端点相同）
      const getAuthResponse = await jwtEngine.generateGetAuthResponse(cdk);
      
      if (!getAuthResponse.success) {
        return res.status(500).json({
          code: 500,
          success: false,
          error: 'JWT generation failed',
          details: getAuthResponse.error
        });
      }

      responseData = getAuthResponse.responseData;

    } else if (action === 'model') {
      // ========== model 端点：获取AI模型配置（返回完整的JWT数据）==========
      console.log('🤖 处理 model 配置请求');
      
      // 生成JWT响应数据
      const getAuthResponse = await jwtEngine.generateGetAuthResponse(cdk);
      
      if (!getAuthResponse.success) {
        return res.status(500).json({
          code: 500,
          success: false,
          error: 'JWT generation failed',
          details: getAuthResponse.error
        });
      }

      responseData = getAuthResponse.responseData;
    }

    // 8. ✅ AES加密响应（使用真实服务器密钥和算法）
    const encryptedResponse = encryptResponse(responseData);
    
    console.log('✅ 响应加密成功');

    // 9. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      cdk: cdk,
      action: action,
      timestamp: timestamp,
      endpoint_type: action,
      keys_used: 'real_server'
    });

    try {
      await mysqlPool.execute(logQuery, [
        `get_auth_${action}`,
        user.id,
        null,
        req.ip,
        logParams,
        200,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log access:', logError);
    }

    // 10. 返回加密响应
    return res.json(encryptedResponse);

  } catch (error) {
    console.error('❌ Get auth endpoint error:', error);
    
    // 记录错误日志
    try {
      const errorLogQuery = `
        INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      
      const errorParams = JSON.stringify({
        cdk: req.body.cdk,
        error: error.message,
        timestamp: Date.now()
      });

      await mysqlPool.execute(errorLogQuery, [
        'get_auth',
        null,
        null,
        req.ip,
        errorParams,
        500,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log error:', logError);
    }

    res.status(500).json({
      code: 500,
      success: false,
      error: 'Authentication failed',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'get_auth',
    status: 'healthy',
    protocol: 'HTTP',
    method: 'POST',
    params: 3,
    actions: {
      model: {
        description: '获取AI模型配置',
        returns: 'JWT令牌 + 模型配置',
        url: 'POST /api/get_auth?action=model&t={timestamp}'
      },
      beat: {
        description: '心跳检测',
        returns: '会话状态信息',
        url: 'POST /api/get_auth?action=beat&t={timestamp}'
      }
    },
    signature: 'HMAC-SHA256 (真实服务器密钥)',
    encryption: 'AES-256-CBC (SHA-256摘要密钥)',
    keys: {
      source: REAL_SERVER_KEYS.source,
      verified: REAL_SERVER_KEYS.verified,
      hmacKeyLength: REAL_SERVER_KEYS.hmacKey.length,
      aesKeyLength: REAL_SERVER_KEYS.aesKey.length
    },
    middleware: '不使用中间件（独立实现）',
    description: 'AI对话授权获取接口 - 支持 model 和 beat 两个端点',
    timestamp: Date.now()
  });
});

module.exports = router;
