// src/engines/configEngine.js - 配置引擎实现
// 严格按照架构文件.md和各个端点拦截数据标准实现

class ConfigEngine {
  constructor(mysql, redis) {
    this.mysql = mysql;
    this.redis = redis;
    
    // 配置类型定义
    this.configTypes = {
      STRING: 'string',
      NUMBER: 'number',
      BOOLEAN: 'boolean',
      JSON: 'json'
    };
    
    // 默认系统配置
    this.defaultConfigs = {
      // 服务器状态配置
      'server_status': {
        value: 'active',
        type: this.configTypes.STRING,
        description: '服务器运行状态 (active/inactive/maintenance)'
      },
      
      // 维护模式配置
      'maintenance_mode': {
        value: 'false',
        type: this.configTypes.BOOLEAN,
        description: '维护模式开关'
      },
      
      // 设备限制配置
      'max_devices_per_user': {
        value: '2',
        type: this.configTypes.NUMBER,
        description: '每用户最大设备数'
      },
      
      // 积分配置
      'switch_account_cost': {
        value: '100',
        type: this.configTypes.NUMBER,
        description: '无感换号积分消耗'
      },
      
      // JWT配置
      'jwt_expires_days': {
        value: '60',
        type: this.configTypes.NUMBER,
        description: 'JWT令牌有效期（天）'
      },
      
      // 版本支持配置
      'supported_versions': {
        value: JSON.stringify(['1.1.3', '1.2.0-1.6.35']),
        type: this.configTypes.JSON,
        description: '支持的客户端版本'
      },
      
      // 免魔法模式配置
      'magic_free_enabled': {
        value: 'true',
        type: this.configTypes.BOOLEAN,
        description: '免魔法模式全局开关'
      },
      
      // Max功能配置
      'cursor_max_enabled': {
        value: 'true',
        type: this.configTypes.BOOLEAN,
        description: 'CursorMax功能全局开关'
      },
      
      // 缓存配置
      'cache_ttl_permissions': {
        value: '300',
        type: this.configTypes.NUMBER,
        description: '权限缓存TTL（秒）'
      },
      
      'cache_ttl_points': {
        value: '30',
        type: this.configTypes.NUMBER,
        description: '积分缓存TTL（秒）'
      },
      
      // API限流配置
      'rate_limit_enabled': {
        value: 'true',
        type: this.configTypes.BOOLEAN,
        description: 'API限流开关'
      },
      
      'rate_limit_requests': {
        value: '100',
        type: this.configTypes.NUMBER,
        description: '每窗口最大请求数'
      },
      
      'rate_limit_window_ms': {
        value: '900000',
        type: this.configTypes.NUMBER,
        description: '限流窗口时间（毫秒）'
      }
    };
    
    // 缓存TTL（60秒）
    this.cacheTTL = 60;
  }

