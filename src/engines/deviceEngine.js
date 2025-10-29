// src/engines/deviceEngine.js - 设备引擎实现
// 严格按照架构文件.md和各个端点拦截数据标准实现

const crypto = require('crypto');

class DeviceEngine {
  constructor(mysql, redis) {
    this.mysql = mysql;
    this.redis = redis;
    
    // 设备配置（严格匹配架构文件.md）
    this.deviceConfig = {
      prefix: 'CI_',                    // 设备码前缀
      contentLength: 64,                // 64位十六进制字符串
      totalLength: 67,                  // CI_ + 64字符 = 67位总长度
      maxDevicesPerUser: 2,             // 所有CDK类型统一2台设备限制
      cacheKeyPrefix: 'devices'
    };
    
    // 缓存TTL（10分钟）
    this.cacheTTL = 600;
  }

  /**
   * 生成设备码（严格按照架构文件.md规格）
   * @returns {string} 设备码，格式：CI_[64位十六进制]
   */
  generateDeviceCode() {
    // 生成32字节随机数据，转换为64位十六进制字符串
    const randomBytes = crypto.randomBytes(32);
    const hexString = randomBytes.toString('hex');
    
    // 添加CI_前缀
    const deviceCode = this.deviceConfig.prefix + hexString;
    
    // 验证长度
    if (deviceCode.length !== this.deviceConfig.totalLength) {
      throw new Error(`Generated device code length mismatch: expected ${this.deviceConfig.totalLength}, got ${deviceCode.length}`);
    }
    
    return deviceCode;
  }

  /**
   * 验证设备码格式
   * @param {string} deviceCode - 设备码
   * @returns {boolean} 是否有效
   */
  isValidDeviceCode(deviceCode) {
    if (!deviceCode || typeof deviceCode !== 'string') {
      return false;
    }
    
    // 检查总长度
    if (deviceCode.length !== this.deviceConfig.totalLength) {
      return false;
    }
    
    // 检查前缀
    if (!deviceCode.startsWith(this.deviceConfig.prefix)) {
      return false;
    }
    
    // 检查十六进制内容
    const content = deviceCode.slice(this.deviceConfig.prefix.length);
    if (content.length !== this.deviceConfig.contentLength) {
      return false;
    }
    
    // 验证是否为有效的十六进制
    const hexPattern = /^[a-f0-9]+$/i;
    return hexPattern.test(content);
  }

  /**
   * 绑定设备到用户
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 插件版本
   * @param {object} existingConnection - 可选的现有数据库连接（用于事务）
   * @returns {object} 绑定结果
   */
  async bindDevice(userId, deviceCode, version = null, existingConnection = null) {
    try {
      // 验证设备码格式
      if (!this.isValidDeviceCode(deviceCode)) {
        throw new Error('Invalid device code format');
      }

      // 如果提供了现有连接，使用它；否则创建新连接
      const shouldManageTransaction = !existingConnection;
      const connection = existingConnection || await this.mysql.getConnection();
      
      if (shouldManageTransaction) {
        await connection.beginTransaction();
      }

      try {
        // 检查该CDK已绑定的设备数量限制（FOR UPDATE锁定）
        const countQuery = `SELECT COUNT(*) as deviceCount FROM device_bindings WHERE user_id = ? FOR UPDATE`;
        const [countRows] = await connection.execute(countQuery, [userId]);
        
        const currentCount = countRows[0].deviceCount;
        if (currentCount >= this.deviceConfig.maxDevicesPerUser) {
          throw new Error(`CDK已达到最大设备数限制: ${this.deviceConfig.maxDevicesPerUser}台设备`);
        }

        // 检查设备是否已绑定到该CDK（避免重复绑定）
        const existQuery = `SELECT id FROM device_bindings WHERE user_id = ? AND device_code = ?`;
        const [existRows] = await connection.execute(existQuery, [userId, deviceCode]);
        
        if (existRows.length > 0) {
          throw new Error('该设备已绑定到此CDK');
        }

        // 注意：设备码可以绑定多个CDK，所以不需要检查设备是否绑定到其他用户
        // 但是需要检查当前CDK是否已经达到设备限制

        // 插入设备绑定记录
        const insertQuery = `
          INSERT INTO device_bindings (user_id, device_code, version, bound_at, last_used_at)
          VALUES (?, ?, ?, NOW(), NOW())
        `;
        
        const [insertResult] = await connection.execute(insertQuery, [userId, deviceCode, version]);

        // 只有在自己管理事务时才提交
        if (shouldManageTransaction) {
          await connection.commit();
          connection.release();
        }

        // 清除设备缓存
        await this.clearDeviceCache(userId);

        return {
          success: true,
          userId,
          deviceCode,
          version,
          bindingId: insertResult.insertId,
          boundAt: new Date(),
          currentDeviceCount: currentCount + 1,
          maxDevices: this.deviceConfig.maxDevicesPerUser
        };

      } catch (error) {
        // 只有在自己管理事务时才回滚和释放连接
        if (shouldManageTransaction) {
          await connection.rollback();
          connection.release();
        }
        throw error;
      }

    } catch (error) {
      return {
        success: false,
        error: error.message,
        userId,
        deviceCode
      };
    }
  }

