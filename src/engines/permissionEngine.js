// src/engines/permissionEngine.js - 权限引擎实现
// 严格按照架构文件.md和各个端点拦截数据标准实现

class PermissionEngine {
  constructor(mysql, redis) {
    this.mysql = mysql;
    this.redis = redis;
    
    // 权限矩阵（严格匹配架构文件.md）
    this.permissionMatrix = {
      // 免魔法功能权限（仅Pro版）
      magic_free: {
        allowed: ['DAYPRO', 'WEEKPRO', 'MONTHPRO', 'QUARTERPRO'],
        denied: ['DAY', 'WEEK', 'MONTH', 'QUARTER'],
        errorMessage: '免魔法功能仅对Pro版用户开放'
      },
      
      // CursorMax功能权限
      cursor_max: {
        allowed: ['MONTHPRO', 'QUARTERPRO', 'MONTH', 'QUARTER'],
        denied: ['DAYPRO', 'WEEKPRO', 'DAY', 'WEEK'],
        errorMessage: '🤖MAX模型 | 仅对【月/季/年卡】用户开放'
      },
      
      // 设备绑定权限
      device_binding: {
        maxDevices: 2, // 所有CDK类型统一2台设备
        rule: 'COUNT(device_bindings WHERE user_id = ?) <= 2'
      },
      
      // 文件验证权限
      file_verification: {
        allowed: 'all_activated_users', // 所有激活用户
        supportedVersions: {
          special: ['1.1.3'],
          range: { min: '1.0.0', max: '1.7.99' }
        }
      }
    };
    
    // 缓存TTL配置
    this.cacheTTL = 300; // 5分钟
  }

  /**
   * 检查免魔法功能权限
   * @param {string} cdkType - CDK类型
   * @returns {object} 权限检查结果
   */
  checkMagicFreePermission(cdkType) {
    const permission = this.permissionMatrix.magic_free;
    const allowed = permission.allowed.includes(cdkType);
    
    return {
      feature: 'magic_free',
      cdkType,
      allowed,
      level: allowed ? 'PRO' : 'REGULAR',
      errorMessage: allowed ? null : permission.errorMessage,
      requirements: 'Pro版用户专享'
    };
  }

  /**
   * 检查CursorMax功能权限
   * @param {string} cdkType - CDK类型
   * @returns {object} 权限检查结果
   */
  checkCursorMaxPermission(cdkType) {
    const permission = this.permissionMatrix.cursor_max;
    const allowed = permission.allowed.includes(cdkType);
    
    return {
      feature: 'cursor_max',
      cdkType,
      allowed,
      level: allowed ? 'MAX_ENABLED' : 'MAX_DISABLED',
      errorMessage: allowed ? null : permission.errorMessage,
      requirements: '月卡或季卡用户专享'
    };
  }

  /**
   * 检查设备绑定权限
   * @param {number} userId - 用户ID
   * @param {string} newDeviceCode - 新设备码（可选）
   * @returns {object} 权限检查结果
   */
  async checkDeviceBindingPermission(userId, newDeviceCode = null) {
    try {
      // 查询当前设备绑定数量
      const countQuery = `SELECT COUNT(*) as deviceCount FROM device_bindings WHERE user_id = ?`;
      const [rows] = await this.mysql.execute(countQuery, [userId]);
      
      const currentDeviceCount = rows[0].deviceCount;
      const maxDevices = this.permissionMatrix.device_binding.maxDevices;
      
      // 如果是新设备绑定请求
      let canAddNewDevice = true;
      let errorMessage = null;
      
      if (newDeviceCode) {
        // 检查设备是否已存在
        const existsQuery = `SELECT id FROM device_bindings WHERE user_id = ? AND device_code = ?`;
        const [existsRows] = await this.mysql.execute(existsQuery, [userId, newDeviceCode]);
        
        if (existsRows.length > 0) {
          canAddNewDevice = false;
          errorMessage = 'Device already bound to this user';
        } else if (currentDeviceCount >= maxDevices) {
          canAddNewDevice = false;
          errorMessage = `Maximum ${maxDevices} devices allowed`;
        }
      }
      
      return {
        feature: 'device_binding',
        userId,
        currentDeviceCount,
        maxDevices,
        allowed: canAddNewDevice,
        canAddNewDevice,
        hasCapacity: currentDeviceCount < maxDevices,
        errorMessage,
        requirements: `最多绑定${maxDevices}台设备`
      };

    } catch (error) {
      return {
        feature: 'device_binding',
        userId,
        allowed: false,
        error: error.message
      };
    }
  }