  /**
   * 初始化默认配置
   * @returns {object} 初始化结果
   */
  async initializeDefaultConfigs() {
    try {
      const results = [];
      
      for (const [key, config] of Object.entries(this.defaultConfigs)) {
        // 检查配置是否已存在
        const exists = await this.configExists(key);
        
        if (!exists) {
          // 插入默认配置
          const insertResult = await this.setConfig(key, config.value, config.type, config.description);
          results.push({
            key,
            action: 'inserted',
            success: insertResult.success
          });
        } else {
          results.push({
            key,
            action: 'skipped',
            reason: 'already_exists'
          });
        }
      }
      
      return {
        success: true,
        results,
        totalConfigs: Object.keys(this.defaultConfigs).length,
        processed: results.length,
        inserted: results.filter(r => r.action === 'inserted').length,
        skipped: results.filter(r => r.action === 'skipped').length
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 检查配置是否存在
   * @param {string} key - 配置键
   * @returns {boolean} 是否存在
   */
  async configExists(key) {
    try {
      const query = `SELECT id FROM system_configs WHERE config_key = ?`;
      const [rows] = await this.mysql.execute(query, [key]);
      return rows.length > 0;
    } catch (error) {
      return false;
    }
  }

  /**
   * 设置配置值
   * @param {string} key - 配置键
   * @param {any} value - 配置值
   * @param {string} type - 配置类型
   * @param {string} description - 配置描述
   * @returns {object} 设置结果
   */
  async setConfig(key, value, type = this.configTypes.STRING, description = null) {
    try {
      // 验证配置类型
      if (!Object.values(this.configTypes).includes(type)) {
        throw new Error(`Invalid config type: ${type}`);
      }

      // 验证和转换值
      const validatedValue = this.validateAndConvertValue(value, type);

      // 存储为字符串
      const stringValue = type === this.configTypes.JSON ? 
        JSON.stringify(validatedValue) : String(validatedValue);

      // 插入或更新配置
      const query = `
        INSERT INTO system_configs (config_key, config_value, config_type, description, updated_at)
        VALUES (?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE 
        config_value = VALUES(config_value),
        config_type = VALUES(config_type),
        description = VALUES(description),
        updated_at = NOW()
      `;
      
      await this.mysql.execute(query, [key, stringValue, type, description]);

      // 清除缓存
      await this.clearConfigCache(key);

      return {
        success: true,
        key,
        value: validatedValue,
        type,
        stringValue,
        description
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        key
      };
    }
  }

  /**
   * 获取配置值
   * @param {string} key - 配置键
   * @param {any} defaultValue - 默认值
   * @returns {any} 配置值
   */
  async getConfig(key, defaultValue = null) {
    try {
      // 先从缓存获取
      const cached = await this.getCachedConfig(key);
      if (cached !== null) {
        return cached;
      }

      // 从数据库获取
      const query = `SELECT config_value, config_type FROM system_configs WHERE config_key = ?`;
      const [rows] = await this.mysql.execute(query, [key]);
      
      if (rows.length === 0) {
        return defaultValue;
      }

      const config = rows[0];
      const convertedValue = this.convertFromString(config.config_value, config.config_type);

      // 缓存结果
      await this.cacheConfig(key, convertedValue);

      return convertedValue;

    } catch (error) {
      console.error(`Failed to get config ${key}:`, error);
      return defaultValue;
    }
  }

  /**
   * 获取多个配置值
   * @param {string[]} keys - 配置键数组
   * @returns {object} 配置键值对
   */
  async getConfigs(keys) {
    try {
      const placeholders = keys.map(() => '?').join(',');
      const query = `SELECT config_key, config_value, config_type FROM system_configs WHERE config_key IN (${placeholders})`;
      const [rows] = await this.mysql.execute(query, keys);
      
      const configs = {};
      
      for (const row of rows) {
        const convertedValue = this.convertFromString(row.config_value, row.config_type);
        configs[row.config_key] = convertedValue;
        
        // 缓存每个配置
        await this.cacheConfig(row.config_key, convertedValue);
      }
      
      // 对于未找到的键，设置为null
      for (const key of keys) {
        if (!(key in configs)) {
          configs[key] = null;
        }
      }
      
      return configs;

    } catch (error) {
      const configs = {};
      keys.forEach(key => configs[key] = null);
      return configs;
    }
  }

  /**
   * 删除配置
   * @param {string} key - 配置键
   * @returns {object} 删除结果
   */
  async deleteConfig(key) {
    try {
      const query = `DELETE FROM system_configs WHERE config_key = ?`;
      const [result] = await this.mysql.execute(query, [key]);
      
      if (result.affectedRows === 0) {
        return {
          success: false,
          error: 'Configuration not found',
          key
        };
      }

      // 清除缓存
      await this.clearConfigCache(key);

      return {
        success: true,
        key,
        deleted: true
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        key
      };
    }
  }

  /**
   * 获取所有配置
   * @returns {object} 所有配置
   */
  async getAllConfigs() {
    try {
      const query = `SELECT config_key, config_value, config_type, description, updated_at FROM system_configs ORDER BY config_key`;
      const [rows] = await this.mysql.execute(query);
      
      const configs = {};
      
      for (const row of rows) {
        const convertedValue = this.convertFromString(row.config_value, row.config_type);
        configs[row.config_key] = {
          value: convertedValue,
          type: row.config_type,
          rawValue: row.config_value,
          description: row.description,
          updatedAt: row.updated_at
        };
      }
      
      return {
        success: true,
        configs,
        count: Object.keys(configs).length
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        configs: {}
      };
    }
  }

  /**
   * 批量设置配置
   * @param {object} configs - 配置对象 {key: {value, type, description}}
   * @returns {object} 批量设置结果
   */
  async setBatchConfigs(configs) {
    try {
      const results = [];
      
      for (const [key, config] of Object.entries(configs)) {
        const result = await this.setConfig(
          key, 
          config.value, 
          config.type || this.configTypes.STRING, 
          config.description
        );
        results.push({ key, ...result });
      }
      
      return {
        success: true,
        results,
        totalConfigs: Object.keys(configs).length,
        successCount: results.filter(r => r.success).length,
        failureCount: results.filter(r => !r.success).length
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 获取系统状态配置
   * @returns {object} 系统状态
   */
  async getSystemStatus() {
    const statusKeys = [
      'server_status',
      'maintenance_mode',
      'magic_free_enabled',
      'cursor_max_enabled',
      'rate_limit_enabled'
    ];
    
    const configs = await this.getConfigs(statusKeys);
    
    return {
      serverStatus: configs.server_status || 'unknown',
      maintenanceMode: configs.maintenance_mode || false,
      magicFreeEnabled: configs.magic_free_enabled || false,
      cursorMaxEnabled: configs.cursor_max_enabled || false,
      rateLimitEnabled: configs.rate_limit_enabled || false,
      isOperational: configs.server_status === 'active' && !configs.maintenance_mode,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * 设置维护模式
   * @param {boolean} enabled - 是否启用
   * @param {string} reason - 维护原因
   * @returns {object} 设置结果
   */
  async setMaintenanceMode(enabled, reason = null) {
    try {
      const results = await this.setBatchConfigs({
        'maintenance_mode': {
          value: enabled,
          type: this.configTypes.BOOLEAN,
          description: `维护模式开关 ${enabled ? '(启用)' : '(禁用)'}`
        },
        'maintenance_reason': {
          value: reason || (enabled ? '系统维护中' : ''),
          type: this.configTypes.STRING,
          description: '维护原因'
        },
        'maintenance_updated_at': {
          value: new Date().toISOString(),
          type: this.configTypes.STRING,
          description: '维护状态最后更新时间'
        }
      });

      return {
        success: results.success,
        maintenanceMode: enabled,
        reason,
        updatedAt: new Date().toISOString()
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  // ===================================================================
  // 辅助方法
  // ===================================================================

  /**
   * 验证和转换值
   * @param {any} value - 原始值
   * @param {string} type - 目标类型
   * @returns {any} 转换后的值
   */
  validateAndConvertValue(value, type) {
    switch (type) {
      case this.configTypes.STRING:
        return String(value);
        
      case this.configTypes.NUMBER:
        const num = Number(value);
        if (isNaN(num)) {
          throw new Error(`Invalid number value: ${value}`);
        }
        return num;
        
      case this.configTypes.BOOLEAN:
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
          const lowerValue = value.toLowerCase();
          if (lowerValue === 'true' || lowerValue === '1') return true;
          if (lowerValue === 'false' || lowerValue === '0') return false;
        }
        if (typeof value === 'number') return Boolean(value);
        throw new Error(`Invalid boolean value: ${value}`);
        
      case this.configTypes.JSON:
        if (typeof value === 'string') {
          try {
            return JSON.parse(value);
          } catch (e) {
            throw new Error(`Invalid JSON value: ${value}`);
          }
        }
        return value; // 假设已经是对象
        
      default:
        throw new Error(`Unknown config type: ${type}`);
    }
  }

  /**
   * 从字符串转换为对应类型
   * @param {string} stringValue - 字符串值
   * @param {string} type - 目标类型
   * @returns {any} 转换后的值
   */
  convertFromString(stringValue, type) {
    switch (type) {
      case this.configTypes.STRING:
        return stringValue;
        
      case this.configTypes.NUMBER:
        return Number(stringValue);
        
      case this.configTypes.BOOLEAN:
        return stringValue === 'true';
        
      case this.configTypes.JSON:
        try {
          return JSON.parse(stringValue);
        } catch (e) {
          return null;
        }
        
      default:
        return stringValue;
    }
  }

  // ===================================================================
  // Redis缓存管理方法
  // ===================================================================

  /**
   * 缓存配置值
   * @param {string} key - 配置键
   * @param {any} value - 配置值
   */
  async cacheConfig(key, value) {
    const cacheKey = `config:${key}`;
    const cacheValue = JSON.stringify(value);
    await this.redis.setex(cacheKey, this.cacheTTL, cacheValue);
  }

  /**
   * 获取缓存的配置值
   * @param {string} key - 配置键
   * @returns {any|null} 缓存的值
   */
  async getCachedConfig(key) {
    const cacheKey = `config:${key}`;
    const cached = await this.redis.get(cacheKey);
    
    if (cached === null) return null;
    
    try {
      return JSON.parse(cached);
    } catch (e) {
      return cached;
    }
  }

  /**
   * 清除配置缓存
   * @param {string} key - 配置键（可选，不提供则清除所有配置缓存）
   */
  async clearConfigCache(key = null) {
    if (key) {
      const cacheKey = `config:${key}`;
      await this.redis.del(cacheKey);
    } else {
      // 清除所有配置缓存
      const pattern = 'config:*';
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    }
  }

  /**
   * 获取配置引擎信息
   * @returns {object} 引擎信息
   */
  getConfigEngineInfo() {
    return {
      configTypes: this.configTypes,
      cacheTTL: this.cacheTTL,
      defaultConfigsCount: Object.keys(this.defaultConfigs).length,
      supportedOperations: [
        'setConfig',
        'getConfig',
        'deleteConfig',
        'getAllConfigs',
        'setBatchConfigs',
        'getSystemStatus',
        'setMaintenanceMode'
      ],
      cachePrefix: 'config:'
    };
  }
}

// 导出配置引擎类
module.exports = ConfigEngine;

