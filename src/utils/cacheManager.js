// src/utils/cacheManager.js - Redis缓存管理器
// 严格按照架构文件.md中的Redis缓存设计

const { redis, redisEnabled } = require('../config/database');

class CacheManager {
  constructor() {
    this.redis = redis;
    this.enabled = redisEnabled && redis !== null;
    
    // 缓存键前缀定义（完全匹配架构文件）
    this.prefixes = {
      permission: 'permission',     // permission:{cdk}:{feature}
      points: 'points',            // points:{user_id}
      config: 'config',            // config:{key}
      nonce: 'nonce',              // nonce:{nonce_value}
      jwt: 'jwt',                  // jwt:{user_id}
      devices: 'devices'           // devices:{user_id}
    };
    
    // TTL配置（严格匹配架构文件）
    this.ttl = {
      permission: 300,    // 权限验证缓存: 300秒 (5分钟)
      points: 30,         // 积分余额缓存: 30秒
      config: 60,         // 系统配置缓存: 60秒
      nonce: 300,         // Nonce防重放缓存: 300秒 (5分钟)
      jwt: 7200,          // JWT令牌缓存: 7200秒 (2小时)
      devices: 600        // 设备绑定缓存: 600秒 (10分钟)
    };
  }

  // ===================================================================
  // 权限验证缓存: permission:{cdk}:{feature}
  // ===================================================================
  
  /**
   * 设置权限缓存
   * @param {string} cdk - CDK代码
   * @param {string} feature - 功能名称 (magic_free, cursor_max, etc.)
   * @param {object} permission - {allowed: boolean, level: string, expires: timestamp}
   */
  async setPermission(cdk, feature, permission) {
    if (!this.enabled) return; // Redis未启用时跳过
    const key = `${this.prefixes.permission}:${cdk}:${feature}`;
    const value = JSON.stringify({
      ...permission,
      expires: Date.now() + (this.ttl.permission * 1000)
    });
    await this.redis.setex(key, this.ttl.permission, value);
  }