  /**
   * 检查文件验证权限
   * @param {string} version - 客户端版本
   * @param {boolean} isActivated - 是否已激活
   * @returns {object} 权限检查结果
   */
  checkFileVerificationPermission(version, isActivated = true) {
    const permission = this.permissionMatrix.file_verification;
    
    // 基础权限检查：必须是激活用户
    if (!isActivated) {
      return {
        feature: 'file_verification',
        version,
        allowed: false,
        errorMessage: 'User not activated',
        requirements: '需要激活CDK'
      };
    }
    
    // 版本检查
    const versionAllowed = this.isVersionSupported(version);
    
    return {
      feature: 'file_verification',
      version,
      allowed: versionAllowed,
      errorMessage: versionAllowed ? null : '目前仅支持Cursor：1.1.3、1.0.0 到 1.7.99版本',
      requirements: '支持版本: 1.1.3, 1.0.0-1.7.99',
      supportedVersions: permission.supportedVersions
    };
  }

  /**
   * 检查版本是否支持
   * @param {string} version - 版本号
   * @returns {boolean} 是否支持
   */
  isVersionSupported(version) {
    const { special, range } = this.permissionMatrix.file_verification.supportedVersions;
    
    // 检查特殊版本
    if (special.includes(version)) {
      return true;
    }
    
    // 检查版本范围
    if (this.compareVersion(version, range.min) >= 0 && 
        this.compareVersion(version, range.max) <= 0) {
      return true;
    }
    
    return false;
  }

  /**
   * 版本号比较
   * @param {string} version1 - 版本1
   * @param {string} version2 - 版本2
   * @returns {number} 比较结果 (-1, 0, 1)
   */
  compareVersion(version1, version2) {
    const v1Parts = version1.split('.').map(Number);
    const v2Parts = version2.split('.').map(Number);
    
    const maxLength = Math.max(v1Parts.length, v2Parts.length);
    
    for (let i = 0; i < maxLength; i++) {
      const v1Part = v1Parts[i] || 0;
      const v2Part = v2Parts[i] || 0;
      
      if (v1Part < v2Part) return -1;
      if (v1Part > v2Part) return 1;
    }
    
    return 0;
  }

  /**
   * 综合权限检查（根据CDK类型）
   * @param {string} cdk - CDK字符串
   * @param {string} feature - 功能名称
   * @param {object} context - 上下文信息
   * @returns {object} 权限检查结果
   */
  async checkPermission(cdk, feature, context = {}) {
    try {
      // 先检查缓存
      const cached = await this.getCachedPermission(cdk, feature);
      if (cached && !this.isCacheExpired(cached)) {
        return cached;
      }

      // 获取用户CDK类型
      const cdkType = await this.getUserCDKType(cdk);
      if (!cdkType) {
        throw new Error('User not found or CDK invalid');
      }

      let result;

      // 根据功能类型执行不同的权限检查
      switch (feature) {
        case 'magic_free':
        case 'toggle_magic_free_mode':
          result = this.checkMagicFreePermission(cdkType);
          break;
          
        case 'cursor_max':
        case 'get_max_config':
          result = this.checkCursorMaxPermission(cdkType);
          break;
          
        case 'device_binding':
        case 'activate':
        case 'unbind_device':
          const userId = await this.getUserId(cdk);
          result = await this.checkDeviceBindingPermission(userId, context.deviceCode);
          break;
          
        case 'file_verification':
        case 'get_code':
          result = this.checkFileVerificationPermission(context.version, true);
          break;
          
        default:
          result = {
            feature,
            allowed: true,
            level: 'DEFAULT',
            errorMessage: null
          };
      }

      // 添加通用信息
      result.cdk = cdk;
      result.cdkType = cdkType;
      result.timestamp = Date.now();
      result.expires = Date.now() + (this.cacheTTL * 1000);

      // 缓存结果
      await this.cachePermission(cdk, feature, result);

      return result;

    } catch (error) {
      return {
        feature,
        cdk,
        allowed: false,
        error: error.message,
        timestamp: Date.now()
      };
    }
  }

  /**
   * 批量权限检查
   * @param {string} cdk - CDK字符串
   * @param {string[]} features - 功能列表
   * @param {object} context - 上下文信息
   * @returns {object} 批量检查结果
   */
  async checkMultiplePermissions(cdk, features, context = {}) {
    const results = {};
    
    await Promise.all(
      features.map(async (feature) => {
        results[feature] = await this.checkPermission(cdk, feature, context);
      })
    );
    
    return {
      cdk,
      timestamp: Date.now(),
      results
    };
  }

