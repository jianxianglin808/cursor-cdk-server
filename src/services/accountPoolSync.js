// src/services/accountPoolSync.js - 账号池自动同步服务
// 监控 账号池.json 文件变化，自动同步到数据库

const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');

class AccountPoolSyncService {
  constructor(mysqlPool) {
    this.mysqlPool = mysqlPool;
    this.accountPoolFilePath = path.join(__dirname, '../../账号池.json');
    this.isProcessing = false;
    this.lastSyncTime = null;
    this.watcher = null;
    this.tokenConverter = null; // Token转换器
  }

  /**
   * 启动自动同步服务
   */
  async start() {
    console.log('🔄 启动账号池自动同步服务...');
    
    // 1. 首次启动时同步
    await this.syncToDatabase();
    
    // 2. 监控文件变化
    this.startFileWatcher();
    
    console.log('✅ 账号池自动同步服务已启动');
  }

  /**
   * 启动文件监控
   */
  startFileWatcher() {
    this.watcher = chokidar.watch(this.accountPoolFilePath, {
      persistent: true,
      ignoreInitial: true,  // 忽略初始扫描
      awaitWriteFinish: {   // 等待写入完成
        stabilityThreshold: 2000,
        pollInterval: 100
      }
    });

    this.watcher
      .on('change', async (path) => {
        console.log(`\n📝 检测到账号池文件变化: ${path}`);
        await this.syncToDatabase();
      })
      .on('error', (error) => {
        console.error('❌ 文件监控错误:', error);
      });

    console.log(`👁️  正在监控文件: ${this.accountPoolFilePath}`);
  }