  /**
   * 获取权限缓存
   * @param {string} cdk - CDK代码
   * @param {string} feature - 功能名称
   * @returns {object|null} 权限信息或null
   */
  async getPermission(cdk, feature) {
    if (!this.enabled) return null; // Redis未启用时返回null，触发数据库查询
    const key = `${this.prefixes.permission}:${cdk}:${feature}`;
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) : null;
  }

  // ===================================================================
  // 积分余额缓存: points:{user_id}
  // ===================================================================
  
  /**
   * 设置积分缓存
   * @param {number} userId - 用户ID
   * @param {object} pointsData - {points: number, updated: timestamp}
   */
  async setPoints(userId, pointsData) {
    if (!this.enabled) return;
    const key = `${this.prefixes.points}:${userId}`;
    const value = JSON.stringify({
      ...pointsData,
      updated: Date.now()
    });
    await this.redis.setex(key, this.ttl.points, value);
  }

  /**
   * 获取积分缓存
   * @param {number} userId - 用户ID
   * @returns {object|null} 积分信息或null
   */
  async getPoints(userId) {
    if (!this.enabled) return null;
    const key = `${this.prefixes.points}:${userId}`;
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) : null;
  }

  /**
   * 删除积分缓存（积分变更时）
   * @param {number} userId - 用户ID
   */
  async deletePoints(userId) {
    if (!this.enabled) return;
    const key = `${this.prefixes.points}:${userId}`;
    await this.redis.del(key);
  }

  // ===================================================================
  // 系统配置缓存: config:{key}
  // ===================================================================
  
  /**
   * 设置系统配置缓存
   * @param {string} configKey - 配置键
   * @param {any} value - 配置值
   */
  async setConfig(configKey, value) {
    if (!this.enabled) return;
    const key = `${this.prefixes.config}:${configKey}`;
    const cacheValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
    await this.redis.setex(key, this.ttl.config, cacheValue);
  }

  /**
   * 获取系统配置缓存
   * @param {string} configKey - 配置键
   * @returns {any|null} 配置值或null
   */
  async getConfig(configKey) {
    if (!this.enabled) return null;
    const key = `${this.prefixes.config}:${configKey}`;
    const value = await this.redis.get(key);
    if (!value) return null;
    
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }

  // ===================================================================
  // Nonce防重放缓存: nonce:{nonce_value}
  // ===================================================================
  
  /**
   * 设置Nonce缓存
   * @param {string} nonceValue - Nonce值
   * @returns {boolean} 是否设置成功（false表示已存在）
   */
  async setNonce(nonceValue) {
    if (!this.enabled) return true; // Redis未启用时，允许所有请求通过（降级处理）
    const key = `${this.prefixes.nonce}:${nonceValue}`;
    const value = JSON.stringify({
      used: true,
      timestamp: Date.now()
    });
    
    // 使用SETNX确保原子性，防止重放攻击
    const result = await this.redis.set(key, value, 'EX', this.ttl.nonce, 'NX');
    return result === 'OK';
  }

  /**
   * 检查Nonce是否已使用
   * @param {string} nonceValue - Nonce值
   * @returns {boolean} 是否已使用
   */
  async isNonceUsed(nonceValue) {
    if (!this.enabled) return false; // Redis未启用时，不检查Nonce（降级处理）
    const key = `${this.prefixes.nonce}:${nonceValue}`;
    const exists = await this.redis.exists(key);
    return exists === 1;
  }

  // ===================================================================
  // JWT令牌缓存: jwt:{user_id}
  // ===================================================================
  
  /**
   * 设置JWT令牌缓存
   * @param {number} userId - 用户ID
   * @param {object} tokenData - {token: string, expires: timestamp}
   */
  async setJWT(userId, tokenData) {
    if (!this.enabled) return;
    const key = `${this.prefixes.jwt}:${userId}`;
    const value = JSON.stringify(tokenData);
    await this.redis.setex(key, this.ttl.jwt, value);
  }

  /**
   * 获取JWT令牌缓存
   * @param {number} userId - 用户ID
   * @returns {object|null} 令牌信息或null
   */
  async getJWT(userId) {
    if (!this.enabled) return null;
    const key = `${this.prefixes.jwt}:${userId}`;
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) : null;
  }

  /**
   * 删除JWT令牌缓存
   * @param {number} userId - 用户ID
   */
  async deleteJWT(userId) {
    if (!this.enabled) return;
    const key = `${this.prefixes.jwt}:${userId}`;
    await this.redis.del(key);
  }

  // ===================================================================
  // 设备绑定缓存: devices:{user_id}
  // ===================================================================
  
  /**
   * 设置设备绑定缓存
   * @param {number} userId - 用户ID
   * @param {object} devicesData - {count: number, codes: string[], updated: timestamp}
   */
  async setDevices(userId, devicesData) {
    if (!this.enabled) return;
    const key = `${this.prefixes.devices}:${userId}`;
    const value = JSON.stringify({
      ...devicesData,
      updated: Date.now()
    });
    await this.redis.setex(key, this.ttl.devices, value);
  }

  /**
   * 获取设备绑定缓存
   * @param {number} userId - 用户ID
   * @returns {object|null} 设备信息或null
   */
  async getDevices(userId) {
    if (!this.enabled) return null;
    const key = `${this.prefixes.devices}:${userId}`;
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) : null;
  }

  /**
   * 删除设备绑定缓存（设备变更时）
   * @param {number} userId - 用户ID
   */
  async deleteDevices(userId) {
    if (!this.enabled) return;
    const key = `${this.prefixes.devices}:${userId}`;
    await this.redis.del(key);
  }

  // ===================================================================
  // 通用缓存操作
  // ===================================================================
  
  /**
   * 清空所有缓存
   */
  async flushAll() {
    await this.redis.flushall();
  }

  /**
   * 获取缓存状态信息
   * @returns {object} 缓存统计信息
   */
  async getCacheStats() {
    const info = await this.redis.info('memory');
    const keyCount = await this.redis.dbsize();
    
    return {
      keyCount,
      memoryInfo: info,
      connected: this.redis.status === 'ready'
    };
  }

  /**
   * 批量删除特定前缀的缓存
   * @param {string} prefix - 缓存前缀
   */
  async deleteByPrefix(prefix) {
    const keys = await this.redis.keys(`${prefix}:*`);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}

// 创建全局缓存管理器实例
const cacheManager = new CacheManager();

module.exports = cacheManager;


