// 初始化账号使用追踪表
// 从 账号池.json 导入所有账号到数据库（不生成machineId，运行时动态生成）

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const SessionTokenConverter = require('./转换token.js');

/**
 * 检查 accessToken 的类型
 * @param {string} accessToken - JWT token
 * @returns {{isSession: boolean, type: string|null}} 类型信息
 */
function checkTokenType(accessToken) {
  try {
    if (!accessToken || accessToken.length < 10) {
      return { isSession: false, type: null };
    }

    const parts = accessToken.split('.');
    if (parts.length !== 3) {
      return { isSession: false, type: null };
    }

    // 解码 JWT payload
    const payload = Buffer.from(parts[1], 'base64url').toString('utf-8');
    const payloadJson = JSON.parse(payload);

    return {
      isSession: payloadJson.type === 'session',
      type: payloadJson.type || null
    };
  } catch (e) {
    return { isSession: false, type: null };
  }
}

/**
 * 处理失效账号（从账号池移除，添加到失效列表）
 * @param {Object} account - 失效的账号对象
 * @param {string} reason - 失效原因
 */
function moveToInvalidAccounts(account, reason) {
  const accountPoolPath = path.join(__dirname, '../账号池.json');
  const invalidAccountsPath = path.join(__dirname, '../失效账号.json');

  try {
    // 读取账号池
    const accountsContent = fs.readFileSync(accountPoolPath, 'utf-8');
    let accounts = JSON.parse(accountsContent);

    // 从账号池中移除
    accounts = accounts.filter(acc => acc.email !== account.email);

    // 读取失效账号列表
    let invalidAccounts = [];
    if (fs.existsSync(invalidAccountsPath)) {
      try {
        const invalidContent = fs.readFileSync(invalidAccountsPath, 'utf-8');
        if (invalidContent.trim()) {
          invalidAccounts = JSON.parse(invalidContent);
        }
      } catch (e) {
        invalidAccounts = [];
      }
    }

    // 添加失效原因和时间
    const invalidAccount = {
      ...account,
      invalid_reason: reason,
      invalid_time: new Date().toISOString()
    };

    // 检查是否已存在
    if (!invalidAccounts.find(acc => acc.email === invalidAccount.email)) {
      invalidAccounts.push(invalidAccount);
    }

    // 保存更新后的文件
    fs.writeFileSync(accountPoolPath, JSON.stringify(accounts, null, 2), 'utf-8');
    fs.writeFileSync(invalidAccountsPath, JSON.stringify(invalidAccounts, null, 2), 'utf-8');

    return true;
  } catch (error) {
    console.error(`❌ 处理失效账号时出错: ${error.message}`);
    return false;
  }
}

/**
 * 从失效列表中移除账号（账号已恢复）
 * @param {string} email - 账号邮箱
 */
