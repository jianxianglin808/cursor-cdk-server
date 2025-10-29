// src/engines/accountPoolEngine.js - 账号池引擎实现
// 严格按照架构文件.md和各个端点拦截数据标准实现

const crypto = require('crypto');

class AccountPoolEngine {
  constructor(mysql, redis) {
    this.mysql = mysql;
    this.redis = redis;
    
    // 邮箱域名池（严格匹配架构文件.md）
    this.domains = ['@augmenml.icu', '@2925.com', '@gmail.com', '@outlook.com', '@yahoo.com'];
    
    // 无感换号积分消耗（固定100积分）
    this.switchCost = 100;
    
    // 随机字符集（用于邮箱前缀生成）
    this.charset = 'abcdefghijklmnopqrstuvwxyz0123456789';
  }

  /**
   * 生成随机字符串
   * @param {number} length - 字符串长度
   * @returns {string} 随机字符串
   */
  generateRandomString(length) {
    let result = '';
    for (let i = 0; i < length; i++) {
      result += this.charset[Math.floor(Math.random() * this.charset.length)];
    }
    return result;
  }

  /**
   * 生成随机 machineId（64字符十六进制）
   * @returns {string} 64字符机器ID
   */
  generateMachineId() {
    return crypto.createHash('sha256')
                 .update(crypto.randomBytes(32))
                 .digest('hex');
  }

  /**
   * 生成随机 macMachineId（64字符十六进制）
   * @returns {string} 64字符Mac机器ID
   */
  generateMacMachineId() {
    return crypto.createHash('sha256')
                 .update(crypto.randomBytes(64))
                 .digest('hex');
  }

  /**
   * 生成标准 UUID v4（36字符，带连字符）
   * 格式: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   * @returns {string} 标准UUID
   */
  generateUUID() {
    return crypto.randomUUID();
  }

