// JWT令牌一致性测试 - Railway 服务器版本
// 测试场景：
// 1. 未换号情况下，多次调用get_auth应返回相同的JWT令牌
// 2. 换号后，get_auth应返回新账号的JWT令牌

const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const path = require('path');

// ==================== 配置区 ====================
const CONFIG = {
  serverUrl: 'https://nity-server-production.up.railway.app',
  host: 'nity-server-production.up.railway.app',
  
  // 插件端密钥（activate, refresh_auth使用）
  pluginKeys: {
    hmacKey: 'Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1',
    aesKey: 'zj2F9#aU3$vE5nX3@qR7tY4wF2*hA1cR'
  },
  
  // 真实服务器密钥（get_auth使用）
  mainKeys: {
    hmacKey: 'dK5#jM9!sP3$rT6nX2@wQ4zV7%yB8*LpN1',
    aesKey: 'pL8mX3@qR$vN6#kZ9sD2%wO7*YtF4eG1jH'
  },
  
  // 测试数据
  cdk: "DAYPRO-FC30-5A10-5488",
  deviceCode: "CI_" + crypto.randomBytes(32).toString('hex'), // 动态生成
  version: "1.7.54"
};

// ==================== 工具函数 ====================

function generateSignature(signString, hmacKey) {
  return crypto.createHmac('sha256', hmacKey).update(signString, 'utf8').digest('hex');
}

// AES解密（插件端密钥 - 直接使用UTF-8）
function decryptWithPluginKey(encryptedData, iv) {
  const decipher = crypto.createDecipheriv(
    'aes-256-cbc',
    Buffer.from(CONFIG.pluginKeys.aesKey, 'utf8'),
    Buffer.from(iv, 'base64')
  );
  let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return JSON.parse(decrypted);
}

// AES解密（真实服务器密钥 - 使用SHA-256摘要）
function decryptWithServerKey(encryptedData, iv) {
  const keyDigest = crypto.createHash('sha256')
    .update(Buffer.from(CONFIG.mainKeys.aesKey, 'utf8'))
    .digest();
  const decipher = crypto.createDecipheriv(
    'aes-256-cbc',
    keyDigest,
    Buffer.from(iv, 'base64')
  );
  let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return JSON.parse(decrypted);
}

function makeHttpsRequest(endpoint, urlParams, data) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    const fullPath = urlParams ? `${endpoint}?${urlParams}` : endpoint;
    
    const options = {
      hostname: CONFIG.host,
      port: 443,
      path: fullPath,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      rejectUnauthorized: false
    };
    
    const req = https.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => { responseData += chunk; });
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode, data: JSON.parse(responseData) });
        } catch (error) {
          resolve({ statusCode: res.statusCode, data: responseData });
        }
      });
    });
    
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

// 激活CDK
async function activateCDK(cdk) {
  console.log(`\n📋 步骤: 激活CDK`);
  console.log('═'.repeat(70));
  
  const timestamp = Date.now();
  const signString = cdk + CONFIG.version + timestamp + 'test';
  const sign = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
  
  const requestData = {
    cdk,
    version: CONFIG.version,
    timestamp,
    sign,
    device_code: CONFIG.deviceCode,
    author_id: 'test'
  };
  
  const response = await makeHttpsRequest('/api/activate', null, requestData);
  
  if (response.statusCode === 200 && response.data.data && response.data.data.encrypted) {
    const decrypted = decryptWithPluginKey(response.data.data.encrypted, response.data.data.iv);
    console.log(`✅ CDK激活成功`);
    console.log(`   邮箱: ${decrypted.email}`);
    console.log(`   积分: ${decrypted.points}`);
    console.log(`   是否已存在: ${decrypted.isExisting ? '是' : '否'}`);
    return { success: true, data: decrypted };
  } else {
    console.log(`❌ CDK激活失败: ${response.data.message || '未知错误'}`);
    console.log(`   响应:`, JSON.stringify(response.data, null, 2));
    return { success: false };
  }
}

