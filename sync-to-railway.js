// 同步本地数据库结构到 Railway 云端
// 使用方法: node sync-to-railway.js

// 加载 Railway 数据库配置
require('./railway-db-config');

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

const railwayConfig = {
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  multipleStatements: true
};

console.log('\n🔄 同步数据库结构到 Railway 云端\n');
console.log('='.repeat(80));
console.log('⚠️  警告: 这将会修改 Railway 云端数据库的表结构');
console.log('='.repeat(80) + '\n');

async function syncToRailway() {
  let connection;
  
  try {
    // 连接到 Railway
    console.log('📡 正在连接到 Railway 数据库...');
    console.log(`   主机: ${railwayConfig.host}`);
    console.log(`   端口: ${railwayConfig.port}`);
    console.log(`   数据库: ${railwayConfig.database}\n`);
    
    connection = await mysql.createConnection(railwayConfig);
    console.log('✅ Railway 数据库连接成功！\n');
    
    // 读取本地 init.sql
    console.log('📄 读取本地数据库结构文件...');
    const sqlFile = path.join(__dirname, 'database', 'init.sql');
    
    if (!fs.existsSync(sqlFile)) {
      throw new Error(`找不到文件: ${sqlFile}`);
    }
    
    let sqlScript = fs.readFileSync(sqlFile, 'utf8');
    console.log(`✅ 读取成功 (${sqlScript.length} 字符)\n`);
    
    // 移除 CREATE DATABASE 和 USE 语句
    sqlScript = sqlScript.replace(/CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS\s+\w+;/gi, '');
    sqlScript = sqlScript.replace(/USE\s+\w+;/gi, '');
    
    // 执行 SQL 语句
    console.log('⚙️  开始同步表结构...\n');
    
    const statements = sqlScript
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;
    let errors = [];
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      
      if (!statement) continue;
      
      try {
        const preview = statement.substring(0, 60).replace(/\s+/g, ' ');
        process.stdout.write(`   [${i + 1}/${statements.length}] ${preview}...`);
        
        await connection.query(statement);
        console.log(' ✅');
        successCount++;
        
      } catch (err) {
        if (err.code === 'ER_TABLE_EXISTS_ERROR') {
          console.log(' ⏭️  (表已存在)');
          skipCount++;
        } else if (err.code === 'ER_DUP_FIELDNAME') {
          console.log(' ⏭️  (字段已存在)');
          skipCount++;
        } else if (err.message.includes('already exists')) {
          console.log(' ⏭️  (已存在)');
          skipCount++;
        } else {
          console.log(` ❌ ${err.message.substring(0, 50)}`);
          errorCount++;
          errors.push({ statement: preview, error: err.message });
        }
      }
    }
    
    console.log('\n' + '='.repeat(80));
    console.log('📊 同步统计:');
    console.log(`   成功: ${successCount} 条`);
    console.log(`   跳过: ${skipCount} 条`);
    console.log(`   失败: ${errorCount} 条`);
    console.log('='.repeat(80) + '\n');
    
    if (errors.length > 0) {
      console.log('❌ 失败的语句:\n');
      errors.forEach((err, index) => {
        console.log(`   ${index + 1}. ${err.statement}`);
        console.log(`      错误: ${err.error}\n`);
      });
    }
    
    // 执行迁移脚本
    console.log('🔄 执行数据库迁移脚本...\n');
    const migrationsDir = path.join(__dirname, 'database', 'migrations');
    
    if (fs.existsSync(migrationsDir)) {
      const migrationFiles = fs.readdirSync(migrationsDir)
        .filter(f => f.endsWith('.sql'))
        .sort();
      
      for (const file of migrationFiles) {
        try {
          console.log(`   📄 ${file}...`);
          const migrationSql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
          await connection.query(migrationSql);
          console.log(`   ✅ ${file} 执行成功`);
        } catch (err) {
          if (err.code === 'ER_DUP_FIELDNAME' || 
              err.message.includes('already exists') ||
              err.message.includes('Duplicate column')) {
            console.log(`   ⏭️  ${file} (已应用)`);
          } else {
            console.log(`   ❌ ${file} 失败: ${err.message}`);
          }
        }
      }
    }
    
    // 验证表结构
    console.log('\n🔍 验证 Railway 数据库表...\n');
    const [tables] = await connection.query('SHOW TABLES');
    const tableNames = tables.map(t => Object.values(t)[0]).sort();
    
    console.log('✅ Railway 数据库现有表:');
    tableNames.forEach((table, index) => {
      console.log(`   ${index + 1}. ${table}`);
    });
    
    // 检查关键表
    console.log('\n🔍 检查关键表结构...\n');
    const requiredTables = [
      'users',
      'generated_cdks',
      'account_pools',
      'account_usage',
      'device_bindings',
      'system_configs',
      'code_retrievals',
      'restore_code_retrievals',
      'restore_file_verifications'
    ];
    
    let allTablesExist = true;
    for (const tableName of requiredTables) {
      const exists = tableNames.includes(tableName);
      console.log(`   ${exists ? '✅' : '❌'} ${tableName}`);
      if (!exists) allTablesExist = false;
    }
    
    // 总结
    console.log('\n' + '='.repeat(80));
    if (allTablesExist && errorCount === 0) {
      console.log('🎉 同步完成！Railway 数据库结构已更新');
      console.log('✅ 所有关键表都已创建');
      console.log('✅ 现在可以测试云端服务器了');
    } else {
      console.log('⚠️  同步部分完成');
      if (!allTablesExist) {
        const missing = requiredTables.filter(t => !tableNames.includes(t));
        console.log(`   缺少的表: ${missing.join(', ')}`);
      }
      if (errorCount > 0) {
        console.log(`   有 ${errorCount} 个错误需要手动修复`);
      }
    }
    console.log('='.repeat(80) + '\n');
    
    console.log('💡 下一步:');
    console.log('   1. 运行: node test-railway-server.js (测试云端服务器)');
    console.log('   2. 运行: node compare-databases.js (再次对比确认)\n');
    
  } catch (error) {
    console.error('\n❌ 同步失败:', error.message);
    console.error('详细错误:', error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('📌 数据库连接已关闭\n');
    }
  }
}

// 执行同步
syncToRailway();

