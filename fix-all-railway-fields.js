// 完整修复 Railway 数据库 account_pools 表
// 添加所有缺失的字段

require('./railway-db-config');
const mysql = require('mysql2/promise');

const dbConfig = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
};

async function fixAllFields() {
  let connection;
  
  try {
    console.log('\n🔧 完整修复 Railway 数据库 account_pools 表...\n');
    
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ 连接成功\n');
    
    // 获取当前表结构
    const [currentStructure] = await connection.execute('DESCRIBE account_pools');
    const existingFields = currentStructure.map(col => col.Field);
    
    console.log('📋 当前字段:', existingFields.join(', '));
    console.log();
    
    // 需要添加的字段列表（根据本地数据库）
    const fieldsToAdd = [
      { name: 'cdk_type', sql: 'cdk_type VARCHAR(20) AFTER cdk', check: 'cdk_type' },
      { name: 'machine_id_pool', sql: 'machine_id_pool JSON AFTER user_id_pool', check: 'machine_id_pool' },
      { name: 'mac_machine_id_pool', sql: 'mac_machine_id_pool JSON AFTER machine_id_pool', check: 'mac_machine_id_pool' },
      { name: 'dev_device_id_pool', sql: 'dev_device_id_pool JSON AFTER mac_machine_id_pool', check: 'dev_device_id_pool' },
      { name: 'sqm_id_pool', sql: 'sqm_id_pool JSON AFTER dev_device_id_pool', check: 'sqm_id_pool' },
      { name: 'max_accounts', sql: 'max_accounts INT NOT NULL DEFAULT 0 AFTER total_accounts', check: 'max_accounts' },
      { name: 'current_account_id', sql: 'current_account_id VARCHAR(100) AFTER current_index', check: 'current_account_id' },
      { name: 'used_accounts_json', sql: 'used_accounts_json JSON AFTER current_account_id', check: 'used_accounts_json' },
      { name: 'total_used_accounts', sql: 'total_used_accounts INT DEFAULT 0 AFTER used_accounts_json', check: 'total_used_accounts' }
    ];
    
    let addedCount = 0;
    let skippedCount = 0;
    
    for (const field of fieldsToAdd) {
      if (existingFields.includes(field.check)) {
        console.log(`   ⏭️  ${field.name} - 已存在`);
        skippedCount++;
      } else {
        try {
          await connection.execute(`ALTER TABLE account_pools ADD COLUMN ${field.sql}`);
          console.log(`   ✅ ${field.name} - 已添加`);
          addedCount++;
        } catch (error) {
          console.log(`   ❌ ${field.name} - 失败: ${error.message}`);
        }
      }
    }
    
    console.log(`\n📊 添加了 ${addedCount} 个字段，跳过 ${skippedCount} 个已存在的字段\n`);
    
    // 显示最终表结构
    console.log('📋 修复后的完整表结构:');
    const [newStructure] = await connection.execute('DESCRIBE account_pools');
    newStructure.forEach(col => {
      console.log(`   - ${col.Field.padEnd(25)} ${col.Type.padEnd(15)} ${col.Null} ${col.Key} ${col.Default || ''}`);
    });
    
    console.log('\n🎉 数据库表结构修复完成！\n');
    
  } catch (error) {
    console.error('\n❌ 修复失败:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

fixAllFields();

