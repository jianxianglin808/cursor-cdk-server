// Railway 数据库自动初始化脚本
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// 从环境变量读取数据库配置（与服务器相同的逻辑）
const dbConfig = {
  host: process.env.MYSQLHOST || 'localhost',
  port: parseInt(process.env.MYSQLPORT || '3306'),
  user: process.env.MYSQLUSER || 'root',
  password: process.env.MYSQLPASSWORD || '',
  database: process.env.MYSQLDATABASE || 'railway',
  multipleStatements: true  // 允许执行多条SQL语句
};

console.log('\n🚀 Railway 数据库初始化工具\n');
console.log('='.repeat(60));
console.log(`📍 数据库连接信息:`);
console.log(`   Host: ${dbConfig.host}`);
console.log(`   Port: ${dbConfig.port}`);
console.log(`   User: ${dbConfig.user}`);
console.log(`   Database: ${dbConfig.database}`);
console.log('='.repeat(60) + '\n');

async function initDatabase() {
  let connection;
  
  try {
    // 1. 连接数据库
    console.log('📡 正在连接数据库...');
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ 数据库连接成功！\n');
    
    // 2. 读取初始化脚本
    console.log('📄 读取初始化脚本...');
    const sqlFile = path.join(__dirname, 'database', 'init-railway.sql');
    
    if (!fs.existsSync(sqlFile)) {
      throw new Error(`初始化脚本不存在: ${sqlFile}`);
    }
    
    const sqlScript = fs.readFileSync(sqlFile, 'utf8');
    console.log(`✅ 脚本读取成功 (${sqlScript.length} 字符)\n`);
    
    // 3. 执行SQL脚本
    console.log('⚙️  执行数据库初始化...\n');
    
    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;
    
    try {
      // 直接执行整个脚本（支持多语句）
      console.log('   正在执行完整的 SQL 脚本...');
      const [results] = await connection.query(sqlScript);
      console.log('   ✅ SQL 脚本执行成功');
      successCount = 1;
    } catch (err) {
      console.log(`   ❌ 执行失败: ${err.message}`);
      
      // 如果整体执行失败，尝试逐条执行
      console.log('\n   🔄 尝试逐条执行...\n');
      
      const statements = sqlScript
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0 && !s.startsWith('--') && s !== 'USE railway');
      
      for (let i = 0; i < statements.length; i++) {
        const statement = statements[i];
        
        if (!statement || statement.startsWith('--')) {
          continue;
        }
        
        try {
          const preview = statement.substring(0, 60).replace(/\s+/g, ' ');
          process.stdout.write(`   [${i + 1}/${statements.length}] ${preview}...`);
          
          await connection.query(statement);
          console.log(' ✅');
          successCount++;
        } catch (err) {
          if (err.code === 'ER_TABLE_EXISTS_ERROR' || 
              err.code === 'ER_DUP_ENTRY' ||
              err.message.includes('already exists')) {
            console.log(' ⏭️');
            skipCount++;
          } else {
            console.log(` ❌ ${err.message.substring(0, 50)}`);
            errorCount++;
          }
        }
      }
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('📊 执行统计:');
    console.log(`   成功: ${successCount} 条`);
    console.log(`   跳过: ${skipCount} 条`);
    console.log(`   失败: ${errorCount} 条`);
    console.log('='.repeat(60) + '\n');
    
    // 4. 验证表结构
    console.log('🔍 验证表结构...\n');
    const [tables] = await connection.query('SHOW TABLES');
    
    console.log('✅ 数据库表列表:');
    tables.forEach((table, index) => {
      const tableName = Object.values(table)[0];
      console.log(`   ${index + 1}. ${tableName}`);
    });
    
    // 5. 检查关键表
    console.log('\n🔍 检查关键表...\n');
    const requiredTables = [
      'users',
      'generated_cdks',
      'account_pools',
      'account_usage',
      'device_bindings',
      'system_configs'
    ];
    
    const existingTables = tables.map(t => Object.values(t)[0]);
    let allTablesExist = true;
    
    for (const tableName of requiredTables) {
      const exists = existingTables.includes(tableName);
      console.log(`   ${exists ? '✅' : '❌'} ${tableName}`);
      if (!exists) allTablesExist = false;
    }
    
    // 6. 总结
    console.log('\n' + '='.repeat(60));
    if (allTablesExist && errorCount === 0) {
      console.log('🎉 数据库初始化完成！');
      console.log('✅ 所有关键表已创建');
      console.log('✅ 管理后台现在应该可以正常使用');
    } else {
      console.log('⚠️  数据库初始化部分完成');
      console.log(`   缺少的表: ${requiredTables.filter(t => !existingTables.includes(t)).join(', ')}`);
      console.log(`   请检查错误信息并手动修复`);
    }
    console.log('='.repeat(60) + '\n');
    
    console.log('🔗 管理后台地址:');
    console.log('   https://nity-server-production.up.railway.app/admin/\n');
    
  } catch (error) {
    console.error('\n❌ 初始化失败:', error.message);
    console.error('详细错误:', error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('📌 数据库连接已关闭\n');
    }
  }
}

// 执行初始化
initDatabase();

