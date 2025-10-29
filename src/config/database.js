// src/config/database.js

// Railway环境变量适配（必须在最开头）
require('../../railway-adapter');

const mysql = require('mysql2/promise');
const Redis = require('ioredis');
const config = require('./index');

// MySQL连接池
const mysqlPool = mysql.createPool({
  ...config.database,
  waitForConnections: true,
  connectionLimit: 50,
  queueLimit: 0
});

// Redis连接（可选）
let redis = null;
let redisEnabled = false;

try {
  // 只在配置了Redis时才尝试连接
  if (config.redis.host && config.redis.host !== 'localhost') {
    redis = new Redis(config.redis);
    redisEnabled = true;
    console.log('ℹ️  Redis配置已加载，等待连接测试...');
  } else {
    console.log('ℹ️  未检测到Redis配置（REDIS_HOST），将以无缓存模式运行');
  }
} catch (error) {
  console.warn('⚠️  Redis初始化失败:', error.message);
  redis = null;
  redisEnabled = false;
}

// 初始化数据库连接
async function initializeDatabase() {
  const status = {
    mysql: false,
    redis: false
  };
  
  try {
    // 测试MySQL连接
    const connection = await mysqlPool.getConnection();
    await connection.ping();
    connection.release();
    console.log('✅ MySQL数据库连接成功');
    status.mysql = true;
  } catch (error) {
    console.error('❌ MySQL连接失败:', error.message);
    status.mysql = false;
  }
  
  // 测试Redis连接（如果启用）
  if (redis && redisEnabled) {
    try {
      await redis.ping();
      console.log('✅ Redis连接成功（缓存已启用）');
      status.redis = true;
    } catch (error) {
      console.warn('⚠️  Redis连接失败:', error.message);
      console.warn('   将以无缓存模式运行');
      status.redis = false;
      redis = null;
      redisEnabled = false;
    }
  } else {
    console.log('ℹ️  Redis未启用，应用将以无缓存模式运行');
    status.redis = false;
  }
  
  // 只要MySQL连接成功就返回true
  return status.mysql;
}

// 关闭连接函数
async function closeConnections() {
  try {
    await mysqlPool.end();
    if (redis && redisEnabled) {
      await redis.quit();
    }
    console.log('✅ 数据库连接已关闭');
  } catch (error) {
    console.error('❌ 关闭数据库连接时出错:', error.message);
  }
}

// 获取数据库连接的辅助函数
async function getConnection() {
  return await mysqlPool.getConnection();
}

module.exports = { 
  mysqlPool, 
  redis, 
  redisEnabled,
  initializeDatabase, 
  closeConnections,
  getConnection 
};