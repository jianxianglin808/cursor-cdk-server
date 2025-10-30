// Railway 数据库配置文件
// 从连接 URL 解析出的数据库信息

const RAILWAY_DB_CONFIG = {
  host: 'trolley.proxy.rlwy.net',
  user: 'root',
  password: 'KyTdopbyQBNDZkeyeiudAvsxpybXahdu',
  database: 'railway',
  port: 37996
};

// 设置环境变量
process.env.DB_HOST = RAILWAY_DB_CONFIG.host;
process.env.DB_USER = RAILWAY_DB_CONFIG.user;
process.env.DB_PASSWORD = RAILWAY_DB_CONFIG.password;
process.env.DB_NAME = RAILWAY_DB_CONFIG.database;
process.env.DB_PORT = RAILWAY_DB_CONFIG.port.toString();

console.log('✅ Railway 数据库配置已加载');
console.log(`   - 主机: ${RAILWAY_DB_CONFIG.host}`);
console.log(`   - 端口: ${RAILWAY_DB_CONFIG.port}`);
console.log(`   - 数据库: ${RAILWAY_DB_CONFIG.database}`);
console.log(`   - 用户: ${RAILWAY_DB_CONFIG.user}`);

module.exports = RAILWAY_DB_CONFIG;