  /**
   * 获取用户权限概览
   * @param {string} cdk - CDK字符串
   * @returns {object} 权限概览
   */
  async getPermissionOverview(cdk) {
    try {
      const cdkType = await this.getUserCDKType(cdk);
      if (!cdkType) {
        throw new Error('User not found');
      }

      const userId = await this.getUserId(cdk);
      
      // 检查各项权限
      const magicFree = this.checkMagicFreePermission(cdkType);
      const cursorMax = this.checkCursorMaxPermission(cdkType);
      const deviceBinding = await this.checkDeviceBindingPermission(userId);
      
      return {
        cdk,
        cdkType,
        isPro: cdkType.endsWith('PRO'),
        permissions: {
          magicFree: magicFree.allowed,
          cursorMax: cursorMax.allowed,
          deviceBinding: deviceBinding.allowed,
          fileVerification: true // 所有激活用户都有此权限
        },
        limits: {
          maxDevices: deviceBinding.maxDevices,
          currentDevices: deviceBinding.currentDeviceCount
        },
        features: {
          '免魔法模式': magicFree.allowed ? '✅ 可用' : '❌ 需要Pro版',
          'CursorMax': cursorMax.allowed ? '✅ 可用' : '❌ 需要月卡/季卡',
          '设备绑定': `${deviceBinding.currentDeviceCount}/${deviceBinding.maxDevices} 台设备`,
          '文件验证': '✅ 可用'
        },
        timestamp: Date.now()
      };

    } catch (error) {
      return {
        cdk,
        error: error.message,
        timestamp: Date.now()
      };
    }
  }

  // ===================================================================
  // 辅助方法
  // ===================================================================

  /**
   * 获取用户CDK类型
   * @param {string} cdk - CDK字符串
   * @returns {string|null} CDK类型
   */
  async getUserCDKType(cdk) {
    try {
      const query = `SELECT cdk_type FROM users WHERE cdk = ?`;
      const [rows] = await this.mysql.execute(query, [cdk]);
      return rows.length > 0 ? rows[0].cdk_type : null;
    } catch (error) {
      console.error('Failed to get user CDK type:', error);
      return null;
    }
  }

  /**
   * 获取用户ID
   * @param {string} cdk - CDK字符串
   * @returns {number|null} 用户ID
   */
  async getUserId(cdk) {
    try {
      const query = `SELECT id FROM users WHERE cdk = ?`;
      const [rows] = await this.mysql.execute(query, [cdk]);
      return rows.length > 0 ? rows[0].id : null;
    } catch (error) {
      console.error('Failed to get user ID:', error);
      return null;
    }
  }

  // ===================================================================
  // Redis缓存管理方法
  // ===================================================================

  /**
   * 缓存权限检查结果
   * @param {string} cdk - CDK字符串
   * @param {string} feature - 功能名称
   * @param {object} result - 检查结果
   */
  async cachePermission(cdk, feature, result) {
    const key = `permission:${cdk}:${feature}`;
    const value = JSON.stringify(result);
    await this.redis.setex(key, this.cacheTTL, value);
  }

  /**
   * 获取缓存的权限检查结果
   * @param {string} cdk - CDK字符串
   * @param {string} feature - 功能名称
   * @returns {object|null} 缓存的结果
   */
  async getCachedPermission(cdk, feature) {
    const key = `permission:${cdk}:${feature}`;
    const cached = await this.redis.get(key);
    return cached ? JSON.parse(cached) : null;
  }

  /**
   * 清除权限缓存
   * @param {string} cdk - CDK字符串
   * @param {string} feature - 功能名称（可选，不提供则清除该CDK的所有权限缓存）
   */
  async clearPermissionCache(cdk, feature = null) {
    if (feature) {
      const key = `permission:${cdk}:${feature}`;
      await this.redis.del(key);
    } else {
      // 清除该CDK的所有权限缓存
      const pattern = `permission:${cdk}:*`;
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    }
  }

  /**
   * 检查缓存是否过期
   * @param {object} cachedResult - 缓存的结果
   * @returns {boolean} 是否过期
   */
  isCacheExpired(cachedResult) {
    return Date.now() > (cachedResult.expires || 0);
  }
}

// 导出权限引擎类
module.exports = PermissionEngine;

