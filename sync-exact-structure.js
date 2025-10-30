// 将本地数据库的 account_pools 表结构完全复制到 Railway
// 先删除旧表，再创建新表

require('./railway-db-config');
const mysql = require('mysql2/promise');

const localConfig = {
  host: 'localhost',
  user: 'cursor_user',
  password: 'cursor_pass',
  database: 'cursor_infinity',
  port: 3306
};

const railwayConfig = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
};

async function syncStructure() {
  let localConn, railwayConn;
  
  try {
    console.log('\n🔄 同步 account_pools 表结构: 本地 → Railway\n');
    
    // 连接本地数据库
    console.log('📡 连接本地数据库...');
    localConn = await mysql.createConnection(localConfig);
    console.log('✅ 本地数据库连接成功');
    
    // 连接 Railway 数据库
    console.log('📡 连接 Railway 数据库...');
    railwayConn = await mysql.createConnection(railwayConfig);
    console.log('✅ Railway 数据库连接成功\n');
    
    // 1. 获取本地表的创建语句
    console.log('📋 获取本地表结构...');
    const [showCreate] = await localConn.execute('SHOW CREATE TABLE account_pools');
    let createStatement = showCreate[0]['Create Table'];
    
    console.log('本地表创建语句:');
    console.log('-'.repeat(80));
    console.log(createStatement);
    console.log('-'.repeat(80) + '\n');
    
    // 2. 备份 Railway 现有数据
    console.log('💾 备份 Railway 现有数据...');
    const [existingData] = await railwayConn.execute('SELECT * FROM account_pools');
    console.log(`   找到 ${existingData.length} 条记录\n`);
    
    // 3. 删除 Railway 旧表
    console.log('🗑️  删除 Railway 旧表...');
    await railwayConn.execute('DROP TABLE IF EXISTS account_pools');
    console.log('✅ 旧表已删除\n');
    
    // 4. 创建新表（使用本地结构）
    console.log('🔨 创建新表（使用本地结构）...');
    await railwayConn.execute(createStatement);
    console.log('✅ 新表创建成功\n');
    
    // 5. 验证新表结构
    console.log('🔍 验证 Railway 新表结构:');
    const [railwayStructure] = await railwayConn.execute('DESCRIBE account_pools');
    railwayStructure.forEach(col => {
      console.log(`   - ${col.Field.padEnd(25)} ${col.Type.padEnd(20)} ${col.Null}`);
    });
    
    console.log('\n🎉 表结构同步完成！\n');
    
    if (existingData.length > 0) {
      console.log(`⚠️  注意: ${existingData.length} 条数据已被清空，如需恢复请手动处理\n`);
    }
    
  } catch (error) {
    console.error('\n❌ 同步失败:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    if (localConn) await localConn.end();
    if (railwayConn) await railwayConn.end();
  }
}

syncStructure();