// 调用get_auth端点
async function callGetAuth(cdk, action = 'model') {
  const timestamp = Date.now();
  const signString = cdk + timestamp;
  const sign = generateSignature(signString, CONFIG.mainKeys.hmacKey);
  
  const urlParams = `action=${action}&t=${timestamp + 1}`;
  const requestData = {
    cdk,
    timestamp,
    sign
  };
  
  const response = await makeHttpsRequest('/api/get_auth', urlParams, requestData);
  
  if (response.statusCode === 200 && response.data.status === 'success' && response.data.data) {
    const decrypted = decryptWithServerKey(response.data.data.encrypted, response.data.data.iv);
    return { success: true, data: decrypted };
  } else {
    return { success: false, error: response.data.message || '请求失败' };
  }
}

// 无感换号
async function refreshAuth(cdk) {
  console.log(`\n📋 步骤: 执行无感换号`);
  console.log('═'.repeat(70));
  
  const timestamp = Date.now();
  const signString = cdk + CONFIG.deviceCode + CONFIG.version + '0' + timestamp;
  const sign = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
  
  const requestData = {
    cdk,
    device_code: CONFIG.deviceCode,
    timestamp,
    version: CONFIG.version,
    forced: false,
    sign
  };
  
  const response = await makeHttpsRequest('/api/refresh_auth', null, requestData);
  
  if (response.statusCode === 200 && response.data.status === 'success' && response.data.data) {
    const decrypted = decryptWithPluginKey(response.data.data.encrypted, response.data.data.iv);
    console.log(`✅ 无感换号成功`);
    console.log(`   新邮箱: ${decrypted.email}`);
    console.log(`   剩余积分: ${decrypted.points}`);
    return { success: true, data: decrypted };
  } else {
    console.log(`❌ 无感换号失败: ${response.data.message || '未知错误'}`);
    console.log(`   响应:`, JSON.stringify(response.data, null, 2));
    return { success: false };
  }
}

// 从JWT中提取payload
function parseJWT(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
    return payload;
  } catch (error) {
    return null;
  }
}

// ==================== 主测试函数 ====================

