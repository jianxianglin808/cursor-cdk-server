// 简单直接地执行数据库迁移
const mysql = require('mysql2/promise');

const config = {
  host: 'trolley.proxy.rlwy.net',
  user: 'root',
  password: 'KyTdopbyQBNDZkeyeiudAvsxpybXahdu',
  database: 'railway',
  port: 37996
};

// 要添加的字段列表
const fieldsToAdd = [
  { name: 'account_type', sql: "ALTER TABLE account_usage ADD COLUMN account_type VARCHAR(50) DEFAULT 'free_trial' AFTER account_password" },
  { name: 'individual_membership_type', sql: "ALTER TABLE account_usage ADD COLUMN individual_membership_type VARCHAR(50) AFTER account_type" },
  { name: 'trial_days_remaining', sql: "ALTER TABLE account_usage ADD COLUMN trial_days_remaining INT DEFAULT 0 AFTER individual_membership_type" },
  { name: 'days_remaining_on_trial', sql: "ALTER TABLE account_usage ADD COLUMN days_remaining_on_trial INT DEFAULT 0 AFTER trial_days_remaining" },
  { name: 'gpt4_usage', sql: "ALTER TABLE account_usage ADD COLUMN gpt4_usage INT DEFAULT 0 AFTER days_remaining_on_trial" },
  { name: 'claude_usage', sql: "ALTER TABLE account_usage ADD COLUMN claude_usage INT DEFAULT 0 AFTER gpt4_usage" },
  { name: 'total_usage', sql: "ALTER TABLE account_usage ADD COLUMN total_usage INT DEFAULT 0 AFTER claude_usage" },
  { name: 'last_refresh_time', sql: "ALTER TABLE account_usage ADD COLUMN last_refresh_time TIMESTAMP NULL AFTER total_usage" },
  { name: 'refresh_status', sql: "ALTER TABLE account_usage ADD COLUMN refresh_status VARCHAR(20) AFTER last_refresh_time" },
  { name: 'refresh_error', sql: "ALTER TABLE account_usage ADD COLUMN refresh_error TEXT AFTER refresh_status" },
  { name: 'register_time', sql: "ALTER TABLE account_usage ADD COLUMN register_time VARCHAR(50) AFTER refresh_error" },
  { name: 'register_timestamp', sql: "ALTER TABLE account_usage ADD COLUMN register_timestamp BIGINT DEFAULT 0 AFTER register_time" },
  { name: 'auth_info', sql: "ALTER TABLE account_usage ADD COLUMN auth_info TEXT AFTER register_timestamp" }
];

async function addFields() {
  let connection;
  
  try {
    console.log('🔌 连接到 Railway 数据库...\n');
    connection = await mysql.createConnection(config);
    console.log('✅ 连接成功！\n');
    
    console.log('📝 开始添加字段...');
    console.log('='.repeat(70));
    
    let added = 0;
    let skipped = 0;
    
    for (const field of fieldsToAdd) {
      try {
        console.log(`正在添加: ${field.name}...`);
        await connection.query(field.sql);
        added++;
        console.log(`  ✅ 成功\n`);
      } catch (error) {
        if (error.code === 'ER_DUP_FIELDNAME') {
          skipped++;
          console.log(`  ⏭️  已存在，跳过\n`);
        } else {
          console.log(`  ❌ 失败: ${error.message}\n`);
          throw error;
        }
      }
    }
    
    console.log('='.repeat(70));
    console.log(`\n📊 结果: 新增 ${added} 个字段，跳过 ${skipped} 个已存在的字段\n`);
    
    // 验证
    console.log('🔍 验证字段...');
    const [columns] = await connection.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = 'railway' 
        AND TABLE_NAME = 'account_usage'
      ORDER BY ORDINAL_POSITION
    `);
    
    console.log(`\n✅ account_usage 表现在有 ${columns.length} 个字段:`);
    columns.forEach((col, idx) => {
      console.log(`  ${idx + 1}. ${col.COLUMN_NAME}`);
    });
    
    console.log('\n' + '='.repeat(70));
    console.log('🎉 迁移完成！所有字段已添加到 Railway 数据库！');
    console.log('='.repeat(70));
    
  } catch (error) {
    console.error('\n❌ 错误:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('\n✅ 数据库连接已关闭\n');
    }
  }
}

addFields();

