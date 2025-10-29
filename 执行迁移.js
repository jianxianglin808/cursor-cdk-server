const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

(async () => {
  const conn = await mysql.createConnection({
    host: 'localhost',
    user: 'cursor_user',
    password: 'cursor_pass',
    database: 'cursor_infinity',
    multipleStatements: true
  });

  console.log('====== 执行迁移：添加 magic_free_limit_enabled 配置 ======\n');

  // 读取迁移脚本
  const migrationSQL = fs.readFileSync(
    path.join(__dirname, 'database/migrations/002_add_magic_free_limit_config.sql'),
    'utf8'
  );

  // 执行迁移
  try {
    const [results] = await conn.query(migrationSQL);
    console.log('✅ 迁移执行成功！\n');
    
    // 显示最后一个查询结果（验证配置）
    if (Array.isArray(results)) {
      const lastResult = results[results.length - 1];
      if (lastResult && lastResult.length > 0) {
        console.log('配置验证：');
        console.log(lastResult[0]);
      }
    }
  } catch (error) {
    console.error('❌ 迁移执行失败:', error.message);
  }

  // 再次检查配置
  console.log('\n====== 检查配置是否生效 ======\n');
  const [rows] = await conn.execute(
    'SELECT config_key, config_value, config_type FROM system_configs WHERE config_key = ?',
    ['magic_free_limit_enabled']
  );

  if (rows.length > 0) {
    console.log('✅ 配置已存在：');
    console.log('  config_key:', rows[0].config_key);
    console.log('  config_value:', rows[0].config_value);
    console.log('  config_type:', rows[0].config_type);
    console.log('\n当前值:', rows[0].config_value === '0' ? '✅ 0 (不限制 - 正确！)' : '❌ ' + rows[0].config_value);
  } else {
    console.log('❌ 配置仍然不存在！');
  }

  await conn.end();
  
  console.log('\n✅ 完成！请重启服务器。');
})().catch(e => {
  console.error('错误:', e.message);
  process.exit(1);
});

