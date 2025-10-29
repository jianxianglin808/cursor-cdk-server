// src/engines/cdkEngine.js - CDK引擎实现
// 严格按照架构文件.md和各个端点拦截数据标准实现

class CDKEngine {
  constructor() {
    // CDK类型完整映射（严格按照架构文件.md规格）
    this.CDK_TYPES = {
      'DAYPRO': { duration: 86400000, accounts: 5, points: 500, magic_free: true, cursor_max: false, devices: 2 },
      'WEEKPRO': { duration: 604800000, accounts: 35, points: 3500, magic_free: true, cursor_max: false, devices: 2 },
      'MONTHPRO': { duration: 2592000000, accounts: 150, points: 15000, magic_free: true, cursor_max: true, devices: 2 },
      'QUARTERPRO': { duration: 7776000000, accounts: 450, points: 45000, magic_free: true, cursor_max: true, devices: 2 },
      'DAY': { duration: 86400000, accounts: 5, points: 500, magic_free: false, cursor_max: false, devices: 2 },
      'WEEK': { duration: 604800000, accounts: 35, points: 3500, magic_free: false, cursor_max: false, devices: 2 },
      'MONTH': { duration: 2592000000, accounts: 150, points: 15000, magic_free: false, cursor_max: true, devices: 2 },
      'QUARTER': { duration: 7776000000, accounts: 450, points: 45000, magic_free: false, cursor_max: true, devices: 2 }
    };

    // CDK解析正则表达式（匹配实际拦截数据格式）
    this.CDK_REGEX = /^(DAY|WEEK|MONTH|QUARTER)(PRO)?-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/;
  }

  /**
   * 解析CDK格式
   * @param {string} cdk - CDK字符串，如"WEEKPRO-6555-A841-C530"
   * @returns {object} 解析结果
   * @throws {Error} CDK格式错误
   */
  parseCDK(cdk) {
    if (!cdk || typeof cdk !== 'string') {
      throw new Error('CDK不能为空');
    }

    const match = cdk.match(this.CDK_REGEX);
    if (!match) {
      throw new Error('Invalid CDK format');
    }
    
    const type = match[1] + (match[2] || '');
    const config = this.CDK_TYPES[type];
    
    if (!config) {
      throw new Error(`Unsupported CDK type: ${type}`);
    }
    
    return {
      type,
      config,
      segments: [match[3], match[4], match[5]],
      originalCDK: cdk
    };
  }

