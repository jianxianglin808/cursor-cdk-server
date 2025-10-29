/**
 * Session Token转换器 - JavaScript版本
 * 将 WorkosCursorSessionToken (type: web) 转换为 session 类型的 JWT token
 */

const crypto = require('crypto');
const https = require('https');
const http = require('http');
const { URL } = require('url');

class SessionTokenConverter {
  constructor() {
    this.logger = console;
  }

  /**
   * 生成PKCE challenge
   */
  _generatePkceChallenge() {
    // 生成 code_verifier (32字节随机字符串)
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    
    // 生成 code_challenge (SHA256哈希)
    const sha256Hash = crypto.createHash('sha256').update(codeVerifier).digest();
    const codeChallenge = sha256Hash.toString('base64url');
    
    return { codeVerifier, codeChallenge };
  }

  /**
   * 生成随机的traceparent header
   */
  _generateTraceparent() {
    const traceId = crypto.randomBytes(16).toString('hex');
    const parentId = crypto.randomBytes(8).toString('hex');
    return `00-${traceId}-${parentId}-00`;
  }

  /**
   * 发起HTTPS POST请求
   */
  _httpsPost(url, data, headers) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const postData = JSON.stringify(data);

      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || 443,
        path: urlObj.pathname + urlObj.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          ...headers
        }
      };

      const req = https.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => body += chunk);
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: body
          });
        });
      });

      req.on('error', reject);
      req.write(postData);
      req.end();
    });
  }

  /**
   * 发起HTTPS GET请求
   */
  _httpsGet(url, headers) {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);

      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || 443,
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        headers: headers
      };

      const req = https.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => body += chunk);
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: body
          });
        });
      });

      req.on('error', reject);
      req.end();
    });
  }

  /**
   * 延迟函数
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 轮询获取session token
   */
  async _pollForSessionToken(requestUuid, codeVerifier, maxAttempts = 40) {
    const pollingUrl = 'https://api2.cursor.sh/auth/poll';

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const traceparent = this._generateTraceparent();
        
        const url = `${pollingUrl}?uuid=${encodeURIComponent(requestUuid)}&verifier=${encodeURIComponent(codeVerifier)}`;
        
        const headers = {
          'Host': 'api2.cursor.sh',
          'Origin': 'vscode-file://vscode-app',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/1.2.2 Chrome/132.0.6834.210 Electron/34.5.1 Safari/537.36',
          'accept': '*/*',
          'sec-ch-ua': '"Not A(Brand";v="8", "Chromium";v="132"',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"Windows"',
          'sec-fetch-site': 'cross-site',
          'sec-fetch-mode': 'cors',
          'sec-fetch-dest': 'empty',
          'accept-language': 'zh-CN',
          'traceparent': traceparent,
          'x-ghost-mode': 'true',
          'x-new-onboarding-completed': 'false'
        };

        const response = await this._httpsGet(url, headers);

        if (response.statusCode === 200) {
          const data = JSON.parse(response.body);
          if (data.accessToken && data.refreshToken) {
            this.logger.info(`✅ 轮询成功！第 ${attempt + 1} 次尝试`);
            return {
              access_token: data.accessToken,
              refresh_token: data.refreshToken,
              user_id: data.userId || '',
              token_type: 'session'
            };
          } else {
            this.logger.warn(`⚠️ 轮询第 ${attempt + 1} 次: 200 但缺少 token 字段`);
          }
        } else if (response.statusCode === 404) {
          // 404 是正常的（表示还没准备好）
          if (attempt % 10 === 0) {
            this.logger.log(`轮询第 ${attempt + 1} 次: 等待中（404）...`);
          }
        } else {
          this.logger.warn(`⚠️ 轮询第 ${attempt + 1} 次: 状态码 ${response.statusCode}`);
        }

        await this._sleep(500);
      } catch (e) {
        this.logger.warn(`轮询第 ${attempt + 1} 次异常: ${e.message}`);
        await this._sleep(500);
      }
    }

    this.logger.error(`❌ 轮询超时！尝试了 ${maxAttempts} 次`);
    return null;
  }

  /**
   * 通过API转换token
   */
  async _convertViaApi(workosToken) {
    try {
      // 生成PKCE参数
      const requestUuid = crypto.randomUUID();
      const { codeVerifier, codeChallenge } = this._generatePkceChallenge();

      // 调用登录回调API
      this.logger.info('调用 loginDeepCallbackControl API...');
      const callbackUrl = 'https://cursor.com/api/auth/loginDeepCallbackControl';

      const callbackData = {
        uuid: requestUuid,
        challenge: codeChallenge
      };

      const callbackHeaders = {
        'Cookie': `WorkosCursorSessionToken=${workosToken}`
      };

      const callbackResponse = await this._httpsPost(callbackUrl, callbackData, callbackHeaders);

      this.logger.info(`loginDeepCallbackControl 响应状态: ${callbackResponse.statusCode}`);

      if (callbackResponse.statusCode !== 200) {
        this.logger.error(`loginDeepCallbackControl 失败: ${callbackResponse.statusCode}`);
        return { statusCode: callbackResponse.statusCode };
      }

      this.logger.info('✅ loginDeepCallbackControl 调用成功');

      // 轮询获取token
      this.logger.info('开始轮询获取 access_token...');
      const result = await this._pollForSessionToken(requestUuid, codeVerifier, 40);

      if (result && result.access_token) {
        this.logger.info('✅ Token 转换成功');
        this.logger.info(`📋 Access Token 长度: ${result.access_token.length}`);
        this.logger.info(`📋 Refresh Token 长度: ${result.refresh_token.length}`);
        return result;
      } else {
        this.logger.error('❌ 轮询超时或未获取到 token');
        return null;
      }
    } catch (e) {
      this.logger.error(`API 调用失败: ${e.message}`);
      return null;
    }
  }

  /**
   * 转换 WorkosCursorSessionToken 为 session JWT
   * @param {string} workosToken - 完整的WorkosCursorSessionToken
   * @returns {Promise<{success: boolean, accessToken: string|null, refreshToken: string|null, statusCode?: number}>}
   */
  async convertWorkosToSessionJwt(workosToken) {
    try {
      this.logger.info('🔄 开始Token转换流程（API方式）...');

      const result = await this._convertViaApi(workosToken);

      if (result && result.access_token) {
        this.logger.info(`🎉 转换成功！Token长度: ${result.access_token.length}`);
        return {
          success: true,
          accessToken: result.access_token,
          refreshToken: result.refresh_token
        };
      } else if (result && result.statusCode) {
        // 返回状态码（如307）
        this.logger.error(`❌ API转换失败，状态码: ${result.statusCode}`);
        return {
          success: false,
          accessToken: null,
          refreshToken: null,
          statusCode: result.statusCode
        };
      } else {
        this.logger.error('❌ API转换失败');
        return {
          success: false,
          accessToken: null,
          refreshToken: null
        };
      }
    } catch (e) {
      this.logger.error(`❌ 转换失败: ${e.message}`);
      return {
        success: false,
        accessToken: null,
        refreshToken: null
      };
    }
  }

  /**
   * 批量转换账号
   * @param {Array} accounts - 账号数组
   * @param {Function} progressCallback - 进度回调函数
   * @returns {Promise<Object>} 转换结果统计
   */
  async batchConvertAccounts(accounts, progressCallback = null) {
    const results = {
      total: 0,
      converted: 0,
      failed: 0,
      skipped: 0,
      failedAccounts: []
    };

    // 筛选需要转换的账号
    const pendingAccounts = [];
    for (const account of accounts) {
      const authInfo = account.auth_info || {};
      const workosToken = authInfo.WorkosCursorSessionToken || '';
      const accessToken = authInfo['cursorAuth/accessToken'] || '';

      // 判断是否需要转换
      if (!workosToken) {
        results.skipped++;
        continue;
      }

      // 检查当前token类型
      try {
        const parts = accessToken.split('.');
        if (parts.length === 3) {
          const payload = Buffer.from(parts[1], 'base64url').toString();
          const payloadJson = JSON.parse(payload);
          
          // 如果已经是session类型，跳过
          if (payloadJson.type === 'session' && accessToken.length >= 410) {
            results.skipped++;
            continue;
          }
        }
      } catch (e) {
        // 解析失败，继续转换
      }

      pendingAccounts.push(account);
    }

    results.total = pendingAccounts.length;
    this.logger.info(`📊 扫描完成: 总数${accounts.length}, 需转换${pendingAccounts.length}, 已有效${results.skipped}`);

    if (pendingAccounts.length === 0) {
      return results;
    }

    // 顺序处理每个账号（避免并发导致API限制）
    for (let i = 0; i < pendingAccounts.length; i++) {
      const account = pendingAccounts[i];
      const email = account.email || '未知';
      const workosToken = account.auth_info.WorkosCursorSessionToken;

      this.logger.info(`\n[${i + 1}/${pendingAccounts.length}] 处理账号: ${email}`);

      try {
        const result = await this.convertWorkosToSessionJwt(workosToken);

        if (result.success && result.accessToken) {
          // 更新账号信息
          account.auth_info['cursorAuth/accessToken'] = result.accessToken;
          account.auth_info['cursorAuth/refreshToken'] = result.refreshToken;
          
          results.converted++;
          
          if (progressCallback) {
            progressCallback(i + 1, pendingAccounts.length, email, '成功');
          }
          
          this.logger.info(`✅ [${email}] 转换成功`);
        } else {
          results.failed++;
          results.failedAccounts.push(email);
          
          if (progressCallback) {
            progressCallback(i + 1, pendingAccounts.length, email, '失败');
          }
          
          this.logger.error(`❌ [${email}] 转换失败`);
        }

        // 延迟1秒，避免请求过快
        if (i < pendingAccounts.length - 1) {
          await this._sleep(1000);
        }
      } catch (e) {
        results.failed++;
        results.failedAccounts.push(email);
        this.logger.error(`❌ [${email}] 转换异常: ${e.message}`);
      }
    }

    this.logger.info(`\n🎉 批量转换完成: 成功${results.converted}个, 失败${results.failed}个, 跳过${results.skipped}个`);
    return results;
  }
}

