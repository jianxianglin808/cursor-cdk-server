// Railway 环境变量适配器
// 在 src/config/database.js 中引入此文件

/**
 * Railway 数据库连接适配
 * Railway 提供两种格式：
 * 1. MYSQL_URL 格式：mysql://user:pass@host:port/dbname
 * 2. 单独变量：MYSQLHOST, MYSQLPORT, MYSQLUSER, MYSQLPASSWORD, MYSQLDATABASE
 * 
 * 注意：Railway的环境变量可能包含 ${{变量名}} 引用，需要手动展开
 */
function adaptRailwayMySQL() {
  console.log('🚂 Railway MySQL 适配器启动...');
  
  // 检查是否有基础变量
  const mysqlDatabase = process.env.MYSQL_DATABASE || process.env.MYSQLDATABASE;
  const mysqlPassword = process.env.MYSQL_ROOT_PASSWORD || process.env.MYSQLPASSWORD;
  const mysqlUser = process.env.MYSQLUSER || process.env.MYSQL_USER || 'root';
  const mysqlPort = process.env.MYSQLPORT || process.env.MYSQL_PORT || '3306';
  
  // Railway的内部域名变量
  const railwayPrivateDomain = process.env.RAILWAY_PRIVATE_DOMAIN;
  
  console.log(`   - 检测到基础变量: database=${mysqlDatabase}, user=${mysqlUser}, port=${mysqlPort}`);
  console.log(`   - Railway内部域名: ${railwayPrivateDomain}`);
  
  // 如果有Railway内部域名和基础变量，直接使用
  if (railwayPrivateDomain && mysqlDatabase && mysqlPassword) {
    console.log('🚂 使用 Railway 内部网络直连');
    
    process.env.DB_HOST = railwayPrivateDomain;
    process.env.DB_PORT = mysqlPort;
    process.env.DB_USER = mysqlUser;
    process.env.DB_PASSWORD = mysqlPassword;
    process.env.DB_NAME = mysqlDatabase;
    
    console.log('✅ Railway MySQL 适配成功（内部域名）');
    console.log(`   - Host: ${process.env.DB_HOST}`);
    console.log(`   - Port: ${process.env.DB_PORT}`);
    console.log(`   - User: ${process.env.DB_USER}`);
    console.log(`   - Database: ${process.env.DB_NAME}`);
    return;
  }
  
  // 方式2：尝试使用 MYSQL_URL（完整连接字符串）
  if (process.env.MYSQL_URL) {
    try {
      // 检查URL是否包含未展开的变量引用
      if (process.env.MYSQL_URL.includes('${{')) {
        console.log('⚠️  MYSQL_URL 包含未展开的变量引用，跳过');
      } else {
        console.log('🚂 检测到 Railway MYSQL_URL，正在适配...');
        
        const dbUrl = new URL(process.env.MYSQL_URL);
        
        process.env.DB_HOST = dbUrl.hostname;
        process.env.DB_PORT = dbUrl.port || '3306';
        process.env.DB_USER = dbUrl.username;
        process.env.DB_PASSWORD = dbUrl.password;
        process.env.DB_NAME = dbUrl.pathname.slice(1);
        
        console.log('✅ Railway MySQL (URL格式) 适配成功');
        console.log(`   - Host: ${process.env.DB_HOST}`);
        return;
      }
    } catch (error) {
      console.error('❌ Railway MYSQL_URL 解析失败:', error.message);
    }
  }
  
  // 方式3：使用单独的环境变量（但要检查是否包含未展开的引用）
  const mysqlHost = process.env.MYSQLHOST || process.env.MYSQL_HOST;
  if (mysqlHost && !mysqlHost.includes('${{')) {
    console.log('🚂 检测到 Railway MySQL 单独环境变量，正在适配...');
    
    process.env.DB_HOST = mysqlHost;
    process.env.DB_PORT = mysqlPort;
    process.env.DB_USER = mysqlUser;
    process.env.DB_PASSWORD = mysqlPassword;
    process.env.DB_NAME = mysqlDatabase;
    
    console.log('✅ Railway MySQL (单独变量) 适配成功');
    console.log(`   - Host: ${process.env.DB_HOST}`);
    return;
  }
  
  console.log('❌ 未能成功适配 Railway MySQL 环境变量');
  console.log('   请在Railway中正确添加MySQL服务引用');
}