  /**
   * 验证CDK格式是否有效
   * @param {string} cdk - CDK字符串
   * @returns {boolean} 是否有效
   */
  isValidCDK(cdk) {
    try {
      this.parseCDK(cdk);
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * 获取CDK类型配置
   * @param {string} cdkType - CDK类型，如"WEEKPRO"
   * @returns {object|null} CDK配置
   */
  getCDKConfig(cdkType) {
    return this.CDK_TYPES[cdkType] || null;
  }

  /**
   * 检查是否有免魔法功能权限
   * @param {string} cdkType - CDK类型
   * @returns {boolean} 是否有权限
   */
  hasMagicFreePermission(cdkType) {
    const config = this.CDK_TYPES[cdkType];
    return config ? config.magic_free : false;
  }

  /**
   * 检查是否有CursorMax功能权限
   * @param {string} cdkType - CDK类型
   * @returns {boolean} 是否有权限
   */
  hasCursorMaxPermission(cdkType) {
    const config = this.CDK_TYPES[cdkType];
    return config ? config.cursor_max : false;
  }

  /**
   * 获取设备绑定限制数量
   * @param {string} cdkType - CDK类型
   * @returns {number} 设备限制数量
   */
  getDeviceLimit(cdkType) {
    const config = this.CDK_TYPES[cdkType];
    return config ? config.devices : 2; // 统一限制2台设备
  }

  /**
   * 获取初始积分数量
   * @param {string} cdkType - CDK类型
   * @returns {number} 初始积分
   */
  getInitialPoints(cdkType) {
    const config = this.CDK_TYPES[cdkType];
    return config ? config.points : 0;
  }

  /**
   * 获取账号池大小
   * @param {string} cdkType - CDK类型
   * @returns {number} 账号数量
   */
  getAccountCount(cdkType) {
    const config = this.CDK_TYPES[cdkType];
    return config ? config.accounts : 0;
  }

  /**
   * 获取CDK有效期（毫秒）
   * @param {string} cdkType - CDK类型
   * @returns {number} 有效期毫秒数
   */
  getDuration(cdkType) {
    const config = this.CDK_TYPES[cdkType];
    return config ? config.duration : 0;
  }

  /**
   * 计算CDK过期时间
   * @param {string} cdkType - CDK类型
   * @param {number} activatedAt - 激活时间戳（毫秒）
   * @returns {number} 过期时间戳（毫秒）
   */
  calculateExpiresAt(cdkType, activatedAt) {
    const duration = this.getDuration(cdkType);
    return activatedAt + duration;
  }

  /**
   * 检查CDK是否已过期
   * @param {string} cdkType - CDK类型
   * @param {number} activatedAt - 激活时间戳（毫秒）
   * @param {number} currentTime - 当前时间戳（毫秒），默认为当前时间
   * @returns {boolean} 是否已过期
   */
  isExpired(cdkType, activatedAt, currentTime = Date.now()) {
    const expiresAt = this.calculateExpiresAt(cdkType, activatedAt);
    return currentTime > expiresAt;
  }

  /**
   * 获取CDK剩余有效时间（毫秒）
   * @param {string} cdkType - CDK类型
   * @param {number} activatedAt - 激活时间戳（毫秒）
   * @param {number} currentTime - 当前时间戳（毫秒），默认为当前时间
   * @returns {number} 剩余时间毫秒数，负数表示已过期
   */
  getRemainingTime(cdkType, activatedAt, currentTime = Date.now()) {
    const expiresAt = this.calculateExpiresAt(cdkType, activatedAt);
    return expiresAt - currentTime;
  }

  /**
   * 获取所有支持的CDK类型
   * @returns {string[]} CDK类型数组
   */
  getSupportedTypes() {
    return Object.keys(this.CDK_TYPES);
  }

  /**
   * 获取Pro版本CDK类型
   * @returns {string[]} Pro版CDK类型数组
   */
  getProTypes() {
    return this.getSupportedTypes().filter(type => type.endsWith('PRO'));
  }

  /**
   * 获取普通版CDK类型
   * @returns {string[]} 普通版CDK类型数组
   */
  getRegularTypes() {
    return this.getSupportedTypes().filter(type => !type.endsWith('PRO'));
  }

  /**
   * 检查是否为Pro版CDK
   * @param {string} cdkType - CDK类型
   * @returns {boolean} 是否为Pro版
   */
  isProType(cdkType) {
    return cdkType && cdkType.endsWith('PRO');
  }

  /**
   * 从CDK字符串中提取类型
   * @param {string} cdk - 完整CDK字符串
   * @returns {string|null} CDK类型
   */
  extractType(cdk) {
    try {
      const parsed = this.parseCDK(cdk);
      return parsed.type;
    } catch (error) {
      return null;
    }
  }

  /**
   * 生成CDK完整信息对象
   * @param {string} cdk - CDK字符串
   * @param {number} activatedAt - 激活时间戳
   * @returns {object} CDK完整信息
   */
  getCDKInfo(cdk, activatedAt = Date.now()) {
    const parsed = this.parseCDK(cdk);
    const config = parsed.config;
    const expiresAt = this.calculateExpiresAt(parsed.type, activatedAt);
    const isExpired = this.isExpired(parsed.type, activatedAt);
    
    return {
      cdk,
      type: parsed.type,
      isPro: this.isProType(parsed.type),
      activatedAt,
      expiresAt,
      isExpired,
      remainingTime: this.getRemainingTime(parsed.type, activatedAt),
      permissions: {
        magicFree: config.magic_free,
        cursorMax: config.cursor_max,
        devices: config.devices
      },
      resources: {
        accounts: config.accounts,
        initialPoints: config.points,
        duration: config.duration
      },
      segments: parsed.segments
    };
  }

  /**
   * 验证CDK业务规则
   * @param {string} cdk - CDK字符串
   * @param {object} context - 验证上下文（可选）
   * @returns {object} 验证结果
   */
  validateCDK(cdk, context = {}) {
    const result = {
      valid: false,
      errors: [],
      warnings: [],
      info: null
    };

    try {
      // 格式验证
      const parsed = this.parseCDK(cdk);
      
      // 业务规则验证
      const config = parsed.config;
      
      // 检查是否为已知类型
      if (!config) {
        result.errors.push(`Unknown CDK type: ${parsed.type}`);
        return result;
      }
      
      // 如果有激活时间，检查过期状态
      if (context.activatedAt) {
        if (this.isExpired(parsed.type, context.activatedAt)) {
          result.errors.push('CDK has expired');
        }
      }
      
      // 生成完整信息
      result.info = this.getCDKInfo(cdk, context.activatedAt);
      result.valid = result.errors.length === 0;
      
    } catch (error) {
      result.errors.push(error.message);
    }
    
    return result;
  }
}

// 导出CDK引擎类
module.exports = CDKEngine;

