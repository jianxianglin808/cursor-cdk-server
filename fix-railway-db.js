// 快速修复 Railway 数据库结构
require('./railway-db-config');

const mysql = require('mysql2/promise');

const dbConfig = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
};

async function fixDatabase() {
  let connection;
  
  try {
    console.log('\n🔧 修复 Railway 数据库结构...\n');
    
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ 连接成功\n');
    
    // 查看当前表结构
    console.log('📋 当前 account_pools 表结构:');
    const [currentStructure] = await connection.execute('DESCRIBE account_pools');
    currentStructure.forEach(col => {
      console.log(`   - ${col.Field}: ${col.Type}`);
    });
    
    // 检查是否需要添加 cdk_type 字段
    const hasCdkType = currentStructure.some(col => col.Field === 'cdk_type');
    
    if (!hasCdkType) {
      console.log('\n⚠️  缺少 cdk_type 字段，正在添加...');
      await connection.execute(`
        ALTER TABLE account_pools 
        ADD COLUMN cdk_type VARCHAR(20) AFTER cdk
      `);
      console.log('✅ cdk_type 字段已添加');
    } else {
      console.log('\n✅ cdk_type 字段已存在');
    }
    
    // 再次查看表结构确认
    console.log('\n📋 修复后的 account_pools 表结构:');
    const [newStructure] = await connection.execute('DESCRIBE account_pools');
    newStructure.forEach(col => {
      console.log(`   - ${col.Field}: ${col.Type}`);
    });
    
    console.log('\n🎉 数据库结构修复完成！\n');
    
  } catch (error) {
    console.error('\n❌ 修复失败:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

fixDatabase();