  /**
   * 解绑设备
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @returns {object} 解绑结果
   */
  async unbindDevice(userId, deviceCode) {
    try {
      // 验证设备码格式
      if (!this.isValidDeviceCode(deviceCode)) {
        throw new Error('Invalid device code format');
      }

      // 权限检查：只能解绑自己的设备
      const permissionQuery = `SELECT id FROM device_bindings WHERE user_id = ? AND device_code = ?`;
      const [permissionRows] = await this.mysql.execute(permissionQuery, [userId, deviceCode]);
      
      if (permissionRows.length === 0) {
        throw new Error('Device not found or permission denied');
      }

      // 数据清理：删除设备绑定记录
      const deleteQuery = `DELETE FROM device_bindings WHERE user_id = ? AND device_code = ?`;
      const [deleteResult] = await this.mysql.execute(deleteQuery, [userId, deviceCode]);

      if (deleteResult.affectedRows === 0) {
        throw new Error('Failed to unbind device');
      }

      // 记录解绑操作日志
      const logQuery = `
        INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, created_at)
        VALUES ('unbind_device', ?, ?, ?, ?, ?, NOW())
      `;
      
      const logData = JSON.stringify({
        action: 'device_unbind',
        deviceCode: deviceCode,
        unboundAt: new Date().toISOString()
      });

      await this.mysql.execute(logQuery, [userId, deviceCode, null, logData, 200]);

      // 清除设备缓存
      await this.clearDeviceCache(userId);

      // 获取当前设备数量
      const countQuery = `SELECT COUNT(*) as deviceCount FROM device_bindings WHERE user_id = ?`;
      const [countRows] = await this.mysql.execute(countQuery, [userId]);

      return {
        success: true,
        userId,
        deviceCode,
        unboundAt: new Date(),
        remainingDevices: countRows[0].deviceCount,
        maxDevices: this.deviceConfig.maxDevicesPerUser
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        userId,
        deviceCode
      };
    }
  }

  /**
   * 获取用户设备列表
   * @param {number} userId - 用户ID
   * @returns {object} 设备列表
   */
  async getUserDevices(userId) {
    try {
      // 先从缓存获取
      const cached = await this.getCachedDevices(userId);
      if (cached) {
        return cached;
      }

      // 从数据库查询
      const query = `
        SELECT id, device_code, version, bound_at, last_used_at
        FROM device_bindings 
        WHERE user_id = ?
        ORDER BY bound_at DESC
      `;
      
      const [rows] = await this.mysql.execute(query, [userId]);

      const devices = rows.map(row => ({
        id: row.id,
        deviceCode: row.device_code,
        version: row.version,
        boundAt: row.bound_at,
        lastUsedAt: row.last_used_at,
        isValid: this.isValidDeviceCode(row.device_code)
      }));

      const result = {
        userId,
        devices,
        count: devices.length,
        maxDevices: this.deviceConfig.maxDevicesPerUser,
        hasCapacity: devices.length < this.deviceConfig.maxDevicesPerUser,
        lastUpdated: new Date()
      };

      // 缓存结果
      await this.cacheDevices(userId, result);

      return result;

    } catch (error) {
      return {
        userId,
        devices: [],
        count: 0,
        error: error.message
      };
    }
  }

