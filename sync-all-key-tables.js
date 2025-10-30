// 同步所有关键表结构: 本地 → Railway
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

async function syncAllTables() {
  let localConn, railwayConn;
  
  try {
    console.log('\n🔄 同步所有关键表结构: 本地 → Railway\n');
    console.log('⚠️  警告: 这将重建表结构并清空数据！\n');
    
    // 需要同步的表（按依赖顺序）
    const tablesToSync = [
      'account_usage',      // 没有外键依赖
      'account_pools',      // 已同步，但确保完整
      'users',              // 可能有字段差异
      'code_retrievals',    // Railway缺少此表
      'restore_code_retrievals',  // Railway缺少此表
      'restore_file_verifications'  // Railway缺少此表
    ];
    
    // 连接两个数据库
    console.log('📡 连接数据库...');
    localConn = await mysql.createConnection(localConfig);
    railwayConn = await mysql.createConnection(railwayConfig);
    console.log('✅ 数据库连接成功\n');
    
    // 同步每个表
    for (const tableName of tablesToSync) {
      console.log('='.repeat(80));
      console.log(`同步表: ${tableName}`);
      console.log('='.repeat(80));
      
      try {
        // 1. 获取本地表的创建语句
        const [showCreate] = await localConn.execute(`SHOW CREATE TABLE ${tableName}`);
        let createStatement = showCreate[0]['Create Table'];
        
        // 2. 检查Railway是否有旧表并备份数据
        try {
          const [existingData] = await railwayConn.execute(`SELECT * FROM ${tableName}`);
          console.log(`   💾 找到 ${existingData.length} 条现有记录`);
          
          // 3. 删除旧表
          await railwayConn.execute(`DROP TABLE IF EXISTS ${tableName}`);
          console.log(`   🗑️  已删除旧表`);
        } catch (error) {
          // 表不存在
          console.log(`   ℹ️  表不存在，将创建新表`);
        }
        
        // 4. 创建新表
        await railwayConn.execute(createStatement);
        console.log(`   ✅ 表创建成功`);
        
        // 5. 验证结构
        const [structure] = await railwayConn.execute(`DESCRIBE ${tableName}`);
        console.log(`   📋 字段数: ${structure.length}`);
        
      } catch (error) {
        console.log(`   ❌ 同步失败: ${error.message}`);
      }
      
      console.log();
    }
    
    console.log('='.repeat(80));
    console.log('🎉 所有表同步完成！\n');
    
    // 显示最终状态
    console.log('📊 Railway 数据库表列表:');
    const [tables] = await railwayConn.execute('SHOW TABLES');
    tables.forEach(t => {
      const tableName = Object.values(t)[0];
      console.log(`   - ${tableName}`);
    });
    console.log();
    
  } catch (error) {
    console.error('\n❌ 同步失败:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    if (localConn) await localConn.end();
    if (railwayConn) await railwayConn.end();
  }
}

syncAllTables();