/**
 * Railway Redis 连接适配
 * Railway 提供两种格式：
 * 1. REDIS_URL 格式：redis://:password@host:port
 * 2. 单独变量：REDISHOST, REDISPORT, REDISPASSWORD
 * 
 * 注意：Railway的环境变量可能包含 ${{变量名}} 引用，需要手动展开
 */
function adaptRailwayRedis() {
  console.log('🚂 Railway Redis 适配器启动...');
  
  // 检查是否有基础变量
  const redisPassword = process.env.REDIS_PASSWORD || process.env.REDISPASSWORD;
  const redisPort = process.env.REDISPORT || process.env.REDIS_PORT || '6379';
  
  // Railway的内部域名变量
  const railwayPrivateDomain = process.env.RAILWAY_PRIVATE_DOMAIN;
  
  console.log(`   - 检测到基础变量: password=${redisPassword ? '已设置' : '未设置'}, port=${redisPort}`);
  console.log(`   - Railway内部域名: ${railwayPrivateDomain}`);
  
  // 如果有Railway内部域名和密码，直接使用
  if (railwayPrivateDomain && redisPassword) {
    console.log('🚂 使用 Railway 内部网络直连');
    
    process.env.REDIS_HOST = railwayPrivateDomain;
    process.env.REDIS_PORT = redisPort;
    process.env.REDIS_PASSWORD = redisPassword;
    
    console.log('✅ Railway Redis 适配成功（内部域名）');
    console.log(`   - Host: ${process.env.REDIS_HOST}`);
    console.log(`   - Port: ${process.env.REDIS_PORT}`);
    return;
  }
  
  // 方式2：尝试使用 REDIS_URL（完整连接字符串）
  if (process.env.REDIS_URL) {
    try {
      // 检查URL是否包含未展开的变量引用
      if (process.env.REDIS_URL.includes('${{')) {
        console.log('⚠️  REDIS_URL 包含未展开的变量引用，跳过');
      } else {
        console.log('🚂 检测到 Railway REDIS_URL，正在适配...');
        
        const redisUrl = new URL(process.env.REDIS_URL);
        
        process.env.REDIS_HOST = redisUrl.hostname;
        process.env.REDIS_PORT = redisUrl.port || '6379';
        process.env.REDIS_PASSWORD = redisUrl.password || '';
        
        console.log('✅ Railway Redis (URL格式) 适配成功');
        console.log(`   - Host: ${process.env.REDIS_HOST}`);
        return;
      }
    } catch (error) {
      console.error('❌ Railway REDIS_URL 解析失败:', error.message);
    }
  }
  
  // 方式3：使用单独的环境变量（但要检查是否包含未展开的引用）
  const redisHost = process.env.REDISHOST;
  if (redisHost && !redisHost.includes('${{')) {
    console.log('🚂 检测到 Railway Redis 单独环境变量，正在适配...');
    
    process.env.REDIS_HOST = redisHost;
    process.env.REDIS_PORT = redisPort;
    process.env.REDIS_PASSWORD = redisPassword;
    
    console.log('✅ Railway Redis (单独变量) 适配成功');
    console.log(`   - Host: ${process.env.REDIS_HOST}`);
    return;
  }
  
  console.log('❌ 未能成功适配 Railway Redis 环境变量');
  console.log('   请在Railway中正确添加Redis服务引用');
}

/**
 * Railway 端口适配
 * Railway 会动态分配端口到 PORT 环境变量
 */
function adaptRailwayPort() {
  if (process.env.PORT) {
    console.log(`🚂 检测到 Railway PORT 环境变量: ${process.env.PORT}`);
    console.log('✅ 将使用 Railway 分配的端口');
  }
}

/**
 * 执行所有适配
 */
function adaptRailway() {
  console.log('\n🚂 ========================================');
  console.log('   Railway 环境适配器启动');
  console.log('========================================\n');
  
  adaptRailwayMySQL();
  adaptRailwayRedis();
  adaptRailwayPort();
  
  console.log('\n✅ Railway 环境适配完成！\n');
}

// 自动执行适配
adaptRailway();

module.exports = {
  adaptRailwayMySQL,
  adaptRailwayRedis,
  adaptRailwayPort,
  adaptRailway
};