  /**
   * 检查设备绑定权限（返回详细的权限信息）
   * @param {number} userId - 用户ID 
   * @param {string} deviceCode - 设备码
   * @returns {object} 权限检查结果
   */
  async checkDeviceBindingPermission(userId, deviceCode) {
    try {
      // 验证设备码格式
      if (!this.isValidDeviceCode(deviceCode)) {
        return {
          allowed: false,
          errorMessage: 'Invalid device code format',
          currentDeviceCount: 0,
          maxDevices: this.deviceConfig.maxDevicesPerUser
        };
      }

      // 获取当前设备绑定数量
      const countQuery = `SELECT COUNT(*) as deviceCount FROM device_bindings WHERE user_id = ?`;
      const [countRows] = await this.mysql.execute(countQuery, [userId]);
      
      const currentCount = countRows[0].deviceCount;
      const maxDevices = this.deviceConfig.maxDevicesPerUser;
      
      // 检查是否超出限制
      if (currentCount >= maxDevices) {
        return {
          allowed: false,
          errorMessage: `已达到设备绑定上限，最多允许${maxDevices}台设备`,
          currentDeviceCount: currentCount,
          maxDevices: maxDevices
        };
      }

      // 检查设备是否已绑定到其他用户
      const otherUserQuery = `SELECT user_id FROM device_bindings WHERE device_code = ?`;
      const [otherUserRows] = await this.mysql.execute(otherUserQuery, [deviceCode]);
      
      if (otherUserRows.length > 0 && otherUserRows[0].user_id !== userId) {
        return {
          allowed: false,
          errorMessage: '设备已被其他用户绑定',
          currentDeviceCount: currentCount,
          maxDevices: maxDevices
        };
      }

      // 检查设备是否已绑定到当前用户
      const existQuery = `SELECT id FROM device_bindings WHERE user_id = ? AND device_code = ?`;
      const [existRows] = await this.mysql.execute(existQuery, [userId, deviceCode]);
      
      if (existRows.length > 0) {
        return {
          allowed: false,
          errorMessage: '设备已绑定到当前用户',
          currentDeviceCount: currentCount,
          maxDevices: maxDevices
        };
      }

      // 权限检查通过
      return {
        allowed: true,
        currentDeviceCount: currentCount,
        maxDevices: maxDevices,
        remainingSlots: maxDevices - currentCount
      };

    } catch (error) {
      console.error('Device permission check failed:', error);
      return {
        allowed: false,
        errorMessage: 'Device permission check failed',
        currentDeviceCount: 0,
        maxDevices: this.deviceConfig.maxDevicesPerUser,
        error: error.message
      };
    }
  }

  /**
   * 检查设备绑定状态
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @returns {object} 绑定状态
   */
  async checkDeviceBinding(userId, deviceCode) {
    try {
      // 验证设备码格式
      if (!this.isValidDeviceCode(deviceCode)) {
        return {
          bound: false,
          error: 'Invalid device code format'
        };
      }

      const query = `
        SELECT id, version, bound_at, last_used_at
        FROM device_bindings 
        WHERE user_id = ? AND device_code = ?
      `;
      
      const [rows] = await this.mysql.execute(query, [userId, deviceCode]);

      if (rows.length === 0) {
        return {
          bound: false,
          userId,
          deviceCode
        };
      }

      const binding = rows[0];
      return {
        bound: true,
        userId,
        deviceCode,
        bindingId: binding.id,
        version: binding.version,
        boundAt: binding.bound_at,
        lastUsedAt: binding.last_used_at
      };

    } catch (error) {
      return {
        bound: false,
        error: error.message,
        userId,
        deviceCode
      };
    }
  }

  /**
   * 更新设备最后使用时间
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @returns {object} 更新结果
   */
  async updateDeviceLastUsed(userId, deviceCode) {
    try {
      const query = `
        UPDATE device_bindings 
        SET last_used_at = NOW() 
        WHERE user_id = ? AND device_code = ?
      `;
      
      const [result] = await this.mysql.execute(query, [userId, deviceCode]);

      if (result.affectedRows === 0) {
        throw new Error('Device binding not found');
      }

      // 清除缓存以确保数据一致性
      await this.clearDeviceCache(userId);

      return {
        success: true,
        userId,
        deviceCode,
        updatedAt: new Date()
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        userId,
        deviceCode
      };
    }
  }

  /**
   * 获取设备统计信息
   * @param {number} userId - 用户ID（可选）
   * @returns {object} 统计信息
   */
  async getDeviceStatistics(userId = null) {
    try {
      let queries = [];
      let params = [];

      if (userId) {
        // 单个用户的设备统计
        queries = [
          'SELECT COUNT(*) as totalDevices FROM device_bindings WHERE user_id = ?',
          'SELECT COUNT(DISTINCT version) as uniqueVersions FROM device_bindings WHERE user_id = ?',
          'SELECT version, COUNT(*) as count FROM device_bindings WHERE user_id = ? GROUP BY version'
        ];
        params = [userId, userId, userId];
      } else {
        // 全局设备统计
        queries = [
          'SELECT COUNT(*) as totalDevices FROM device_bindings',
          'SELECT COUNT(DISTINCT user_id) as uniqueUsers FROM device_bindings',
          'SELECT COUNT(DISTINCT version) as uniqueVersions FROM device_bindings',
          'SELECT version, COUNT(*) as count FROM device_bindings GROUP BY version',
          'SELECT DATE(bound_at) as date, COUNT(*) as count FROM device_bindings GROUP BY DATE(bound_at) ORDER BY date DESC LIMIT 30'
        ];
        params = [];
      }

      const results = await Promise.all(
        queries.map((query, index) => 
          this.mysql.execute(query, params[index] ? [params[index]] : [])
        )
      );

      if (userId) {
        return {
          userId,
          totalDevices: results[0][0][0].totalDevices,
          maxDevices: this.deviceConfig.maxDevicesPerUser,
          hasCapacity: results[0][0][0].totalDevices < this.deviceConfig.maxDevicesPerUser,
          uniqueVersions: results[1][0][0].uniqueVersions,
          versionDistribution: results[2][0]
        };
      } else {
        return {
          totalDevices: results[0][0][0].totalDevices,
          uniqueUsers: results[1][0][0].uniqueUsers,
          uniqueVersions: results[2][0][0].uniqueVersions,
          averageDevicesPerUser: results[1][0][0].uniqueUsers > 0 ? 
            (results[0][0][0].totalDevices / results[1][0][0].uniqueUsers).toFixed(2) : 0,
          versionDistribution: results[3][0],
          dailyBindings: results[4][0]
        };
      }

    } catch (error) {
      return {
        error: error.message,
        userId
      };
    }
  }

