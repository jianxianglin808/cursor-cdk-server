// 重置数据库到初始状态
// 1. 所有 CDK 恢复为未激活状态
// 2. 所有账号恢复为可用状态

const mysql = require('mysql2/promise');
const config = require('../src/config');

async function resetDatabase() {
  console.log('='.repeat(80));
  console.log('🔄 重置数据库到初始状态');
  console.log('='.repeat(80));
  console.log();
  
  console.log('⚠️  警告：此操作将：');
  console.log('   1. 清空所有 CDK 的账号池记录');
  console.log('   2. 将所有账号重置为可用状态');
  console.log('   3. 清除所有账号的分配信息和机器码');
  console.log('   4. 删除所有用户激活记录');
  console.log('   5. 重置所有生成的 CDK 为未使用状态');
  console.log();
  
  // 等待5秒，给用户时间取消
  console.log('⏳ 5秒后开始执行，按 Ctrl+C 取消...');
  await new Promise(resolve => setTimeout(resolve, 5000));
  console.log();

  let connection;
  
  try {
    // 连接数据库
    connection = await mysql.createConnection({
      host: config.database.host,
      port: config.database.port,
      user: config.database.user,
      password: config.database.password,
      database: config.database.database
    });
    
    console.log('✅ 数据库连接成功\n');

    // 开始事务
    await connection.query('START TRANSACTION');
    
    try {
      // ========== 步骤1: 查看当前状态 ==========
      console.log('📊 当前数据库状态:');
      console.log('-'.repeat(80));
      
      // CDK数量
      const [cdkCount] = await connection.execute('SELECT COUNT(*) as count FROM account_pools');
      console.log(`   CDK账号池记录: ${cdkCount[0].count} 个`);
      
      // 账号状态统计
      const [accountStats] = await connection.execute(`
        SELECT status, COUNT(*) as count 
        FROM account_usage 
        GROUP BY status
      `);
      
      console.log('   账号状态统计:');
      if (accountStats.length === 0) {
        console.log('      (无数据)');
      } else {
        for (const stat of accountStats) {
          const statusName = {
            'available': '✅ 可用',
            'in_use': '🔵 使用中',
            'discarded': '❌ 已废弃'
          }[stat.status] || stat.status;
          console.log(`      ${statusName}: ${stat.count} 个`);
        }
      }
      
      // 用户激活数量
      const [userCount] = await connection.execute('SELECT COUNT(*) as count FROM users');
      console.log(`   已激活用户: ${userCount[0].count} 个`);
      console.log();

      // ========== 步骤2: 清空 account_pools 表 ==========
      console.log('🗑️  清空 CDK 账号池...');
      const [deleteResult] = await connection.execute('DELETE FROM account_pools');
      console.log(`   ✅ 已删除 ${deleteResult.affectedRows} 条 CDK 账号池记录\n`);

      // ========== 步骤3: 重置 account_usage 表 ==========
      console.log('🔄 重置所有账号为可用状态...');
      const [updateResult] = await connection.execute(`
        UPDATE account_usage 
        SET 
          status = 'available',
          cdk = NULL,
          machine_id = NULL,
          mac_machine_id = NULL,
          allocated_at = NULL,
          discarded_at = NULL
      `);
      console.log(`   ✅ 已重置 ${updateResult.affectedRows} 个账号\n`);

      // ========== 步骤4: 删除所有用户激活记录 ==========
      console.log('🗑️  删除所有用户激活记录...');
      const [deleteUserResult] = await connection.execute('DELETE FROM users');
      console.log(`   ✅ 已删除 ${deleteUserResult.affectedRows} 个用户记录\n`);

      // ========== 步骤5: 清空访问日志（可选） ==========
      console.log('🗑️  清空访问日志（可选）...');
      try {
        const [deleteLogResult] = await connection.execute('DELETE FROM access_logs');
        console.log(`   ✅ 已删除 ${deleteLogResult.affectedRows} 条访问日志\n`);
      } catch (error) {
        console.log(`   ⏭️  跳过访问日志清理: ${error.message}\n`);
      }

      // ========== 步骤6: 重置 generated_cdks 表的使用状态 ==========
      console.log('🔄 重置生成的 CDK 为未使用状态...');
      try {
        // 先查询当前状态
        const [cdkStats] = await connection.execute(`
          SELECT 
            COUNT(*) as total,
            SUM(CASE WHEN is_used = TRUE THEN 1 ELSE 0 END) as used
          FROM generated_cdks
        `);
        
        if (cdkStats[0].total > 0) {
          console.log(`   当前生成的 CDK: ${cdkStats[0].total} 个 (已使用: ${cdkStats[0].used})`);
          
          // 重置所有 CDK 为未使用状态
          const [resetCdkResult] = await connection.execute(`
            UPDATE generated_cdks 
            SET is_used = FALSE
            WHERE is_used = TRUE
          `);
          
          console.log(`   ✅ 已重置 ${resetCdkResult.affectedRows} 个 CDK 为未使用状态\n`);
        } else {
          console.log('   ℹ️  没有生成的 CDK 需要重置\n');
        }
      } catch (error) {
        console.log(`   ⏭️  跳过 CDK 状态重置: ${error.message}\n`);
      }

      // 提交事务
      await connection.query('COMMIT');
      
      // ========== 步骤7: 查看重置后状态 ==========
      console.log('='.repeat(80));
      console.log('📊 重置后数据库状态:');
      console.log('-'.repeat(80));
      
      // CDK数量
      const [cdkCountAfter] = await connection.execute('SELECT COUNT(*) as count FROM account_pools');
      console.log(`   CDK账号池记录: ${cdkCountAfter[0].count} 个`);
      
      // 账号状态统计
      const [accountStatsAfter] = await connection.execute(`
        SELECT status, COUNT(*) as count 
        FROM account_usage 
        GROUP BY status
      `);
      
      console.log('   账号状态统计:');
      for (const stat of accountStatsAfter) {
        const statusName = {
          'available': '✅ 可用',
          'in_use': '🔵 使用中',
          'discarded': '❌ 已废弃'
        }[stat.status] || stat.status;
        console.log(`      ${statusName}: ${stat.count} 个`);
      }
      
      // 用户激活数量
      const [userCountAfter] = await connection.execute('SELECT COUNT(*) as count FROM users');
      console.log(`   已激活用户: ${userCountAfter[0].count} 个`);
      
      // generated_cdks 状态
      try {
        const [generatedCdkStats] = await connection.execute(`
          SELECT 
            COUNT(*) as total,
            SUM(CASE WHEN is_used = FALSE THEN 1 ELSE 0 END) as unused
          FROM generated_cdks
        `);
        console.log(`   生成的 CDK: ${generatedCdkStats[0].total} 个 (未使用: ${generatedCdkStats[0].unused})`);
      } catch (error) {
        console.log('   生成的 CDK: (表不存在或查询失败)');
      }
      
      console.log();
      
      // ========== 完成 ==========
      console.log('='.repeat(80));
      console.log('🎉 数据库重置完成！');
      console.log('='.repeat(80));
      console.log();
      console.log('✅ 所有 CDK 账号池记录已清空');
      console.log('✅ 所有账号现在都是可用状态');
      console.log('✅ 所有机器码已清除');
      console.log('✅ 所有生成的 CDK 已重置为未使用状态');
      console.log();
      console.log('📝 下一步操作:');
      console.log('   1. 刷新管理后台页面 (http://localhost:9000/admin/)');
      console.log('   2. 重启服务器（如果正在运行）');
      console.log('   3. 可以重新激活 CDK');
      console.log('   4. 系统将重新分配账号和生成机器码');
      console.log();
      console.log('💡 提示:');
      console.log('   - 管理后台现在会显示所有 CDK 为"未使用"状态');
      console.log('   - CDK 记录已保留，可以继续使用');
      console.log('   - 账号池已恢复，可以重新分配');
      console.log('='.repeat(80));
      
    } catch (error) {
      // 回滚事务
      await connection.query('ROLLBACK');
      throw error;
    }

  } catch (error) {
    console.error('\n❌ 重置失败:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// 运行重置
resetDatabase().catch(error => {
  console.error('❌ 脚本执行失败:', error);
  process.exit(1);
});