  /**
   * 同步到数据库
   */
  async syncToDatabase() {
    // 防止并发同步
    if (this.isProcessing) {
      console.log('⏳ 同步正在进行中，跳过本次同步');
      return;
    }

    this.isProcessing = true;
    const startTime = Date.now();

    try {
      console.log('='.repeat(80));
      console.log('🔄 开始同步账号池到数据库');
      console.log('='.repeat(80));

      // 1. 读取JSON文件
      let accounts = await this.readAccountPoolFile();
      console.log(`📊 读取到 ${accounts.length} 个账号\n`);

      // 2. 刷新失败账号的Token转换
      const refreshResult = await this.refreshFailedAccountTokens(accounts);
      if (refreshResult.converted > 0 || refreshResult.failed > 0) {
        console.log(`🔑 Token转换: 成功 ${refreshResult.converted} 个, 失败 ${refreshResult.failed} 个, 跳过 ${refreshResult.skipped} 个\n`);
        
        // 如果有转换成功的，需要更新accounts数组并保存到文件
        if (refreshResult.converted > 0) {
          accounts = refreshResult.accounts; // 使用更新后的accounts
          // 保存到文件
          fs.writeFileSync(this.accountPoolFilePath, JSON.stringify(accounts, null, 2), 'utf-8');
          console.log(`💾 已保存Token更新到账号池文件\n`);
        }
      }

      // 3. 同步到数据库
      const result = await this.updateAccountUsageTable(accounts);

      // 4. 记录同步时间
      this.lastSyncTime = new Date();

      const elapsed = Date.now() - startTime;
      console.log('\n' + '='.repeat(80));
      console.log('✅ 同步完成');
      console.log('='.repeat(80));
      console.log(`📊 统计信息:`);
      console.log(`   新增: ${result.inserted} 个`);
      console.log(`   更新: ${result.updated} 个`);
      console.log(`   删除: ${result.deleted} 个`);
      console.log(`   跳过: ${result.skipped} 个`);
      if (result.skippedInUse > 0) {
        console.log(`   跳过使用中: ${result.skippedInUse} 个`);
      }
      console.log(`   失败: ${result.failed} 个`);
      if (result.deleteFailed > 0) {
        console.log(`   删除失败: ${result.deleteFailed} 个`);
      }
      console.log(`   耗时: ${elapsed}ms`);
      console.log(`   同步时间: ${this.lastSyncTime.toLocaleString('zh-CN')}`);
      console.log('='.repeat(80));
      console.log();

    } catch (error) {
      console.error('❌ 同步失败:', error.message);
      console.error(error.stack);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * 读取账号池JSON文件
   */
  async readAccountPoolFile() {
    try {
      const content = fs.readFileSync(this.accountPoolFilePath, 'utf-8');
      const accounts = JSON.parse(content);

      if (!Array.isArray(accounts)) {
        throw new Error('账号池文件格式错误：应为数组');
      }

      return accounts;
    } catch (error) {
      throw new Error(`读取账号池文件失败: ${error.message}`);
    }
  }

  /**
   * 更新 account_usage 表
   */
  async updateAccountUsageTable(accounts) {
    const stats = {
      inserted: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
      deleted: 0,
      deleteFailed: 0,
      skippedInUse: 0
    };

    // 第一步：同步JSON中的账号到数据库（新增/更新）
    for (let i = 0; i < accounts.length; i++) {
      const account = accounts[i];
      
      try {
        // 检查账号是否已存在
        const [existing] = await this.mysqlPool.execute(
          'SELECT id, status FROM account_usage WHERE account_email = ?',
          [account.email]
        );

        if (existing.length === 0) {
          // 新增账号
          await this.insertAccount(account);
          stats.inserted++;
          console.log(`✅ [${i + 1}/${accounts.length}] ${account.email} - 新增`);
        } else {
          // 只更新 available 状态的账号（不覆盖正在使用的账号）
          if (existing[0].status === 'available') {
            await this.updateAccount(account);
            stats.updated++;
            console.log(`🔄 [${i + 1}/${accounts.length}] ${account.email} - 更新`);
          } else {
            stats.skipped++;
            console.log(`⏭️  [${i + 1}/${accounts.length}] ${account.email} - 跳过（状态: ${existing[0].status}）`);
          }
        }
      } catch (error) {
        stats.failed++;
        console.error(`❌ [${i + 1}/${accounts.length}] ${account.email} - 失败: ${error.message}`);
      }
    }

    // 第二步：删除数据库中存在但JSON文件中不存在的账号
    try {
      const deleteResult = await this.deleteObsoleteAccounts(accounts);
      stats.deleted = deleteResult.deleted;
      stats.deleteFailed = deleteResult.failed;
      stats.skippedInUse = deleteResult.skippedInUse;
    } catch (error) {
      console.error(`❌ 删除过时账号时出错: ${error.message}`);
    }

    return stats;
  }

  /**
   * 插入新账号
   */
  async insertAccount(account) {
    const query = `
      INSERT INTO account_usage (
        account_email,
        account_password,
        access_token,
        refresh_token,
        workos_token,
        status,
        created_at
      ) VALUES (?, ?, ?, ?, ?, 'available', NOW())
    `;

    await this.mysqlPool.execute(query, [
      account.email,
      account.password || '',
      account.auth_info?.['cursorAuth/accessToken'] || null,
      account.auth_info?.['cursorAuth/refreshToken'] || null,
      account.auth_info?.WorkosCursorSessionToken || null
    ]);
  }

  /**
   * 更新已存在的账号（仅 available 状态）
   */
  async updateAccount(account) {
    const query = `
      UPDATE account_usage 
      SET 
        account_password = ?,
        access_token = ?,
        refresh_token = ?,
        workos_token = ?,
        updated_at = NOW()
      WHERE account_email = ? AND status = 'available'
    `;

    await this.mysqlPool.execute(query, [
      account.password || '',
      account.auth_info?.['cursorAuth/accessToken'] || null,
      account.auth_info?.['cursorAuth/refreshToken'] || null,
      account.auth_info?.WorkosCursorSessionToken || null,
      account.email
    ]);
  }

  /**
   * 删除数据库中存在但JSON文件中不存在的账号
   * @param {Array} jsonAccounts - JSON文件中的账号列表
   * @returns {object} 删除统计信息
   */
  async deleteObsoleteAccounts(jsonAccounts) {
    const stats = {
      deleted: 0,
      failed: 0,
      skippedInUse: 0
    };

    try {
      console.log('\n🔍 开始检测需要删除的过时账号...');
      
      // 1. 获取数据库中所有账号的邮箱
      const [dbAccounts] = await this.mysqlPool.execute(
        'SELECT id, account_email, status FROM account_usage'
      );

      if (dbAccounts.length === 0) {
        console.log('   数据库中没有账号，跳过删除检测');
        return stats;
      }

      // 2. 提取JSON文件中的所有邮箱（构建Set用于快速查找）
      const jsonEmails = new Set(jsonAccounts.map(acc => acc.email));

      // 3. 找出数据库中存在但JSON中不存在的账号
      const accountsToDelete = dbAccounts.filter(
        dbAcc => !jsonEmails.has(dbAcc.account_email)
      );

      if (accountsToDelete.length === 0) {
        console.log('   ✅ 没有需要删除的过时账号');
        return stats;
      }

      console.log(`   📋 发现 ${accountsToDelete.length} 个需要删除的过时账号\n`);

      // 4. 逐个删除账号
      for (let i = 0; i < accountsToDelete.length; i++) {
        const account = accountsToDelete[i];
        
        try {
          // 检查账号状态
          if (account.status === 'in_use') {
            // 正在使用的账号：警告但不删除，或者根据需求删除
            console.log(`   ⚠️  [${i + 1}/${accountsToDelete.length}] ${account.account_email} - 跳过（正在使用中）`);
            stats.skippedInUse++;
            continue;
          }

          // 删除账号
          await this.mysqlPool.execute(
            'DELETE FROM account_usage WHERE id = ?',
            [account.id]
          );

          stats.deleted++;
          console.log(`   🗑️  [${i + 1}/${accountsToDelete.length}] ${account.account_email} - 已删除`);

        } catch (error) {
          stats.failed++;
          console.error(`   ❌ [${i + 1}/${accountsToDelete.length}] ${account.account_email} - 删除失败: ${error.message}`);
        }
      }

      console.log(`\n   📊 删除统计: 成功 ${stats.deleted} 个, 跳过使用中 ${stats.skippedInUse} 个, 失败 ${stats.failed} 个`);

    } catch (error) {
      console.error(`   ❌ 删除过时账号失败: ${error.message}`);
      throw error;
    }

    return stats;
  }

  /**
   * 停止服务
   */
  async stop() {
    if (this.watcher) {
      await this.watcher.close();
      console.log('🛑 账号池自动同步服务已停止');
    }
  }

  /**
   * 获取同步状态
   */
  getStatus() {
    return {
      isRunning: this.watcher !== null,
      isProcessing: this.isProcessing,
      lastSyncTime: this.lastSyncTime,
      watchedFile: this.accountPoolFilePath
    };
  }

  /**
   * 从账号池JSON文件中删除账号
   * @param {string} email - 要删除的账号邮箱
   */
  async removeAccountFromJson(email) {
    try {
      console.log(`🗑️  从账号池文件中删除账号: ${email}`);

      // 读取当前账号池
      const accounts = await this.readAccountPoolFile();
      
      // 过滤掉要删除的账号
      const filteredAccounts = accounts.filter(acc => acc.email !== email);
      
      if (filteredAccounts.length === accounts.length) {
        console.log(`⚠️  账号 ${email} 在文件中不存在，跳过删除`);
        return { success: true, found: false };
      }

      // 写回文件（临时禁用文件监控，避免触发同步）
      if (this.watcher) {
        await this.watcher.unwatch(this.accountPoolFilePath);
      }

      const fs = require('fs');
      fs.writeFileSync(
        this.accountPoolFilePath,
        JSON.stringify(filteredAccounts, null, 2),
        'utf-8'
      );

      console.log(`✅ 已从账号池文件中删除账号: ${email}`);
      console.log(`📊 剩余账号数: ${filteredAccounts.length}`);

      // 重新启动文件监控
      if (this.watcher) {
        await this.watcher.add(this.accountPoolFilePath);
      }

      return { 
        success: true, 
        found: true, 
        remainingAccounts: filteredAccounts.length 
      };

    } catch (error) {
      console.error(`❌ 从账号池文件删除账号失败: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * 手动触发同步
   */
  async triggerSync() {
    console.log('🔄 手动触发同步...');
    await this.syncToDatabase();
  }

  /**
   * 刷新失败账号的Token
   * @param {Array} accounts - 账号列表
   * @returns {object} 转换统计信息
   */
  async refreshFailedAccountTokens(accounts) {
    const stats = {
      converted: 0,
      failed: 0,
      skipped: 0,
      accounts: accounts // 返回更新后的accounts数组
    };

    // 筛选出刷新失败的账号
    const failedAccounts = accounts.filter(acc => acc.refresh_status === 'failed');
    
    if (failedAccounts.length === 0) {
      return stats;
    }

    console.log(`🔑 发现 ${failedAccounts.length} 个刷新失败的账号，开始转换Token...`);

    // 懒加载Token转换器
    if (!this.tokenConverter) {
      const SessionTokenConverter = require('../../scripts/转换token.js');
      this.tokenConverter = new SessionTokenConverter();
    }

    // 逐个转换失败账号的Token
    for (let i = 0; i < failedAccounts.length; i++) {
      const account = failedAccounts[i];
      
      try {
        // 提取WorkosCursorSessionToken
        let sessionToken = null;
        if (account.auth_info) {
          const authInfo = typeof account.auth_info === 'string' 
            ? JSON.parse(account.auth_info) 
            : account.auth_info;
          sessionToken = authInfo['WorkosCursorSessionToken'] 
                      || authInfo.WorkosCursorSessionToken;
        }

        if (!sessionToken) {
          stats.skipped++;
          console.log(`   ⏭️  [${i + 1}/${failedAccounts.length}] ${account.email} - 跳过（缺少WorkosCursorSessionToken）`);
          continue;
        }

        // 调用转换器转换Token
        const result = await this.tokenConverter.convertWorkosToSessionJwt(sessionToken);

        if (result.success && result.accessToken) {
          // 更新账号的Token
          if (typeof account.auth_info === 'string') {
            account.auth_info = JSON.parse(account.auth_info);
          }
          
          account.auth_info['cursorAuth/accessToken'] = result.accessToken;
          account.auth_info['cursorAuth/refreshToken'] = result.refreshToken;
          
          // 更新状态
          account.refresh_status = 'success';
          account.refresh_error = null;
          account.last_refreshed = new Date().toISOString();
          
          stats.converted++;
          console.log(`   ✅ [${i + 1}/${failedAccounts.length}] ${account.email} - Token转换成功`);
        } else {
          stats.failed++;
          console.log(`   ❌ [${i + 1}/${failedAccounts.length}] ${account.email} - Token转换失败${result.statusCode ? `(状态码: ${result.statusCode})` : ''}`);
        }

        // 每个账号之间延迟1秒，避免请求过快
        if (i < failedAccounts.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }

      } catch (error) {
        stats.failed++;
        console.error(`   ❌ [${i + 1}/${failedAccounts.length}] ${account.email} - Token转换异常: ${error.message}`);
      }
    }

    return stats;
  }
}

module.exports = AccountPoolSyncService;

