// src/engines/jwtEngine.js - JWT伪造引擎实现
// 严格按照架构文件.md和api_get_auth端点拦截数据标准实现

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

class JWTEngine {
  constructor(jwtSecret, accountPoolEngine) {
    // 使用插件服务器密钥（非Cursor官方密钥）
    this.jwtSecret = jwtSecret || 'cursor-infinity-jwt-secret';
    this.accountPoolEngine = accountPoolEngine;
    
    // JWT规格配置（严格匹配架构文件.md）
    this.jwtConfig = {
      algorithm: 'HS256',
      issuer: 'https://authentication.cursor.sh',  // 伪装官方
      audience: 'https://cursor.com',               // 伪装目标
      expiresIn: 60 * 60 * 24 * 60,               // 60天 (5184000秒)
      scope: 'openid profile email offline_access',
      type: 'session'
    };
    
    // Cookie配置
    this.cookieConfig = {
      name: 'WorkosCursorSessionToken',
      domain: 'www.cursor.com',
      path: '/'
    };
  }

  /**
   * 生成JWT令牌（从账号池读取accessToken，不重新生成）
   * @param {string} cdk - CDK字符串
   * @returns {object} JWT生成结果
   */
  async generateJWT(cdk) {
    try {
      // ✅ 从账号池获取当前accessToken（不重新生成）
      const accessToken = await this.accountPoolEngine.getCurrentAccessToken(cdk);
      if (!accessToken) {
        throw new Error('Failed to get accessToken from account pool');
      }

      // ✅ 解码accessToken获取payload（不验证签名，因为这是真实Cursor账号的Token）
      const decoded = jwt.decode(accessToken, { complete: true });
      if (!decoded || !decoded.payload) {
        throw new Error('Failed to decode accessToken');
      }

      const header = decoded.header;
      const payload = decoded.payload;
      
      // 提取用户信息
      const auth0UserID = payload.sub;  // "auth0|user_01K5C47SES5688X970MC2WNDHM"
      const userID = auth0UserID.replace('auth0|', '');  // "user_01K5C47SES5688X970MC2WNDHM"
      
      // 生成会话UUID（用于响应，不影响Token）
      const sessionUUID = crypto.randomUUID();
      
      // 生成Cookie值（使用原始accessToken）
      const cookieValue = encodeURIComponent(`${userID}::${accessToken}`);

      return {
        success: true,
        cdk,
        jwt: {
          token: accessToken,  // ✅ 使用账号池的原始accessToken
          header,
          payload,
          signature: accessToken.split('.')[2]
        },
        user: {
          auth0UserID,
          userID,
          email: await this.accountPoolEngine.getCurrentEmail(cdk)
        },
        session: {
          uuid: sessionUUID,
          randomness: payload.randomness,  // ✅ 使用Token中的原始randomness
          issuedAt: parseInt(payload.time),  // ✅ 使用Token中的原始time
          expiresAt: payload.exp  // ✅ 使用Token中的原始exp
        },
        cookie: {
          name: this.cookieConfig.name,
          value: cookieValue,
          domain: this.cookieConfig.domain,
          path: this.cookieConfig.path
        },
        metadata: {
          algorithm: header.alg,
          issuer: payload.iss,
          audience: payload.aud,
          tokenType: payload.type,  // ✅ 保留原始Token的type（session或web）
          validFor: `${Math.floor((payload.exp - parseInt(payload.time)) / (24 * 60 * 60))}天`,
          source: 'account_pool_accessToken'  // 标记Token来源
        }
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        cdk
      };
    }
  }

  /**
   * 验证JWT令牌
   * @param {string} token - JWT令牌
   * @returns {object} 验证结果
   */
  verifyJWT(token) {
    try {
      const decoded = jwt.verify(token, this.jwtSecret, {
        issuer: this.jwtConfig.issuer,
        audience: this.jwtConfig.audience
      });

      return {
        valid: true,
        decoded,
        auth0UserID: decoded.sub,
        userID: decoded.sub.replace('auth0|', ''),
        issuedAt: parseInt(decoded.time),
        expiresAt: decoded.exp,
        randomness: decoded.randomness,
        scope: decoded.scope,
        type: decoded.type
      };

    } catch (error) {
      return {
        valid: false,
        error: error.message,
        errorType: error.name
      };
    }
  }