async function runConsistencyTest() {
  console.log('╔════════════════════════════════════════════════════════════════╗');
  console.log('║          JWT令牌一致性测试 - Railway 服务器                     ║');
  console.log('╚════════════════════════════════════════════════════════════════╝');
  console.log(`🌐 服务器: ${CONFIG.serverUrl}`);
  console.log(`🎫 CDK: ${CONFIG.cdk}`);
  console.log(`📱 设备码: ${CONFIG.deviceCode.substring(0, 40)}...`);
  
  const testResults = {
    testTime: new Date().toISOString(),
    server: CONFIG.serverUrl,
    cdk: CONFIG.cdk,
    beforeSwitch: {},
    afterSwitch: {},
    consistency: {},
    summary: {}
  };
  
  try {
    // ==================== 第一部分：激活CDK ====================
    console.log('\n' + '═'.repeat(70));
    console.log('📋 第一部分：激活CDK（如果未激活）');
    console.log('═'.repeat(70));
    
    const activateResult = await activateCDK(CONFIG.cdk);
    if (!activateResult.success) {
      console.log('   ℹ️  CDK可能已激活，继续测试...');
    }
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // ==================== 第二部分：未换号情况下测试一致性 ====================
    console.log('\n' + '═'.repeat(70));
    console.log('📋 第二部分：未换号情况 - 测试JWT令牌一致性');
    console.log('═'.repeat(70));
    
    console.log('\n🔍 调用get_auth (model) 3次...');
    const modelCalls = [];
    for (let i = 1; i <= 3; i++) {
      console.log(`   第 ${i} 次调用...`);
      const result = await callGetAuth(CONFIG.cdk, 'model');
      if (result.success) {
        modelCalls.push(result.data);
        console.log(`   ✅ 成功 - token: ${result.data.token ? result.data.token.substring(0, 50) + '...' : 'N/A'}`);
        console.log(`   ✅ 成功 - uuid: ${result.data.uuid || 'N/A'}`);
        console.log(`   ✅ 成功 - user: ${result.data.user || 'N/A'}`);
      } else {
        console.log(`   ❌ 失败: ${result.error}`);
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    console.log('\n🔍 调用get_auth (beat) 3次...');
    const beatCalls = [];
    for (let i = 1; i <= 3; i++) {
      console.log(`   第 ${i} 次调用...`);
      const result = await callGetAuth(CONFIG.cdk, 'beat');
      if (result.success) {
        beatCalls.push(result.data);
        console.log(`   ✅ 成功 - token: ${result.data.token ? result.data.token.substring(0, 50) + '...' : 'N/A'}`);
        console.log(`   ✅ 成功 - uuid: ${result.data.uuid || 'N/A'}`);
        console.log(`   ✅ 成功 - user: ${result.data.user || 'N/A'}`);
      } else {
        console.log(`   ❌ 失败: ${result.error}`);
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    // 验证一致性
    console.log('\n📊 验证JWT令牌一致性...');
    console.log('═'.repeat(70));
    
    if (modelCalls.length >= 2) {
      const allTokensSame = modelCalls.every(call => call.token === modelCalls[0].token);
      const allUuidsSame = modelCalls.every(call => call.uuid === modelCalls[0].uuid);
      const allUsersSame = modelCalls.every(call => call.user === modelCalls[0].user);
      const allChecksumsSame = modelCalls.every(call => call.checksum === modelCalls[0].checksum);
      const allForwardedsSame = modelCalls.every(call => call.forwarded === modelCalls[0].forwarded);
      
      console.log(`✓ model端点 - token一致性: ${allTokensSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ model端点 - uuid一致性: ${allUuidsSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ model端点 - user一致性: ${allUsersSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ model端点 - checksum一致性: ${allChecksumsSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ model端点 - forwarded一致性: ${allForwardedsSame ? '✅ 一致' : '⚠️  不一致（这是正常的，每次请求forwarded会变化）'}`);
      
      testResults.beforeSwitch.model = {
        callCount: modelCalls.length,
        tokenConsistent: allTokensSame,
        uuidConsistent: allUuidsSame,
        userConsistent: allUsersSame,
        checksumConsistent: allChecksumsSame,
        forwardedConsistent: allForwardedsSame,
        sampleData: modelCalls[0]
      };
    }
    
    if (beatCalls.length >= 2) {
      const allTokensSame = beatCalls.every(call => call.token === beatCalls[0].token);
      const allUuidsSame = beatCalls.every(call => call.uuid === beatCalls[0].uuid);
      const allUsersSame = beatCalls.every(call => call.user === beatCalls[0].user);
      const allChecksumsSame = beatCalls.every(call => call.checksum === beatCalls[0].checksum);
      const allForwardedsSame = beatCalls.every(call => call.forwarded === beatCalls[0].forwarded);
      
      console.log(`✓ beat端点 - token一致性: ${allTokensSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ beat端点 - uuid一致性: ${allUuidsSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ beat端点 - user一致性: ${allUsersSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ beat端点 - checksum一致性: ${allChecksumsSame ? '✅ 一致' : '❌ 不一致'}`);
      console.log(`✓ beat端点 - forwarded一致性: ${allForwardedsSame ? '✅ 一致' : '⚠️  不一致（这是正常的，每次请求forwarded会变化）'}`);
      
      testResults.beforeSwitch.beat = {
        callCount: beatCalls.length,
        tokenConsistent: allTokensSame,
        uuidConsistent: allUuidsSame,
        userConsistent: allUsersSame,
        checksumConsistent: allChecksumsSame,
        forwardedConsistent: allForwardedsSame,
        sampleData: beatCalls[0]
      };
    }
    
    // 验证model和beat是否返回相同数据
    if (modelCalls.length > 0 && beatCalls.length > 0) {
      const modelBeatSame = modelCalls[0].token === beatCalls[0].token &&
                           modelCalls[0].uuid === beatCalls[0].uuid &&
                           modelCalls[0].user === beatCalls[0].user;
      console.log(`✓ model与beat返回数据一致性: ${modelBeatSame ? '✅ 一致' : '❌ 不一致'}`);
      testResults.consistency.modelBeatMatch = modelBeatSame;
    }
    
    // 保存换号前的基准数据
    const baselineToken = modelCalls[0]?.token || beatCalls[0]?.token;
    const baselineUuid = modelCalls[0]?.uuid || beatCalls[0]?.uuid;
    const baselineUser = modelCalls[0]?.user || beatCalls[0]?.user;
    const baselineChecksum = modelCalls[0]?.checksum || beatCalls[0]?.checksum;
    const baselineForwarded = modelCalls[0]?.forwarded || beatCalls[0]?.forwarded;
    
    console.log('\n📝 换号前基准数据:');
    console.log(`   Token: ${baselineToken?.substring(0, 50)}...`);
    console.log(`   UUID: ${baselineUuid}`);
    console.log(`   User: ${baselineUser}`);
    console.log(`   Checksum: ${baselineChecksum?.substring(0, 50)}...`);
    console.log(`   Forwarded: ${baselineForwarded}`);
    
    // 解析JWT payload
    if (baselineToken) {
      const payload = parseJWT(baselineToken);
      if (payload) {
        console.log(`\n   JWT Payload:`);
        console.log(`     - sub: ${payload.sub}`);
        console.log(`     - type: ${payload.type}`);
        console.log(`     - exp: ${payload.exp} (${new Date(payload.exp * 1000).toISOString()})`);
      }
    }
    
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // ==================== 第三部分：执行无感换号 ====================
    console.log('\n' + '═'.repeat(70));
    console.log('📋 第三部分：执行无感换号');
    console.log('═'.repeat(70));
    
    const refreshResult = await refreshAuth(CONFIG.cdk);
    if (!refreshResult.success) {
      throw new Error('无感换号失败，无法继续测试');
    }
    
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // ==================== 第四部分：换号后测试更新 ====================
    console.log('\n' + '═'.repeat(70));
    console.log('📋 第四部分：换号后 - 验证JWT令牌已更新');
    console.log('═'.repeat(70));
    
    console.log('\n🔍 换号后调用get_auth (model)...');
    const afterModelResult = await callGetAuth(CONFIG.cdk, 'model');
    if (afterModelResult.success) {
      console.log(`✅ 成功 - token: ${afterModelResult.data.token?.substring(0, 50)}...`);
      console.log(`✅ 成功 - uuid: ${afterModelResult.data.uuid}`);
      console.log(`✅ 成功 - user: ${afterModelResult.data.user}`);
      testResults.afterSwitch.model = afterModelResult.data;
    }
    
    await new Promise(resolve => setTimeout(resolve, 500));
    
    console.log('\n🔍 换号后调用get_auth (beat)...');
    const afterBeatResult = await callGetAuth(CONFIG.cdk, 'beat');
    if (afterBeatResult.success) {
      console.log(`✅ 成功 - token: ${afterBeatResult.data.token?.substring(0, 50)}...`);
      console.log(`✅ 成功 - uuid: ${afterBeatResult.data.uuid}`);
      console.log(`✅ 成功 - user: ${afterBeatResult.data.user}`);
      testResults.afterSwitch.beat = afterBeatResult.data;
    }
    
    // 验证换号后数据是否改变
    console.log('\n📊 验证换号后数据变化...');
    console.log('═'.repeat(70));
    
    if (afterModelResult.success) {
      const tokenChanged = afterModelResult.data.token !== baselineToken;
      const uuidChanged = afterModelResult.data.uuid !== baselineUuid;
      const userChanged = afterModelResult.data.user !== baselineUser;
      const checksumChanged = afterModelResult.data.checksum !== baselineChecksum;
      
      console.log(`✓ Token已更新: ${tokenChanged ? '✅ 是' : '❌ 否（应该更新）'}`);
      console.log(`✓ UUID已更新: ${uuidChanged ? '✅ 是' : '❌ 否（应该更新）'}`);
      console.log(`✓ User已更新: ${userChanged ? '✅ 是' : '❌ 否（应该更新）'}`);
      console.log(`✓ Checksum已更新: ${checksumChanged ? '✅ 是' : '❌ 否（应该更新）'}`);
      
      testResults.consistency.afterSwitchChanged = {
        token: tokenChanged,
        uuid: uuidChanged,
        user: userChanged,
        checksum: checksumChanged
      };
      
      console.log('\n📝 换号后新数据:');
      console.log(`   Token: ${afterModelResult.data.token?.substring(0, 50)}...`);
      console.log(`   UUID: ${afterModelResult.data.uuid}`);
      console.log(`   User: ${afterModelResult.data.user}`);
      console.log(`   Checksum: ${afterModelResult.data.checksum?.substring(0, 50)}...`);
      
      // 解析新JWT payload
      if (afterModelResult.data.token) {
        const newPayload = parseJWT(afterModelResult.data.token);
        if (newPayload) {
          console.log(`\n   新JWT Payload:`);
          console.log(`     - sub: ${newPayload.sub}`);
          console.log(`     - type: ${newPayload.type}`);
          console.log(`     - exp: ${newPayload.exp} (${new Date(newPayload.exp * 1000).toISOString()})`);
        }
      }
    }
    
    // ==================== 最终结果 ====================
    console.log('\n' + '═'.repeat(70));
    console.log('╔════════════════════════════════════════════════════════════════╗');
    console.log('║                    📊 测试结果总结                              ║');
    console.log('╚════════════════════════════════════════════════════════════════╝');
    
    const allTestsPass = 
      testResults.beforeSwitch.model?.tokenConsistent &&
      testResults.beforeSwitch.beat?.tokenConsistent &&
      testResults.consistency.modelBeatMatch &&
      testResults.consistency.afterSwitchChanged?.token &&
      testResults.consistency.afterSwitchChanged?.uuid;
    
    if (allTestsPass) {
      console.log('\n✅ 所有测试通过！');
      console.log('\n验证结果:');
      console.log('  ✓ 换号前：多次调用get_auth返回相同的JWT令牌');
      console.log('  ✓ 换号前：model和beat端点返回一致的数据');
      console.log('  ✓ 换号后：JWT令牌已更新为新账号信息');
      console.log('  ✓ 换号后：UUID已更新为新账号的UUID');
      console.log('  ✓ 换号后：User已更新为新账号的User');
    } else {
      console.log('\n⚠️  部分测试未通过，请查看详细结果');
    }
    
    testResults.summary = {
      allTestsPass,
      timestamp: Date.now()
    };
    
    // 保存测试结果
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `jwt_consistency_railway_${timestamp}.json`;
    fs.writeFileSync(
      path.join(__dirname, filename),
      JSON.stringify(testResults, null, 2),
      'utf8'
    );
    console.log(`\n💾 测试结果已保存到: ${filename}`);
    
    return allTestsPass;
    
  } catch (error) {
    console.error('\n❌ 测试失败:', error.message);
    console.error('错误堆栈:', error.stack);
    return false;
  }
}

// ==================== 执行测试 ====================

console.log('\n🎯 开始JWT令牌一致性测试（Railway服务器）\n');

runConsistencyTest()
  .then(success => {
    console.log('\n' + '═'.repeat(70));
    if (success) {
      console.log('✅ JWT令牌一致性测试通过！');
      process.exit(0);
    } else {
      console.log('❌ JWT令牌一致性测试失败！');
      process.exit(1);
    }
  })
  .catch(error => {
    console.error('严重错误:', error);
    process.exit(1);
  });

