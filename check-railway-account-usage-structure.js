// 检查 Railway 数据库的 account_usage 表结构
const mysql = require('mysql2/promise');

const config = {
  host: 'trolley.proxy.rlwy.net',
  user: 'root',
  password: 'KyTdopbyQBNDZkeyeiudAvsxpybXahdu',
  database: 'railway',
  port: 37996
};

async function checkTableStructure() {
  let connection;
  
  try {
    console.log('🔍 连接到 Railway 数据库...');
    connection = await mysql.createConnection(config);
    console.log('✅ 连接成功！\n');
    
    // 检查 account_usage 表结构
    console.log('📋 account_usage 表结构:');
    console.log('='.repeat(80));
    
    const [columns] = await connection.query(`
      SELECT 
        COLUMN_NAME,
        COLUMN_TYPE,
        IS_NULLABLE,
        COLUMN_KEY,
        COLUMN_DEFAULT,
        EXTRA
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = 'railway'
        AND TABLE_NAME = 'account_usage'
      ORDER BY ORDINAL_POSITION
    `);
    
    if (columns.length === 0) {
      console.log('⚠️  表不存在或没有字段！');
    } else {
      console.log(`找到 ${columns.length} 个字段:\n`);
      columns.forEach((col, idx) => {
        console.log(`${idx + 1}. ${col.COLUMN_NAME}`);
        console.log(`   类型: ${col.COLUMN_TYPE}`);
        console.log(`   可空: ${col.IS_NULLABLE}`);
        console.log(`   键: ${col.COLUMN_KEY || 'N/A'}`);
        console.log(`   默认值: ${col.COLUMN_DEFAULT || 'N/A'}`);
        console.log(`   额外: ${col.EXTRA || 'N/A'}`);
        console.log();
      });
    }
    
    // 查询前3条数据看看实际内容
    console.log('='.repeat(80));
    console.log('📊 前3条数据示例:');
    console.log('='.repeat(80));
    
    const [rows] = await connection.query(`
      SELECT * FROM account_usage LIMIT 3
    `);
    
    if (rows.length > 0) {
      console.log(`找到 ${rows.length} 条记录:\n`);
      rows.forEach((row, idx) => {
        console.log(`记录 ${idx + 1}:`);
        console.log(JSON.stringify(row, null, 2));
        console.log();
      });
    } else {
      console.log('表中没有数据');
    }
    
  } catch (error) {
    console.error('❌ 错误:', error.message);
  } finally {
    if (connection) {
      await connection.end();
      console.log('\n✅ 数据库连接已关闭');
    }
  }
}

checkTableStructure();