function removeFromInvalidAccounts(email) {
  const invalidAccountsPath = path.join(__dirname, '../失效账号.json');

  try {
    if (!fs.existsSync(invalidAccountsPath)) {
      return true;
    }

    const invalidContent = fs.readFileSync(invalidAccountsPath, 'utf-8');
    if (!invalidContent.trim()) {
      return true;
    }

    let invalidAccounts = JSON.parse(invalidContent);
    invalidAccounts = invalidAccounts.filter(acc => acc.email !== email);

    fs.writeFileSync(invalidAccountsPath, JSON.stringify(invalidAccounts, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error(`❌ 从失效列表移除账号时出错: ${error.message}`);
    return false;
  }
}

async function initAccountUsageTable() {
  console.log('═'.repeat(80));
  console.log('🚀 初始化账号使用追踪表（按需分配模式）');
  console.log('═'.repeat(80));

  // 1. 读取账号池
  const accountPoolPath = path.join(__dirname, '../账号池.json');
  
  if (!fs.existsSync(accountPoolPath)) {
    console.error('❌ 账号池文件不存在:', accountPoolPath);
    return;
  }

  let accounts;
  try {
    const content = fs.readFileSync(accountPoolPath, 'utf-8');
    accounts = JSON.parse(content);
  } catch (error) {
    console.error('❌ 读取账号池失败:', error.message);
    return;
  }

  console.log(`\n📊 账号池: ${accounts.length} 个账号\n`);

  // 2. 读取失效账号列表（用于过滤）
  const invalidAccountsPath = path.join(__dirname, '../失效账号.json');
  let invalidEmails = new Set();
  
  if (fs.existsSync(invalidAccountsPath)) {
    try {
      const invalidContent = fs.readFileSync(invalidAccountsPath, 'utf-8');
      if (invalidContent.trim()) {
        const invalidAccounts = JSON.parse(invalidContent);
        invalidEmails = new Set(invalidAccounts.map(acc => acc.email));
        console.log(`⚠️  失效账号列表: ${invalidEmails.size} 个账号将被跳过\n`);
      }
    } catch (e) {
      console.warn('⚠️  读取失效账号列表失败:', e.message);
    }
  }

  // 3. 连接数据库（使用配置文件中的设置）
  const config = require('../src/config');
  let connection;
  
  try {
    connection = await mysql.createConnection({
      host: config.database.host || 'localhost',
      port: config.database.port || 3306,
      user: config.database.user || 'cursor_user',
      password: config.database.password || 'cursor_pass',
      database: config.database.database || 'cursor_infinity'
    });
    
    console.log('✅ 数据库连接成功\n');
  } catch (error) {
    console.error('❌ 数据库连接失败:', error.message);
    console.log('\n提示：请确保数据库配置正确');
    console.log('可以修改环境变量：');
    console.log('  MYSQL_HOST=localhost');
    console.log('  MYSQL_PORT=3306');
    console.log('  MYSQL_USER=root');
    console.log('  MYSQL_PASSWORD=your_password');
    console.log('  MYSQL_DATABASE=cursor_infinity\n');
    return;
  }

  // 3. 创建 account_usage 表
  try {
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS account_usage (
        id INT AUTO_INCREMENT PRIMARY KEY,
        account_email VARCHAR(255) NOT NULL UNIQUE COMMENT '账号邮箱（唯一索引）',
        account_password VARCHAR(255) DEFAULT NULL COMMENT '账号密码',
        access_token TEXT COMMENT 'accessToken',
        refresh_token TEXT COMMENT 'refreshToken',
        workos_token TEXT COMMENT 'WorkosCursorSessionToken',
        machine_id VARCHAR(64) DEFAULT NULL COMMENT '机器码ID（64字符十六进制）',
        mac_machine_id VARCHAR(64) DEFAULT NULL COMMENT 'Mac机器码ID（64字符十六进制）',
        cdk VARCHAR(50) DEFAULT NULL COMMENT '当前使用该账号的CDK（NULL表示未分配）',
        status ENUM('available', 'in_use', 'discarded') DEFAULT 'available' COMMENT '账号状态',
        allocated_at DATETIME DEFAULT NULL COMMENT '分配时间',
        discarded_at DATETIME DEFAULT NULL COMMENT '废弃时间',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
        INDEX idx_cdk (cdk),
        INDEX idx_status (status),
        INDEX idx_email (account_email)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='账号使用情况追踪表（按需分配）'
    `);
    
    console.log('✅ account_usage 表创建成功\n');
  } catch (error) {
    console.error('❌ 创建表失败:', error.message);
    await connection.end();
    return;
  }

  // 4. 添加 account_pools 表的新字段（逐个添加，忽略已存在的列）
  console.log('🔧 检查并添加 account_pools 表的新字段...\n');
  
  const newColumns = [
    { name: 'cdk_type', sql: 'ADD COLUMN cdk_type VARCHAR(20) COMMENT "CDK类型（DAYPRO, WEEKPRO等）"' },
    { name: 'max_accounts', sql: 'ADD COLUMN max_accounts INT COMMENT "该CDK最多可用账号数（5/35/150/450）"' },
    { name: 'current_account_id', sql: 'ADD COLUMN current_account_id INT COMMENT "当前使用的账号ID（指向account_usage表）"' },
    { name: 'used_accounts_json', sql: 'ADD COLUMN used_accounts_json TEXT COMMENT "已使用过的账号列表（JSON数组）"' },
    { name: 'total_used_accounts', sql: 'ADD COLUMN total_used_accounts INT DEFAULT 1 COMMENT "总共使用过的账号数"' }
  ];
  
  for (const col of newColumns) {
    try {
      // 检查列是否存在
      const [columns] = await connection.execute(`
        SELECT COLUMN_NAME 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = DATABASE() 
          AND TABLE_NAME = 'account_pools' 
          AND COLUMN_NAME = ?
      `, [col.name]);
      
      if (columns.length === 0) {
        // 列不存在，添加它
        await connection.execute(`ALTER TABLE account_pools ${col.sql}`);
        console.log(`✅ 添加列: ${col.name}`);
      } else {
        console.log(`⏭️  列已存在: ${col.name}`);
      }
    } catch (error) {
      console.warn(`⚠️  处理列 ${col.name} 时出错: ${error.message}`);
    }
  }
  
  // 5. 添加索引（如果不存在）
  try {
    const [indexes] = await connection.execute(`
      SELECT INDEX_NAME 
      FROM INFORMATION_SCHEMA.STATISTICS 
      WHERE TABLE_SCHEMA = DATABASE() 
        AND TABLE_NAME = 'account_pools' 
        AND INDEX_NAME = 'idx_current_account'
    `);
    
    if (indexes.length === 0) {
      await connection.execute(`
        ALTER TABLE account_pools 
        ADD INDEX idx_current_account (current_account_id)
      `);
      console.log('✅ 添加索引: idx_current_account');
    } else {
      console.log('⏭️  索引已存在: idx_current_account');
    }
  } catch (error) {
    console.warn(`⚠️  添加索引时出错: ${error.message}`);
  }
  
  console.log('\n✅ 数据表更新完成\n');

  console.log('═'.repeat(80));
  console.log('📥 开始导入账号到数据库');
  console.log('═'.repeat(80));
  console.log('\n⚠️  注意：machineId 和 macMachineId 将在激活/换号时动态生成');
  console.log('🔍 自动检测并转换非 session 类型的 token\n');

  // 4. 创建 token 转换器
  const converter = new SessionTokenConverter();

  // 5. 批量插入账号（不生成machineId，但检查并转换token）
  let insertedCount = 0;
  let updatedCount = 0;
  let errorCount = 0;
  let convertedCount = 0;
  let skippedConvertCount = 0;
  let invalidCount = 0;
  let recoveredCount = 0;
  let stillInvalidCount = 0;

  for (let i = 0; i < accounts.length; i++) {
    const account = accounts[i];
    let shouldSkipInsert = false; // 标记是否跳过数据库插入
    const wasInvalid = invalidEmails.has(account.email); // 记录账号是否曾在失效列表中
    
    try {
      // 提取auth_info
      const authInfo = account.auth_info || {};
      let accessToken = authInfo['cursorAuth/accessToken'] || '';
      let refreshToken = authInfo['cursorAuth/refreshToken'] || '';
      const workosToken = authInfo['WorkosCursorSessionToken'] || '';
      
      // 如果账号曾在失效列表中，显示重新验证提示
      if (wasInvalid) {
        console.log(`\n🔄 [${i + 1}/${accounts.length}] ${account.email} - 曾失效，重新验证...`);
      }

      // 检查 accessToken 类型
      const tokenInfo = checkTokenType(accessToken);
      
      if (!tokenInfo.isSession && workosToken) {
        // 非 session 类型，需要转换
        console.log(`\n🔄 [${i + 1}/${accounts.length}] ${account.email} - Token类型: ${tokenInfo.type || '未知'}，需要转换...`);
        
        try {
          const convertResult = await converter.convertWorkosToSessionJwt(workosToken);
          
          if (convertResult.success && convertResult.accessToken) {
            accessToken = convertResult.accessToken;
            refreshToken = convertResult.refreshToken;
            convertedCount++;
            console.log(`✅ [${i + 1}/${accounts.length}] ${account.email} - Token转换成功`);
            
            // 如果账号曾在失效列表中，现在转换成功了，从失效列表移除
            if (wasInvalid) {
              const removed = removeFromInvalidAccounts(account.email);
              if (removed) {
                console.log(`🎉 [${i + 1}/${accounts.length}] ${account.email} - 账号已恢复，从失效列表移除`);
                recoveredCount++;
              }
            }
            
            // 延迟1秒，避免API请求过快
            await new Promise(resolve => setTimeout(resolve, 1000));
          } else if (convertResult.statusCode === 307) {
            // API 返回 307，账号失效
            console.error(`❌ [${i + 1}/${accounts.length}] ${account.email} - API返回307，账号失效`);
            
            if (wasInvalid) {
              // 之前就失效，现在仍然失效
              console.log(`⏭️  [${i + 1}/${accounts.length}] ${account.email} - 仍然失效，跳过导入`);
              stillInvalidCount++;
            } else {
              // 新发现的失效账号，移动到失效账号列表
              const moved = moveToInvalidAccounts(account, 'Token转换失败 - API返回307重定向');
              if (moved) {
                console.log(`📝 [${i + 1}/${accounts.length}] ${account.email} - 已移至失效账号列表`);
                invalidCount++;
              }
            }
            shouldSkipInsert = true; // 跳过数据库插入
          } else {
            console.warn(`⚠️  [${i + 1}/${accounts.length}] ${account.email} - Token转换失败，使用原Token`);
            skippedConvertCount++;
          }
        } catch (convertError) {
          console.warn(`⚠️  [${i + 1}/${accounts.length}] ${account.email} - 转换异常: ${convertError.message}，使用原Token`);
          skippedConvertCount++;
        }
      } else if (tokenInfo.isSession) {
        console.log(`✅ [${i + 1}/${accounts.length}] ${account.email} - Token已是session类型，跳过转换`);
        
        // 如果账号曾在失效列表中，但现在token已经是session类型，说明已恢复
        if (wasInvalid) {
          const removed = removeFromInvalidAccounts(account.email);
          if (removed) {
            console.log(`🎉 [${i + 1}/${accounts.length}] ${account.email} - Token已恢复为session类型，从失效列表移除`);
            recoveredCount++;
          }
        }
      } else {
        console.log(`⚠️  [${i + 1}/${accounts.length}] ${account.email} - 缺少WorkosToken，无法转换`);
        skippedConvertCount++;
      }
      
      // 如果标记为跳过，则不插入数据库
      if (shouldSkipInsert) {
        continue;
      }
      
      // 使用 INSERT ... ON DUPLICATE KEY UPDATE 避免重复
      const insertSQL = `
        INSERT INTO account_usage 
        (account_email, account_password, access_token, refresh_token, workos_token, status)
        VALUES (?, ?, ?, ?, ?, 'available')
        ON DUPLICATE KEY UPDATE
          account_password = VALUES(account_password),
          access_token = VALUES(access_token),
          refresh_token = VALUES(refresh_token),
          workos_token = VALUES(workos_token)
      `;
      
      const [result] = await connection.execute(insertSQL, [
        account.email,
        account.password || '',
        accessToken,
        refreshToken,
        workosToken
      ]);
      
      if (result.affectedRows === 1) {
        console.log(`✅ [${i + 1}/${accounts.length}] ${account.email} - 新增`);
        insertedCount++;
      } else if (result.affectedRows === 2) {
        console.log(`🔄 [${i + 1}/${accounts.length}] ${account.email} - 更新`);
        updatedCount++;
      }
      
    } catch (error) {
      console.error(`❌ [${i + 1}/${accounts.length}] ${account.email} - 失败: ${error.message}`);
      errorCount++;
    }
  }

  // 6. 统计结果
  console.log('\n' + '═'.repeat(80));
  console.log('📊 导入结果统计');
  console.log('═'.repeat(80));
  console.log(`\n总账号数: ${accounts.length}`);
  console.log(`新增: ${insertedCount} 个`);
  console.log(`更新: ${updatedCount} 个`);
  console.log(`失败: ${errorCount} 个`);
  console.log(`\n失效账号统计:`);
  console.log(`  新失效(307): ${invalidCount} 个`);
  console.log(`  仍失效(跳过): ${stillInvalidCount} 个`);
  console.log(`  已恢复(重新可用): ${recoveredCount} 个`);
  console.log(`\nToken转换统计:`);
  console.log(`  转换成功: ${convertedCount} 个`);
  console.log(`  转换失败/跳过: ${skippedConvertCount} 个`);

  // 7. 查询当前状态
  const [statusRows] = await connection.execute(`
    SELECT status, COUNT(*) as count 
    FROM account_usage 
    GROUP BY status
  `);

  console.log('\n当前账号池状态:');
  if (statusRows.length === 0) {
    console.log('  （暂无数据）');
  } else {
    statusRows.forEach(row => {
      const statusName = {
        'available': '✅ 可用',
        'in_use': '🔵 使用中',
        'discarded': '❌ 已废弃'
      }[row.status] || row.status;
      
      console.log(`  ${statusName}: ${row.count} 个`);
    });
  }

  // 8. 查询机器码生成情况
  const [machineIdStats] = await connection.execute(`
    SELECT 
      COUNT(*) as total,
      COUNT(machine_id) as with_machine_id
    FROM account_usage
  `);
  
  if (machineIdStats.length > 0) {
    const stat = machineIdStats[0];
    console.log(`\n机器码生成情况:`);
    console.log(`  总账号数: ${stat.total}`);
    console.log(`  已生成机器码: ${stat.with_machine_id}`);
    console.log(`  未生成机器码: ${stat.total - stat.with_machine_id} (将在激活/换号时动态生成)`);
  }

  console.log('\n✅ 初始化完成！\n');
  console.log('═'.repeat(80));
  console.log('📝 说明:');
  console.log('  1. 账号已导入数据库，状态为 "available"');
  console.log('  2. 非 session 类型的 token 已自动转换为 session 类型');
  console.log('  3. API返回307的失效账号已从账号池移除，移至失效账号.json');
  console.log('  4. 失效列表中的账号会自动重新验证，恢复的会移出失效列表');
  console.log('  5. machineId 和 macMachineId 为空，将在激活/换号时动态生成');
  console.log('  6. 这样可以确保每次使用的机器码都是唯一的');
  console.log('═'.repeat(80));
  
  if (invalidCount > 0 || stillInvalidCount > 0 || recoveredCount > 0) {
    console.log('');
    if (invalidCount > 0) {
      console.log(`⚠️  新增失效: ${invalidCount} 个账号已移至失效账号.json`);
    }
    if (stillInvalidCount > 0) {
      console.log(`⚠️  仍然失效: ${stillInvalidCount} 个账号验证后仍失效，已跳过`);
    }
    if (recoveredCount > 0) {
      console.log(`🎉 账号恢复: ${recoveredCount} 个账号已从失效列表恢复`);
    }
  }
  console.log();

  // 关闭连接
  await connection.end();
}

// 运行初始化
initAccountUsageTable().catch(error => {
  console.error('❌ 初始化失败:', error);
  process.exit(1);
});