  /**
   * 刷新JWT令牌（无感换号时调用 - 获取新账号的accessToken）
   * @param {string} cdk - CDK字符串
   * @param {string} oldToken - 旧令牌（可选）
   * @returns {object} 刷新结果
   */
  async refreshJWT(cdk, oldToken = null) {
    try {
      // 验证旧令牌（如果提供）
      let oldTokenInfo = null;
      if (oldToken) {
        oldTokenInfo = this.verifyJWT(oldToken);
        if (!oldTokenInfo.valid) {
          console.warn('Old token is invalid, but proceeding with refresh');
        }
      }

      // ✅ 获取当前账号的JWT令牌（从账号池读取accessToken）
      // 注意：无感换号后，accountPool的currentIndex已经改变，所以会返回新账号的accessToken
      const newJWT = await this.generateJWT(cdk);
      if (!newJWT.success) {
        throw new Error(newJWT.error);
      }

      return {
        success: true,
        cdk,
        refreshed: true,
        oldToken: oldTokenInfo,
        newJWT: newJWT,
        refreshedAt: Date.now(),
        tokenSource: 'account_pool_after_switch'  // ✅ 标记这是换号后的Token
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        cdk
      };
    }
  }

  /**
   * 解析JWT令牌（不验证签名）
   * @param {string} token - JWT令牌
   * @returns {object} 解析结果
   */
  decodeJWT(token) {
    try {
      const decoded = jwt.decode(token, { complete: true });
      
      if (!decoded) {
        throw new Error('Invalid JWT format');
      }

      return {
        success: true,
        header: decoded.header,
        payload: decoded.payload,
        signature: decoded.signature,
        auth0UserID: decoded.payload.sub,
        userID: decoded.payload.sub ? decoded.payload.sub.replace('auth0|', '') : null,
        issuedAt: decoded.payload.time ? parseInt(decoded.payload.time) : null,
        expiresAt: decoded.payload.exp,
        randomness: decoded.payload.randomness,
        issuer: decoded.payload.iss,
        audience: decoded.payload.aud,
        scope: decoded.payload.scope,
        type: decoded.payload.type
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 检查JWT是否过期
   * @param {string} token - JWT令牌
   * @returns {object} 过期检查结果
   */
  checkJWTExpiration(token) {
    const decoded = this.decodeJWT(token);
    if (!decoded.success) {
      return {
        expired: true,
        error: decoded.error
      };
    }

    const now = Math.floor(Date.now() / 1000);
    const expired = now > decoded.expiresAt;
    const timeLeft = expired ? 0 : decoded.expiresAt - now;

    return {
      expired,
      expiresAt: decoded.expiresAt,
      currentTime: now,
      timeLeft,
      timeLeftFormatted: this.formatTimeLeft(timeLeft),
      issuedAt: decoded.issuedAt
    };
  }

  /**
   * 生成 Checksum 前缀（8字符 Base64 URL-Safe）
   * 算法：时间戳混淆 + Base64 编码
   * @returns {string} 8字符前缀
   */
  _generateChecksumPrefix() {
    // 步骤 1: 获取实时时间戳（毫秒 / 1000000）
    const timestamp = Math.floor(Date.now() / 1e6);
    
    // 步骤 2: 转换为 6 字节数组（48位整数）
    const bytes = Buffer.alloc(6);
    bytes[0] = (timestamp >> 40) & 0xFF;
    bytes[1] = (timestamp >> 32) & 0xFF;
    bytes[2] = (timestamp >> 24) & 0xFF;
    bytes[3] = (timestamp >> 16) & 0xFF;
    bytes[4] = (timestamp >> 8) & 0xFF;
    bytes[5] = timestamp & 0xFF;
    
    // 步骤 3: enhancedObfuscate 混淆算法
    let seed = 165;  // 初始种子
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = ((bytes[i] ^ seed) + i) & 0xFF;  // XOR + 加法（确保在0-255范围内）
      seed = bytes[i];  // 使用当前值作为下一轮种子
    }
    
    // 步骤 4: Base64 编码
    let base64 = bytes.toString('base64');
    
    // 步骤 5: URL-Safe 转换
    base64 = base64
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');  // 移除填充字符
    
    // 返回 8 字符前缀
    return base64;
  }

  /**
   * 生成特殊格式的UUID v4（用于免魔法模式）
   * 格式: xxxx6901-0000-4000-8xxxxxxx-xxxxxxxxxxxx
   * @returns {string} 特殊格式的UUID
   */
  _generateSpecialUUID() {
    // 生成随机十六进制字符串的辅助函数
    const randomHex = (length) => {
      return crypto.randomBytes(Math.ceil(length / 2))
        .toString('hex')
        .slice(0, length);
    };
    
    // 第一段：前4位随机 + 后4位固定"6901"
    const partA = randomHex(4) + "6901";
    
    // 第二段：固定 0000
    const partB = "0000";
    
    // 第三段：固定 4000（UUID v4 版本标识）
    const partC = "4000";
    
    // 第四段：首位固定"8"（变体位） + 后7位随机
    const partD = "8" + randomHex(7);
    
    // 第五段：12位随机
    const partE = randomHex(12);
    
    // 组合完整UUID
    return `${partA}-${partB}-${partC}-${partD}-${partE}`;
  }

  /**
   * 生成完整的get_auth响应数据（使用账号池的accessToken）
   * @param {string} cdk - CDK字符串
   * @returns {object} 完整响应数据
   */
  async generateGetAuthResponse(cdk) {
    try {
      // ✅ 使用账号池的accessToken（不重新生成）
      const jwtResult = await this.generateJWT(cdk);
      if (!jwtResult.success) {
        throw new Error(jwtResult.error);
      }

      const timestamp = Date.now();
      const nonce = crypto.randomBytes(16).toString('hex');
      
      // ✅ 生成checksum（正确格式）
      // checksum格式: {Base64混淆时间戳}{machineId}/{macMachineId}
      // 每次请求变化的只有 Base64混淆时间戳前缀（8字符）
      
      // 步骤 1: 获取账号的 machineId、macMachineId 和 uuid
      const currentAccount = await this.accountPoolEngine.getCurrentAccount(cdk);
      if (!currentAccount || !currentAccount.machineId || !currentAccount.macMachineId || !currentAccount.uuid) {
        throw new Error('Account machineId/macMachineId/uuid not found');
      }
      
      const machineId = currentAccount.machineId;
      const macMachineId = currentAccount.macMachineId;
      const accountUUID = currentAccount.uuid;  // ✅ 从账号数据中读取固定UUID
      
      // 步骤 2: 生成 Base64 混淆时间戳前缀（8字符）
      const checksumPrefix = this._generateChecksumPrefix();
      
      // 步骤 3: 组合完整 checksum
      // 格式: {8字符Base64前缀}{64字符machineId}/{64字符macMachineId}
      const checksum = `${checksumPrefix}${machineId}/${macMachineId}`;
      
      // 步骤 4: 查询免魔法状态，动态生成 forwarded 字段
      // 需要从数据库获取 magic_free_enabled 状态
      const mysqlPool = require('../config/database').mysqlPool;
      const [userRows] = await mysqlPool.execute(
        'SELECT magic_free_enabled FROM users WHERE cdk = ?',
        [cdk]
      );
      
      let forwarded;
      if (userRows.length > 0 && userRows[0].magic_free_enabled === 1) {
        // 免魔法开启：生成特殊格式的 UUID v4
        forwarded = this._generateSpecialUUID();
        console.log('🔓 免魔法模式已开启，生成特殊UUID:', forwarded);
      } else {
        // 免魔法关闭：返回固定值 "0"
        forwarded = "0";
        console.log('🔒 免魔法模式已关闭，forwarded="0"');
      }

      // user格式: 0|user_<26位ULID>（原服务器标准）
      const userWithPrefix = `0|${jwtResult.user.userID}`;

      // 完整响应数据（严格匹配api_get_auth拦截数据）
      const responseData = {
        checksum,
        forwarded: forwarded,
        nonce,
        timestamp,
        token: jwtResult.jwt.token,  // ✅ 返回账号池的原始accessToken
        user: userWithPrefix,
        uuid: accountUUID  // ✅ 使用账号固定的UUID，而非随机生成的sessionUUID
      };

      return {
        success: true,
        cdk,
        responseData,
        jwtInfo: jwtResult,
        metadata: {
          generatedAt: new Date().toISOString(),
          expiresAt: new Date(jwtResult.session.expiresAt * 1000).toISOString(),
          validFor: jwtResult.metadata.validFor,
          tokenSource: jwtResult.metadata.source,  // ✅ 记录Token来源
          checksumDetails: {
            prefix: checksumPrefix,
            machineId: machineId,
            macMachineId: macMachineId,
            uuid: accountUUID,
            format: '{8字符Base64前缀}{64字符machineId}/{64字符macMachineId}'
          },
          forwardedDetails: {
            value: forwarded,
            magicFreeEnabled: userRows.length > 0 ? userRows[0].magic_free_enabled : 0,
            logic: userRows.length > 0 && userRows[0].magic_free_enabled === 1
              ? '免魔法开启 → 生成特殊UUID (格式: xxxxxxxx-0000-4000-xxxx-xxxxxxxxxxxx)'
              : '免魔法关闭 → 返回固定值 "0"'
          }
        }
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        cdk
      };
    }
  }

  /**
   * 批量生成JWT（为多个CDK生成）
   * @param {string[]} cdks - CDK数组
   * @returns {object} 批量生成结果
   */
  async batchGenerateJWT(cdks) {
    const results = {};
    const errors = [];

    await Promise.all(cdks.map(async (cdk) => {
      try {
        results[cdk] = await this.generateJWT(cdk);
      } catch (error) {
        errors.push({ cdk, error: error.message });
      }
    }));

    return {
      success: errors.length === 0,
      results,
      errors,
      totalProcessed: cdks.length,
      successCount: Object.keys(results).length,
      errorCount: errors.length
    };
  }

  // ===================================================================
  // 辅助方法
  // ===================================================================

  /**
   * 格式化剩余时间
   * @param {number} seconds - 秒数
   * @returns {string} 格式化的时间
   */
  formatTimeLeft(seconds) {
    if (seconds <= 0) return '已过期';
    
    const days = Math.floor(seconds / (24 * 60 * 60));
    const hours = Math.floor((seconds % (24 * 60 * 60)) / (60 * 60));
    const minutes = Math.floor((seconds % (60 * 60)) / 60);
    
    if (days > 0) {
      return `${days}天${hours}小时`;
    } else if (hours > 0) {
      return `${hours}小时${minutes}分钟`;
    } else {
      return `${minutes}分钟`;
    }
  }

  /**
   * 获取JWT配置信息
   * @returns {object} 配置信息
   */
  getJWTConfig() {
    return {
      algorithm: this.jwtConfig.algorithm,
      issuer: this.jwtConfig.issuer,
      audience: this.jwtConfig.audience,
      expiresIn: this.jwtConfig.expiresIn,
      expiresInDays: this.jwtConfig.expiresIn / (24 * 60 * 60),
      scope: this.jwtConfig.scope,
      type: this.jwtConfig.type,
      cookieConfig: this.cookieConfig
    };
  }

  /**
   * 验证Auth0用户ID格式
   * @param {string} auth0UserID - Auth0用户ID
   * @returns {boolean} 是否有效
   */
  isValidAuth0UserID(auth0UserID) {
    const pattern = /^auth0\|user_[A-Z0-9]{26}$/;
    return pattern.test(auth0UserID);
  }
}

// 导出JWT伪造引擎类
module.exports = JWTEngine;