  /**
   * 从数据库分配一个可用账号，并动态生成机器码和UUID
   * ⚠️ 并发安全：使用乐观锁防止同一账号被分配给多个CDK
   * @param {string} cdk - CDK字符串
   * @returns {object} 账号信息（包含机器码和UUID）
   */
  async allocateAccountWithMachineIds(cdk) {
    const maxRetries = 3;  // 最大重试次数
    let lastError = null;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // 1. 查询可用账号（随机获取，减少冲突）
        const [accounts] = await this.mysql.execute(`
          SELECT * FROM account_usage 
          WHERE status = 'available' 
          ORDER BY RAND()
          LIMIT 1
        `);
        
        if (accounts.length === 0) {
          throw new Error('账号池已耗尽，请联系管理员补充账号');
        }
        
        const account = accounts[0];
        
        // 2. 动态生成机器码和UUID
        const machineId = this.generateMachineId();
        const macMachineId = this.generateMacMachineId();
        const uuid = this.generateUUID();
        
        console.log(`🔑 [尝试 ${attempt}/${maxRetries}] 为账号 ${account.account_email} 生成机器码和UUID:`);
        console.log(`   machineId: ${machineId.substring(0, 16)}...`);
        console.log(`   macMachineId: ${macMachineId.substring(0, 16)}...`);
        console.log(`   uuid: ${uuid}`);
        
        // 3. 使用乐观锁更新：只有当状态还是 available 时才更新
        const [updateResult] = await this.mysql.execute(`
          UPDATE account_usage 
          SET 
            status = 'in_use',
            cdk = ?,
            machine_id = ?,
            mac_machine_id = ?,
            uuid = ?,
            allocated_at = NOW()
          WHERE id = ? AND status = 'available'
        `, [cdk, machineId, macMachineId, uuid, account.id]);
        
        // 4. 检查是否更新成功（并发时可能失败）
        if (updateResult.affectedRows === 0) {
          console.log(`   ⚠️  账号 ${account.account_email} 已被其他请求占用，重试...`);
          lastError = new Error('Account already allocated by another request');
          continue;  // 重试
        }
        
        // 5. 更新成功，返回完整账号信息
        console.log(`   ✅ 账号分配成功！`);
        return {
          id: account.id,
          email: account.account_email,
          password: account.account_password,
          accessToken: account.access_token,
          refreshToken: account.refresh_token,
          workosToken: account.workos_token,
          machineId: machineId,
          macMachineId: macMachineId,
          uuid: uuid
        };
        
      } catch (error) {
        console.error(`❌ [尝试 ${attempt}/${maxRetries}] 分配账号失败:`, error.message);
        lastError = error;
        
        // 如果不是并发冲突导致的错误，直接抛出
        if (!error.message.includes('Account already allocated')) {
          throw error;
        }
        
        // 等待一小段随机时间后重试（避免雷同冲突）
        await new Promise(resolve => setTimeout(resolve, Math.random() * 100));
      }
    }
    
    // 所有重试都失败
    throw lastError || new Error('Failed to allocate account after multiple retries');
  }

  /**
   * 释放账号（激活失败时回滚）
   * @param {number} accountId - 账号ID
   * @returns {boolean} 是否成功
   */
  async releaseAccount(accountId) {
    try {
      const [result] = await this.mysql.execute(`
        UPDATE account_usage 
        SET 
          status = 'available',
          cdk = NULL,
          machine_id = NULL,
          mac_machine_id = NULL,
          allocated_at = NULL
        WHERE id = ? AND status = 'in_use'
      `, [accountId]);
      
      if (result.affectedRows > 0) {
        console.log(`✅ 账号 ID ${accountId} 已释放回账号池`);
        return true;
      } else {
        console.warn(`⚠️  账号 ID ${accountId} 释放失败（可能已被其他操作修改）`);
        return false;
      }
    } catch (error) {
      console.error(`❌ 释放账号失败:`, error.message);
      return false;
    }
  }

  /**
   * 从JWT token中提取用户ID
   * @param {string} token - JWT token
   * @returns {string|null} 用户ID (去掉auth0|user_前缀)
   */
  extractUserIdFromToken(token) {
    try {
      // JWT格式: header.payload.signature
      const parts = token.split('.');
      if (parts.length !== 3) {
        return null;
      }
      
      // 解码payload (Base64)
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
      
      // 提取sub字段: "auth0|user_01K7H89EF57WF0QQP1AKQV8Q0Z"
      if (payload.sub && payload.sub.startsWith('auth0|user_')) {
        return payload.sub.replace('auth0|user_', '');
      }
      
      return null;
    } catch (error) {
      console.error('Failed to extract user ID from token:', error);
      return null;
    }
  }

  /**
   * 从数据库读取真实账号信息（改造后的版本）
   * @param {number} accountCount - 需要的账号数量
   * @returns {object} {emailPool: string[], userIdPool: string[], accessTokenPool: string[]}
   * @throws {Error} 当账号池不足或读取失败时抛出错误
   */
  async loadAccountsFromDatabase(accountCount) {
    try {
      // 从数据库读取可用账号
      const [accounts] = await this.mysql.execute(`
        SELECT email, auth_info 
        FROM account_usage 
        WHERE email IS NOT NULL AND auth_info IS NOT NULL
        ORDER BY email
      `);
      
      if (!Array.isArray(accounts) || accounts.length === 0) {
        throw new Error('❌ 账号池为空，请在管理后台添加账号');
      }
      
      // 检查账号数量是否足够
      if (accounts.length < accountCount) {
        console.warn(`⚠️ 账号池可用账号不足: 需要${accountCount}个, 可用${accounts.length}个，将循环使用现有账号`);
      }
      
      const emails = [];
      const userIds = [];
      const accessTokens = [];
      
      for (let i = 0; i < accountCount; i++) {
        const accountIndex = i % accounts.length;
        const account = accounts[accountIndex];
        
        // 解析 auth_info (从TEXT转为JSON)
        let authInfo = {};
        try {
          authInfo = account.auth_info ? JSON.parse(account.auth_info) : {};
        } catch (e) {
          throw new Error(`❌ 账号 ${account.email} 的 auth_info 解析失败: ${e.message}`);
        }
        
        // 提取邮箱
        const email = account.email;
        if (!email || typeof email !== 'string') {
          throw new Error(`❌ 账号池第${accountIndex + 1}个账号的email字段无效`);
        }
        emails.push(email);
        
        // 提取accessToken
        const accessToken = authInfo['cursorAuth/accessToken'];
        if (!accessToken || typeof accessToken !== 'string') {
          throw new Error(`❌ 账号 ${email} 缺少有效的accessToken，请在管理后台刷新该账号`);
        }
        accessTokens.push(accessToken);
        
        // 从accessToken中提取用户ID
        let userId = this.extractUserIdFromToken(accessToken);
        
        // 如果提取失败，尝试从WorkosCursorSessionToken中提取
        if (!userId && authInfo.WorkosCursorSessionToken) {
          const sessionToken = authInfo.WorkosCursorSessionToken;
          const userIdMatch = sessionToken.match(/^user_([A-Z0-9]+)/);
          if (userIdMatch) {
            userId = userIdMatch[1];
          }
        }
        
        // 如果还是没有，报错
        if (!userId) {
          throw new Error(`❌ 无法从账号 ${email} 的token中提取用户ID，请检查token格式是否正确`);
        }
        
        userIds.push(userId);
        
        console.log(`✅ 从数据库加载账号 [${i + 1}/${accountCount}]: ${email}`);
      }
      
      console.log(`🎉 成功从数据库加载 ${emails.length} 个真实账号`);
      
      return {
        emailPool: emails,
        userIdPool: userIds,
        accessTokenPool: accessTokens
      };
    } catch (error) {
      console.error('❌ 从数据库加载账号失败:', error.message);
      throw error;
    }
  }

  /**
   * 生成邮箱池和对应的用户ID池（从数据库读取）
   * @param {number} accountCount - 账号数量（来自CDK配置）
   * @returns {object} {emailPool: string[], userIdPool: string[], accessTokenPool: string[]}
   * @throws {Error} 当账号池不足或读取失败时抛出错误
   */
  async generateEmailAndUserIdPool(accountCount) {
    // 从数据库读取真实账号
    try {
      return await this.loadAccountsFromDatabase(accountCount);
    } catch (error) {
      // 重新抛出错误，让上层处理
      console.error('❌ 账号池加载失败:', error.message);
      throw error;
    }
  }

  /**
   * 生成邮箱池（保持向后兼容）
   * @param {number} accountCount - 账号数量（来自CDK配置）
   * @returns {string[]} 邮箱数组
   */
  async generateEmailPool(accountCount) {
    const result = await this.generateEmailAndUserIdPool(accountCount);
    return result.emailPool;
  }

  /**
   * 生成Auth0用户ID（完全匹配拦截数据格式）
   * @param {string} email - 邮箱地址
   * @returns {string} Auth0用户ID格式: 'auth0|user_XXXXXXXXXXXXXXXXXX'
   */
  generateAuth0UserID(email) {
    // 生成真正的ULID格式（26字符）
    // ULID = 时间戳(10字符) + 随机数(16字符)
    
    // 1. 生成时间戳部分（10字符）
    const timestamp = Date.now();
    const timestampBase32 = this.encodeBase32(timestamp).padStart(10, '0');
    
    // 2. 基于邮箱生成确定性随机数（16字符）
    // 使用邮箱哈希确保同一邮箱总是生成相同的用户ID
    const emailHash = crypto.createHash('sha256').update(email).digest();
    const randomPart = this.generateULIDRandom(emailHash);
    
    // 3. 组合ULID（严格26字符）
    const ulid = (timestampBase32 + randomPart).substring(0, 26);
    
    // 返回标准Auth0格式
    return `auth0|user_${ulid}`;
  }

  /**
   * 将数字编码为ULID Base32格式
   * @param {number} num - 要编码的数字
   * @returns {string} Base32编码结果
   */
  encodeBase32(num) {
    const chars = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // ULID字符集（排除I,L,O,U）
    let result = '';
    let value = num;
    
    while (value > 0) {
      result = chars[value % 32] + result;
      value = Math.floor(value / 32);
    }
    
    return result || '0';
  }

  /**
   * 基于哈希生成ULID随机部分
   * @param {Buffer} hash - SHA256哈希
   * @returns {string} 16字符的ULID随机部分
   */
  generateULIDRandom(hash) {
    const chars = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // ULID字符集
    let result = '';
    
    // 使用哈希的前16字节生成16个字符
    for (let i = 0; i < 16; i++) {
      const byteValue = hash[i % hash.length];
      result += chars[byteValue % 32];
    }
    
    return result;
  }

  /**
   * 创建账号池（CDK首次激活时调用）- 按需分配模式
   * @param {string} cdk - CDK字符串
   * @param {string} cdkType - CDK类型（DAYPRO, WEEKPRO, MONTHPRO, QUARTERPRO）
   * @param {number} maxAccounts - 该CDK最多可用账号数（5/35/150/450）
   * @returns {object} 创建结果
   * @throws {Error} 当账号池不足或分配失败时抛出错误
   */
  async createAccountPool(cdk, cdkType, maxAccounts) {
    try {
      console.log(`🚀 [按需分配] 为CDK [${cdk}] 创建账号池`);
      console.log(`   CDK类型: ${cdkType}`);
      console.log(`   最大账号数: ${maxAccounts}`);
      console.log(`   初始分配: 1 个账号（按需分配，不预先占用）`);
      
      // 检查账号池是否已存在
      const existing = await this.getAccountPool(cdk);
      if (existing) {
        throw new Error('Account pool already exists for this CDK');
      }

      // 1. 分配第一个账号（动态生成机器码和UUID）
      const account = await this.allocateAccountWithMachineIds(cdk);
      
      // 2. 创建使用历史记录
      const usedAccountsJson = JSON.stringify([{
        id: account.id,
        email: account.email,
        machineId: account.machineId,
        macMachineId: account.macMachineId,
        uuid: account.uuid,
        used_at: new Date().toISOString()
      }]);
      
      // 3. 存储到数据库（新结构）
      const query = `
        INSERT INTO account_pools (
          cdk, 
          cdk_type, 
          max_accounts, 
          current_account_id,
          used_accounts_json,
          total_used_accounts,
          switch_count,
          created_at
        ) VALUES (?, ?, ?, ?, ?, 1, 0, NOW())
      `;
      
      await this.mysql.execute(query, [
        cdk,
        cdkType,
        maxAccounts,
        account.id,
        usedAccountsJson
      ]);

      // 4. 缓存到Redis（简化版）
      await this.cacheAccountPool(cdk, {
        cdkType,
        maxAccounts,
        currentAccountId: account.id,
        currentEmail: account.email,
        totalUsedAccounts: 1,
        switchCount: 0,
        createdAt: new Date()
      });

      console.log(`✅ CDK [${cdk}] 账号池创建成功！`);
      console.log(`   📧 当前邮箱: ${account.email}`);
      console.log(`   🔑 machineId: ${account.machineId.substring(0, 16)}...`);
      console.log(`   🆔 UUID: ${account.uuid}`);
      console.log(`   📊 使用情况: 1/${maxAccounts}`);

      return {
        success: true,
        cdk,
        cdkType,
        maxAccounts,
        currentEmail: account.email,
        currentAccountId: account.id,
        machineId: account.machineId,
        macMachineId: account.macMachineId,
        uuid: account.uuid,
        totalUsedAccounts: 1,
        switchCount: 0
      };
      
    } catch (error) {
      // 🔍 详细错误日志
      console.error('❌ [createAccountPool] 失败!');
      console.error(`   CDK: ${cdk}`);
      console.error(`   CDK类型: ${cdkType}`);
      console.error(`   最大账号数: ${maxAccounts}`);
      console.error(`   错误消息: ${error.message}`);
      console.error(`   错误堆栈:\n${error.stack}`);
      
      // 写入错误日志文件
      const fs = require('fs');
      const errorLog = {
        timestamp: new Date().toISOString(),
        cdk,
        cdkType,
        maxAccounts,
        error: error.message,
        stack: error.stack
      };
      try {
        fs.appendFileSync('./createAccountPool_errors.log', JSON.stringify(errorLog, null, 2) + '\n\n');
      } catch {}
      
      // 返回失败结果（不抛出异常）
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 获取账号池信息
   * @param {string} cdk - CDK字符串
   * @returns {object|null} 账号池信息
   */
  async getAccountPool(cdk) {
    try {
      // 先从Redis缓存获取
      const cached = await this.getCachedAccountPool(cdk);
      if (cached) {
        return cached;
      }

      // 从数据库获取（按需分配模式）
      const query = `
        SELECT 
          ap.cdk, 
          ap.cdk_type,
          ap.max_accounts,
          ap.current_account_id,
          ap.used_accounts_json,
          ap.total_used_accounts,
          ap.switch_count,
          ap.created_at,
          au.account_email,
          au.machine_id,
          au.mac_machine_id,
          au.uuid
        FROM account_pools ap
        LEFT JOIN account_usage au ON ap.current_account_id = au.id
        WHERE ap.cdk = ?
      `;
      
      const [rows] = await this.mysql.execute(query, [cdk]);
      
      if (rows.length === 0) {
        return null;
      }

      const row = rows[0];
      const poolInfo = {
        cdk: row.cdk,
        cdkType: row.cdk_type,
        maxAccounts: row.max_accounts,
        currentAccountId: row.current_account_id,
        currentEmail: row.account_email,
        machineId: row.machine_id,
        macMachineId: row.mac_machine_id,
        uuid: row.uuid,
        usedAccountsJson: row.used_accounts_json,
        totalUsedAccounts: row.total_used_accounts,
        switchCount: row.switch_count,
        createdAt: row.created_at
      };

      // 缓存到Redis（TTL: 10分钟）
      await this.cacheAccountPool(cdk, poolInfo);
      
      return poolInfo;

    } catch (error) {
      throw new Error(`Failed to get account pool: ${error.message}`);
    }
  }

  /**
   * 获取当前邮箱
   * @param {string} cdk - CDK字符串
   * @returns {string|null} 当前邮箱地址
   */
  async getCurrentEmail(cdk) {
    const pool = await this.getAccountPool(cdk);
    if (!pool) {
      return null;
    }
    
    return pool.currentEmail;
  }

  /**
   * 获取当前accessToken（用于JWT生成）
   * @param {string} cdk - CDK字符串
   * @returns {string|null} 当前账号的accessToken
   */
  async getCurrentAccessToken(cdk) {
    const account = await this.getCurrentAccount(cdk);
    if (!account) {
      return null;
    }
    
    return account.accessToken;
  }

  /**
   * 获取当前账号对象（包含machineId、macMachineId和uuid）- 从数据库读取
   * @param {string} cdk - CDK字符串
   * @returns {object|null} 当前账号对象 { email, machineId, macMachineId, uuid, ... }
   */
  async getCurrentAccount(cdk) {
    try {
      // 1. 从 account_pools 表获取当前账号ID
      const [poolRows] = await this.mysql.execute(`
        SELECT current_account_id FROM account_pools WHERE cdk = ?
      `, [cdk]);
      
      if (poolRows.length === 0 || !poolRows[0].current_account_id) {
        console.warn(`⚠️ CDK ${cdk} 未找到账号池或未分配账号`);
        return null;
      }
      
      const currentAccountId = poolRows[0].current_account_id;
      
      // 2. 从 account_usage 表获取完整账号信息（包含机器码和UUID）
      const [accountRows] = await this.mysql.execute(`
        SELECT 
          id,
          account_email as email,
          account_password as password,
          access_token as accessToken,
          refresh_token as refreshToken,
          workos_token as workosToken,
          machine_id as machineId,
          mac_machine_id as macMachineId,
          uuid,
          status,
          allocated_at
        FROM account_usage 
        WHERE id = ?
      `, [currentAccountId]);
      
      if (accountRows.length === 0) {
        console.error(`❌ 账号ID ${currentAccountId} 不存在于 account_usage 表中`);
        return null;
      }
      
      return accountRows[0];
      
    } catch (error) {
      console.error('❌ 获取当前账号失败:', error.message);
      return null;
    }
  }

  /**
   * 获取当前用户ID（从数据库读取）
   * @param {string} cdk - CDK字符串
   * @returns {string|null} 当前用户ID
   */
  async getCurrentUserId(cdk) {
    const pool = await this.getAccountPool(cdk);
    if (!pool) {
      return null;
    }
    
    return pool.userIdPool[pool.currentIndex];
  }

  /**
   * 获取当前Auth0用户ID（从数据库读取）
   * @param {string} cdk - CDK字符串
   * @returns {string|null} 当前Auth0用户ID
   */
  async getCurrentAuth0UserID(cdk) {
    const userId = await this.getCurrentUserId(cdk);
    if (!userId) {
      return null;
    }
    
    return `auth0|user_${userId}`;
  }

  /**
   * 执行无感换号（核心逻辑）- 消耗型账号池
   * @param {string} cdk - CDK字符串
   * @param {boolean} forced - 是否强制换号
   * @returns {object} 换号结果
   */
  async switchAccount(cdk, forced = false) {
    try {
      console.log(`🔄 [按需换号] CDK ${cdk} 请求换号`);
      
      // 1. 查询当前账号池状态
      const [poolRows] = await this.mysql.execute(`
        SELECT 
          current_account_id,
          cdk_type,
          max_accounts,
          total_used_accounts,
          switch_count,
          used_accounts_json
        FROM account_pools 
        WHERE cdk = ?
      `, [cdk]);
      
      if (poolRows.length === 0) {
        throw new Error('Account pool not found');
      }
      
      const pool = poolRows[0];
      
      // 2. 检查是否达到账号上限
      if (pool.total_used_accounts >= pool.max_accounts) {
        return {
          success: false,
          error: `已达到最大账号限制（${pool.max_accounts}），无法继续换号`,
          currentUsedAccounts: pool.total_used_accounts,
          maxAccounts: pool.max_accounts
        };
      }
      
      // 3. 获取当前账号信息（用于记录）
      const [currentAccountRows] = await this.mysql.execute(`
        SELECT account_email, machine_id, mac_machine_id, uuid
        FROM account_usage 
        WHERE id = ?
      `, [pool.current_account_id]);
      
      const currentAccount = currentAccountRows[0];
      
      console.log(`   当前账号: ${currentAccount.account_email}`);
      console.log(`   当前UUID: ${currentAccount.uuid}`);
      console.log(`   已使用: ${pool.total_used_accounts}/${pool.max_accounts}`);
      
      // 4. 删除当前账号（从数据库删除）
      await this.mysql.execute(`
        DELETE FROM account_usage 
        WHERE id = ?
      `, [pool.current_account_id]);
      
      console.log(`   🗑️  从数据库删除旧账号: ${currentAccount.account_email}`);
      
      // 5. 分配新账号（动态生成新的机器码和UUID）
      const newAccount = await this.allocateAccountWithMachineIds(cdk);
      
      console.log(`   ✅ 分配新账号: ${newAccount.email}`);
      console.log(`   ✅ 新UUID: ${newAccount.uuid}`);
      
      // 6. 更新使用历史
      const usedAccounts = JSON.parse(pool.used_accounts_json || '[]');
      usedAccounts.push({
        id: newAccount.id,
        email: newAccount.email,
        machineId: newAccount.machineId,
        macMachineId: newAccount.macMachineId,
        uuid: newAccount.uuid,
        used_at: new Date().toISOString()
      });
      
      // 7. 更新账号池记录
      await this.mysql.execute(`
        UPDATE account_pools 
        SET 
          current_account_id = ?,
          used_accounts_json = ?,
          total_used_accounts = total_used_accounts + 1,
          switch_count = switch_count + 1
        WHERE cdk = ?
      `, [
        newAccount.id,
        JSON.stringify(usedAccounts),
        cdk
      ]);

      // 8. 清除Redis缓存
      await this.clearAccountPoolCache(cdk);

      // 9. 记录换号操作
      await this.logAccountSwitch(cdk, {
        fromEmail: currentAccount.account_email,
        toEmail: newAccount.email,
        fromMachineId: currentAccount.machine_id,
        toMachineId: newAccount.machineId,
        fromUUID: currentAccount.uuid,
        toUUID: newAccount.uuid,
        forced,
        switchCount: pool.switch_count + 1,
        usedAccounts: pool.total_used_accounts + 1,
        maxAccounts: pool.max_accounts
      });

      console.log(`   📊 换号完成: ${pool.total_used_accounts + 1}/${pool.max_accounts}`);

      return {
        success: true,
        cdk,
        previousEmail: currentAccount.account_email,
        currentEmail: newAccount.email,
        currentUserId: newAccount.email.split('@')[0],
        switchCount: pool.switch_count + 1,
        usedAccounts: pool.total_used_accounts + 1,
        maxAccounts: pool.max_accounts,
        forced,
        costPoints: this.switchCost
      };

    } catch (error) {
      console.error(`❌ 换号失败: ${error.message}`);
      throw new Error(`Failed to switch account: ${error.message}`);
    }
  }

  /**
   * 验证换号权限（积分检查）
   * @param {string} cdk - CDK字符串
   * @returns {object} 验证结果
   */
  async validateSwitchPermission(cdk) {
    try {
      // 查询用户当前积分
      const query = `SELECT points FROM users WHERE cdk = ?`;
      const [rows] = await this.mysql.execute(query, [cdk]);
      
      if (rows.length === 0) {
        return {
          valid: false,
          error: 'User not found',
          currentPoints: 0,
          requiredPoints: this.switchCost
        };
      }

      const currentPoints = rows[0].points;
      const valid = currentPoints >= this.switchCost;

      return {
        valid,
        error: valid ? null : 'Insufficient points',
        currentPoints,
        requiredPoints: this.switchCost
      };

    } catch (error) {
      return {
        valid: false,
        error: `Validation failed: ${error.message}`,
        currentPoints: 0,
        requiredPoints: this.switchCost
      };
    }
  }

  /**
   * 扣除换号积分
   * @param {string} cdk - CDK字符串
   * @returns {object} 扣除结果
   */
  async deductSwitchPoints(cdk) {
    try {
      // 开始事务
      await this.mysql.execute('START TRANSACTION');

      try {
        // 锁定用户记录并检查积分
        const lockQuery = `SELECT id, points FROM users WHERE cdk = ? FOR UPDATE`;
        const [lockRows] = await this.mysql.execute(lockQuery, [cdk]);
        
        if (lockRows.length === 0) {
          throw new Error('User not found');
        }

        const user = lockRows[0];
        const currentPoints = user.points;

        if (currentPoints < this.switchCost) {
          throw new Error('Insufficient points');
        }

        // 扣除积分
        const newPoints = currentPoints - this.switchCost;
        const updateQuery = `UPDATE users SET points = ? WHERE id = ?`;
        await this.mysql.execute(updateQuery, [newPoints, user.id]);

        // 记录积分交易
        const transactionQuery = `
          INSERT INTO points_transactions (user_id, transaction_type, amount, balance_before, balance_after, description)
          VALUES (?, 'switch_account', ?, ?, ?, 'Account switching cost')
        `;
        
        await this.mysql.execute(transactionQuery, [
          user.id,
          this.switchCost,  // 正数表示消耗
          currentPoints,
          newPoints,
        ]);

        // 提交事务
        await this.mysql.execute('COMMIT');

        return {
          success: true,
          deductedPoints: this.switchCost,
          previousPoints: currentPoints,
          currentPoints: newPoints
        };

      } catch (error) {
        await this.mysql.execute('ROLLBACK');
        throw error;
      }

    } catch (error) {
      throw new Error(`Failed to deduct points: ${error.message}`);
    }
  }

  /**
   * 获取账号池统计信息
   * @param {string} cdk - CDK字符串
   * @returns {object} 统计信息
   */
  async getAccountPoolStats(cdk) {
    const pool = await this.getAccountPool(cdk);
    if (!pool) {
      return null;
    }

    const currentEmail = pool.emailPool[pool.currentIndex];
    const currentUserId = pool.userIdPool[pool.currentIndex];
    const currentAuth0UserID = `auth0|user_${currentUserId}`;

    return {
      cdk,
      totalAccounts: pool.totalAccounts,
      currentIndex: pool.currentIndex,
      currentEmail,
      currentUserId,
      currentAuth0UserID,
      switchCount: pool.switchCount,
      createdAt: pool.createdAt,
      lastSwitchAt: pool.lastSwitchAt,
      availableEmails: pool.emailPool.length,
      nextEmail: pool.emailPool[(pool.currentIndex + 1) % pool.emailPool.length],
      nextUserId: pool.userIdPool[(pool.currentIndex + 1) % pool.userIdPool.length]
    };
  }

  // ===================================================================
  // Redis缓存管理方法
  // ===================================================================

  /**
   * 缓存账号池信息
   * @param {string} cdk - CDK字符串
   * @param {object} poolInfo - 账号池信息
   */
  async cacheAccountPool(cdk, poolInfo) {
    // 如果Redis不可用，直接返回
    if (!this.redis) {
      return;
    }
    
    try {
      const key = `account_pool:${cdk}`;
      const value = JSON.stringify(poolInfo);
      await this.redis.setex(key, 600, value); // 缓存10分钟
    } catch (error) {
      console.warn('Redis cache set failed:', error.message);
    }
  }

  /**
   * 获取缓存的账号池信息
   * @param {string} cdk - CDK字符串
   * @returns {object|null} 缓存的账号池信息
   */
  async getCachedAccountPool(cdk) {
    // 如果Redis不可用，直接返回null
    if (!this.redis) {
      return null;
    }
    
    try {
      const key = `account_pool:${cdk}`;
      const cached = await this.redis.get(key);
      return cached ? JSON.parse(cached) : null;
    } catch (error) {
      console.warn('Redis cache get failed:', error.message);
      return null;
    }
  }

  /**
   * 清除账号池缓存
   * @param {string} cdk - CDK字符串
   */
  async clearAccountPoolCache(cdk) {
    // 如果Redis不可用，直接返回
    if (!this.redis) {
      return;
    }
    
    try {
      const key = `account_pool:${cdk}`;
      await this.redis.del(key);
    } catch (error) {
      console.warn('Redis cache clear failed:', error.message);
    }
  }

  // ===================================================================
  // 辅助方法
  // ===================================================================

  /**
   * 记录账号切换日志
   * @param {string} cdk - CDK字符串
   * @param {object} switchInfo - 切换信息
   */
  async logAccountSwitch(cdk, switchInfo) {
    console.log(`Account Switch Log - CDK: ${cdk}`, {
      timestamp: new Date().toISOString(),
      fromEmail: switchInfo.fromEmail,
      toEmail: switchInfo.toEmail,
      fromIndex: switchInfo.fromIndex,
      toIndex: switchInfo.toIndex,
      switchCount: switchInfo.switchCount,
      forced: switchInfo.forced
    });
  }

  /**
   * 健康检查（验证邮箱格式）
   * @param {string[]} emailPool - 邮箱池数组
   * @returns {object} 检查结果
   */
  validateEmailPool(emailPool) {
    const emailRegex = /^[a-z0-9]+@[a-z0-9.-]+\.[a-z]{2,}$/;
    const results = {
      total: emailPool.length,
      valid: 0,
      invalid: 0,
      invalidEmails: []
    };

    for (const email of emailPool) {
      if (emailRegex.test(email)) {
        results.valid++;
      } else {
        results.invalid++;
        results.invalidEmails.push(email);
      }
    }

    return results;
  }
}

// 导出账号池引擎类
module.exports = AccountPoolEngine;