  /**
   * 批量生成设备码
   * @param {number} count - 生成数量
   * @returns {string[]} 设备码数组
   */
  generateBatchDeviceCodes(count) {
    const deviceCodes = [];
    
    for (let i = 0; i < count; i++) {
      deviceCodes.push(this.generateDeviceCode());
    }
    
    // 检查重复（虽然概率极低）
    const uniqueCodes = [...new Set(deviceCodes)];
    if (uniqueCodes.length !== count) {
      console.warn(`Generated ${count} device codes but only ${uniqueCodes.length} are unique`);
    }
    
    return uniqueCodes;
  }

  // ===================================================================
  // Redis缓存管理方法
  // ===================================================================

  /**
   * 缓存用户设备信息
   * @param {number} userId - 用户ID
   * @param {object} deviceInfo - 设备信息
   */
  async cacheDevices(userId, deviceInfo) {
    const key = `${this.deviceConfig.cacheKeyPrefix}:${userId}`;
    const value = JSON.stringify(deviceInfo);
    await this.redis.setex(key, this.cacheTTL, value);
  }

  /**
   * 获取缓存的用户设备信息
   * @param {number} userId - 用户ID
   * @returns {object|null} 缓存的设备信息
   */
  async getCachedDevices(userId) {
    const key = `${this.deviceConfig.cacheKeyPrefix}:${userId}`;
    const cached = await this.redis.get(key);
    return cached ? JSON.parse(cached) : null;
  }

  /**
   * 清除用户设备缓存
   * @param {number} userId - 用户ID
   */
  async clearDeviceCache(userId) {
    const key = `${this.deviceConfig.cacheKeyPrefix}:${userId}`;
    await this.redis.del(key);
  }

  // ===================================================================
  // 辅助方法
  // ===================================================================

  /**
   * 获取设备配置信息
   * @returns {object} 设备配置
   */
  getDeviceConfig() {
    return {
      ...this.deviceConfig,
      sampleDeviceCode: this.generateDeviceCode(),
      formatDescription: `${this.deviceConfig.prefix}[${this.deviceConfig.contentLength}位十六进制字符]`,
      totalLength: this.deviceConfig.totalLength
    };
  }

  /**
   * 验证设备码并返回详细信息
   * @param {string} deviceCode - 设备码
   * @returns {object} 验证详情
   */
  validateDeviceCodeDetails(deviceCode) {
    const isValid = this.isValidDeviceCode(deviceCode);
    
    return {
      deviceCode,
      valid: isValid,
      length: deviceCode ? deviceCode.length : 0,
      expectedLength: this.deviceConfig.totalLength,
      hasCorrectPrefix: deviceCode ? deviceCode.startsWith(this.deviceConfig.prefix) : false,
      prefix: deviceCode ? deviceCode.substring(0, this.deviceConfig.prefix.length) : '',
      content: deviceCode && deviceCode.length > this.deviceConfig.prefix.length ? 
        deviceCode.substring(this.deviceConfig.prefix.length) : '',
      contentLength: deviceCode && deviceCode.length > this.deviceConfig.prefix.length ? 
        deviceCode.substring(this.deviceConfig.prefix.length).length : 0,
      expectedContentLength: this.deviceConfig.contentLength,
      isValidHex: deviceCode && deviceCode.length > this.deviceConfig.prefix.length ? 
        /^[a-f0-9]+$/i.test(deviceCode.substring(this.deviceConfig.prefix.length)) : false
    };
  }
}

// 导出设备引擎类
module.exports = DeviceEngine;

