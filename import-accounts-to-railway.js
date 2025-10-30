// 将本地可用账号导入到 Railway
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

async function importAccounts() {
  let localConn, railwayConn;
  
  try {
    console.log('\n📦 导入可用账号: 本地 → Railway\n');
    
    // 连接两个数据库
    console.log('📡 连接数据库...');
    localConn = await mysql.createConnection(localConfig);
    railwayConn = await mysql.createConnection(railwayConfig);
    console.log('✅ 数据库连接成功\n');
    
    // 获取本地可用账号
    console.log('📋 获取本地可用账号...');
    const [localAccounts] = await localConn.execute(`
      SELECT * FROM account_usage 
      WHERE status = 'available'
      ORDER BY created_at
    `);
    
    console.log(`   找到 ${localAccounts.length} 个可用账号\n`);
    
    if (localAccounts.length === 0) {
      console.log('⚠️  本地没有可用账号，无法导入\n');
      return;
    }
    
    // 显示部分账号信息
    console.log('📝 账号样本:');
    localAccounts.slice(0, 3).forEach((acc, index) => {
      console.log(`   ${index + 1}. ${acc.account_email} - ${acc.status}`);
    });
    console.log();
    
    // 导入到 Railway
    console.log('⏫ 导入到 Railway...');
    let importedCount = 0;
    let skippedCount = 0;
    
    for (const account of localAccounts) {
      try {
        await railwayConn.execute(`
          INSERT INTO account_usage (
            account_email, account_password, access_token, refresh_token, 
            workos_token, machine_id, mac_machine_id, cdk, status,
            allocated_at, discarded_at, created_at, updated_at, uuid
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          account.account_email,
          account.account_password,
          account.access_token,
          account.refresh_token,
          account.workos_token,
          account.machine_id,
          account.mac_machine_id,
          account.cdk,
          account.status,
          account.allocated_at,
          account.discarded_at,
          account.created_at,
          account.updated_at,
          account.uuid
        ]);
        importedCount++;
        process.stdout.write(`\r   已导入: ${importedCount}/${localAccounts.length}`);
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
          skippedCount++;
        } else {
          console.error(`\n   ❌ 导入失败 ${account.account_email}:`, error.message);
        }
      }
    }
    
    console.log('\n');
    console.log('='.repeat(80));
    console.log(`✅ 导入完成！`);
    console.log(`   成功导入: ${importedCount} 个账号`);
    console.log(`   跳过重复: ${skippedCount} 个账号`);
    console.log('='.repeat(80));
    
    // 验证导入结果
    console.log('\n🔍 验证 Railway 账号池状态:');
    const [railwayAccounts] = await railwayConn.execute(`
      SELECT status, COUNT(*) as count 
      FROM account_usage 
      GROUP BY status
    `);
    
    railwayAccounts.forEach(stat => {
      console.log(`   ${stat.status}: ${stat.count} 个账号`);
    });
    
    console.log('\n🎉 账号导入成功！现在可以测试 CDK 激活了。\n');
    
  } catch (error) {
    console.error('\n❌ 导入失败:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    if (localConn) await localConn.end();
    if (railwayConn) await railwayConn.end();
  }
}

importAccounts();

