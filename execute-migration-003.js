// 执行数据库迁移 003 - 添加订阅信息字段
const mysql = require('mysql2/promise');
const fs = require('fs').promises;
const path = require('path');

const config = {
  host: 'trolley.proxy.rlwy.net',
  user: 'root',
  password: 'KyTdopbyQBNDZkeyeiudAvsxpybXahdu',
  database: 'railway',
  port: 37996,
  multipleStatements: true
};

async function executeMigration() {
  let connection;
  
  try {
    console.log('🚀 开始执行数据库迁移 003...\n');
    
    // 读取 SQL 文件
    const sqlPath = path.join(__dirname, 'database', 'migrations', '003_add_subscription_fields.sql');
    console.log(`📄 读取 SQL 文件: ${sqlPath}`);
    const sql = await fs.readFile(sqlPath, 'utf8');
    console.log('✅ SQL 文件读取成功\n');
    
    // 连接数据库
    console.log('🔌 连接到 Railway 数据库...');
    connection = await mysql.createConnection(config);
    console.log('✅ 数据库连接成功\n');
    
    // 执行迁移（逐条执行，忽略已存在的列错误）
    console.log('⚙️  执行 SQL 语句...');
    console.log('='.repeat(70));
    
    // 处理换行符并分割语句
    const normalizedSql = sql.replace(/\r\n/g, '\n');
    const statements = normalizedSql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--') && !s.startsWith('USE'));
    
    console.log(`发现 ${statements.length} 条 SQL 语句\n`);
    
    // 打印前3条语句来调试
    console.log('前3条语句:');
    statements.slice(0, 3).forEach((stmt, idx) => {
      console.log(`${idx + 1}: ${stmt.substring(0, 80)}...`);
    });
    console.log();
    
    let successCount = 0;
    let skipCount = 0;
    
    // 先切换到 railway 数据库
    await connection.query('USE railway');
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      
      if (statement.toLowerCase().includes('select')) {
        continue;
      }
      
      // 提取列名用于显示
      let columnName = 'unknown';
      if (statement.toLowerCase().includes('add column')) {
        const match = statement.match(/ADD COLUMN (\w+)/i);
        if (match) columnName = match[1];
      } else if (statement.toLowerCase().includes('create index')) {
        const match = statement.match(/CREATE INDEX (\w+)/i);
        if (match) columnName = match[1];
      }
      
      try {
        console.log(`[${i+1}/${statements.length}] 正在添加: ${columnName}...`);
        await connection.query(statement);
        successCount++;
        console.log(`  ✅ 成功`);
      } catch (error) {
        // 忽略 "Duplicate column name" 和 "Duplicate key name" 错误
        if (error.code === 'ER_DUP_FIELDNAME' || error.code === 'ER_DUP_KEYNAME') {
          skipCount++;
          console.log(`  ⏭️  已存在，跳过`);
        } else {
          console.log(`  ❌ 失败: ${error.message}`);
          throw error;
        }
      }
    }
    
    console.log('='.repeat(70));
    console.log(`✅ 执行完成: ${successCount} 个新字段/索引, ${skipCount} 个已存在\n`);
    
    // 验证字段是否添加成功
    console.log('🔍 验证新字段...');
    const [columns] = await connection.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = 'railway' 
        AND TABLE_NAME = 'account_usage'
      ORDER BY ORDINAL_POSITION
    `);
    
    console.log('\n📋 account_usage 表当前字段:');
    columns.forEach((col, idx) => {
      console.log(`  ${idx + 1}. ${col.COLUMN_NAME}`);
    });
    
    console.log('\n' + '='.repeat(70));
    console.log('🎉 迁移执行成功！');
    console.log('='.repeat(70));
    console.log('\n✅ 所有订阅信息字段已添加到 account_usage 表');
    console.log('✅ 现在可以正常使用"刷新账号"和"刷新Token"功能了！\n');
    
  } catch (error) {
    console.error('\n❌ 迁移执行失败:');
    console.error(error.message);
    console.error('\n详细错误:');
    console.error(error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('✅ 数据库连接已关闭\n');
    }
  }
}

executeMigration();