// 导出模块
module.exports = SessionTokenConverter;

// 如果直接运行此文件，执行测试
if (require.main === module) {
  (async () => {
    const fs = require('fs');
    const path = require('path');

    console.log('='.repeat(80));
    console.log('[测试 Session Token 转换器]');
    console.log('='.repeat(80));

    // 读取账号池
    const accountPoolPath = path.join(__dirname, '..', '账号池.json');
    const accounts = JSON.parse(fs.readFileSync(accountPoolPath, 'utf-8'));

    // 查找测试账号
    const testAccount = accounts.find(acc => acc.email === 'gwpzyg260771@ddyzt.icu');

    if (!testAccount) {
      console.error('❌ 未找到测试账号: gwpzyg260771@ddyzt.icu');
      process.exit(1);
    }

    console.log('\n[测试账号信息]');
    console.log(`邮箱: ${testAccount.email}`);
    console.log(`注册时间: ${testAccount.register_time}`);

    const currentAccess = testAccount.auth_info['cursorAuth/accessToken'] || '';
    const workosToken = testAccount.auth_info.WorkosCursorSessionToken || '';

    console.log(`\n当前 accessToken (前80字符):`);
    console.log(`  ${currentAccess.substring(0, 80)}...`);
    console.log(`Token长度: ${currentAccess.length}`);

    // 解析当前token类型
    try {
      const parts = currentAccess.split('.');
      if (parts.length === 3) {
        const payload = Buffer.from(parts[1], 'base64url').toString();
        const payloadJson = JSON.parse(payload);
        console.log(`当前Token类型: ${payloadJson.type}`);
      }
    } catch (e) {
      // 忽略
    }

    if (!workosToken) {
      console.error('\n❌ 该账号没有 WorkosCursorSessionToken');
      process.exit(1);
    }

    console.log(`\nWorkosCursorSessionToken (前80字符):`);
    console.log(`  ${workosToken.substring(0, 80)}...`);
    console.log('='.repeat(80));

    // 创建转换器
    const converter = new SessionTokenConverter();

    // 执行转换
    console.log('\n[开始转换token]');
    console.log('-'.repeat(80));

    const result = await converter.convertWorkosToSessionJwt(workosToken);

    console.log('-'.repeat(80));

    if (result.success && result.accessToken) {
      console.log('\n✅✅✅ 转换成功！✅✅✅');
      console.log('='.repeat(80));
      console.log(`\n[新的 Access Token]`);
      console.log(`完整Token:`);
      console.log(result.accessToken);
      console.log(`\nToken 长度: ${result.accessToken.length}`);

      console.log(`\n[新的 Refresh Token]`);
      console.log(`完整Token:`);
      console.log(result.refreshToken);
      console.log(`\nToken 长度: ${result.refreshToken.length}`);

      // 解析JWT查看类型
      try {
        const parts = result.accessToken.split('.');
        if (parts.length === 3) {
          const payload = Buffer.from(parts[1], 'base64url').toString();
          const payloadJson = JSON.parse(payload);

          console.log('\n[Token Payload 信息]');
          console.log(`类型 (type): ${payloadJson.type}`);
          console.log(`用户 (sub): ${payloadJson.sub}`);
          console.log(`过期时间 (exp): ${payloadJson.exp}`);
          console.log(`随机数 (randomness): ${payloadJson.randomness}`);
          console.log(`时间 (time): ${payloadJson.time}`);
          console.log('='.repeat(80));
        }
      } catch (e) {
        console.error(`\n⚠️ 无法解析JWT: ${e.message}`);
      }

      console.log('\n✅ 测试完成！转换功能正常工作。');
      console.log('\n结论: JavaScript版转换器代码是有效的!');
      console.log('- 成功调用了 loginDeepCallbackControl API');
      console.log('- 成功轮询获取了 session 类型的 token');
      console.log('- 转换后的token类型为: session');
    } else {
      console.error('\n❌ 转换失败！');
      console.error('\n可能的原因:');
      console.error('1. WorkosCursorSessionToken 已过期');
      console.error('2. 网络连接问题（需要能访问 cursor.com 和 api2.cursor.sh）');
      console.error('3. Cursor API 返回异常');
      process.exit(1);
    }
  })();
}

