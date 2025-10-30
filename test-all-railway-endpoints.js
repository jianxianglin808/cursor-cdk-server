// Railway 服务器所有端点测试
// 服务器: https://nity-server-production.up.railway.app/
// CDK: WEEKPRO-BF71-ABE5-8036

const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const path = require('path');

// ==================== 配置区 ====================
const CONFIG = {
  // Railway 服务器配置
  serverUrl: 'https://nity-server-production.up.railway.app',
  host: 'nity-server-production.up.railway.app',
  
  // 加密密钥
  pluginKeys: {
    hmacKey: 'Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1',  // 插件端密钥（HTTPS端点）
    aesKey: 'zj2F9#aU3$vE5nX3@qR7tY4wF2*hA1cR'
  },
  
  mainKeys: {
    hmacKey: 'dK5#jM9!sP3$rT6nX2@wQ4zV7%yB8*LpN1',  // main.js密钥（HTTP端点）
    aesKey: 'pL8mX3@qR$vN6#kZ9sD2%wO7*YtF4eG1jH'
  },
  
  // 测试数据
  testData: {
    cdk: "WEEKPRO-BF71-ABE5-8036",
    version: "1.7.54",
    device_code: "CI_" + crypto.randomBytes(32).toString('hex'),  // 64位十六进制
    author_id: null  // 激活后获取
  }
};

// ==================== 工具函数 ====================

function generateSignature(data, hmacKey) {
  return crypto
    .createHmac('sha256', hmacKey)
    .update(data, 'utf8')
    .digest('hex');
}

function encryptAES(text, aesKey) {
  const keyHash = crypto.createHash('sha256').update(aesKey, 'utf8').digest();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', keyHash, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return {
    iv: iv.toString('hex'),
    encryptedData: encrypted
  };
}

function decryptAES(encryptedData, iv, aesKey) {
  try {
    // 使用UTF-8字符串直接作为密钥（不做SHA-256哈希）
    const keyBuffer = Buffer.from(aesKey, 'utf8');
    const ivBuffer = Buffer.from(iv, 'base64');  // 注意：IV是base64编码
    const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, ivBuffer);
    let decrypted = decipher.update(encryptedData, 'base64', 'utf8');  // 加密数据也是base64
    decrypted += decipher.final('utf8');
    return JSON.parse(decrypted);
  } catch (error) {
    console.error('   ❌ 解密失败:', error.message);
    return null;
  }
}

function makeHttpsRequest(endpoint, data, method = 'POST') {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    
    const options = {
      hostname: CONFIG.host,
      port: 443,
      path: endpoint,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      rejectUnauthorized: false  // 接受自签名证书
    };
    
    const req = https.request(options, (res) => {
      let responseData = '';
      
      res.on('data', (chunk) => {
        responseData += chunk;
      });
      
      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          resolve({
            statusCode: res.statusCode,
            data: parsed
          });
        } catch (error) {
          resolve({
            statusCode: res.statusCode,
            data: responseData
          });
        }
      });
    });
    
    req.on('error', (error) => {
      reject(error);
    });
    
    req.write(postData);
    req.end();
  });
}

// ==================== 测试函数 ====================

// 1. 测试 activate 端点
async function testActivate() {
  console.log('\n📝 测试 1: activate - CDK激活');
  console.log('   端点: /api/activate');
  
  try {
    const timestamp = Date.now();
    const { cdk, version, device_code } = CONFIG.testData;
    const author_id = "test_" + Math.floor(Math.random() * 1000000000);
    CONFIG.testData.author_id = author_id;
    
    const signString = cdk + version + timestamp + author_id;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      version,
      timestamp,
      author_id,
      device_code,
      sign: signature
    };
    
    console.log(`   CDK: ${cdk}`);
    console.log(`   Author ID: ${author_id}`);
    
    const response = await makeHttpsRequest('/api/activate', requestData);
    
    // 检查响应数据结构
    if (response.data && response.data.data && response.data.data.encrypted) {
      const decrypted = decryptAES(response.data.data.encrypted, response.data.data.iv, CONFIG.pluginKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 激活成功');
        console.log(`   JWT: ${decrypted.jwt.substring(0, 50)}...`);
        return { success: true, jwt: decrypted.jwt, authorId: author_id };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 2. 测试 get_auth 端点
async function testGetAuth() {
  console.log('\n📝 测试 2: get_auth - AI对话授权');
  console.log('   端点: /api/get_auth');
  
  try {
    const timestamp = Date.now();
    const { cdk } = CONFIG.testData;
    const action = "model";
    
    const signString = cdk + timestamp + action;
    const signature = generateSignature(signString, CONFIG.mainKeys.hmacKey);
    
    const requestData = {
      cdk,
      timestamp,
      action,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_auth', requestData);
    
    if (response.statusCode === 200 && response.data.iv && response.data.encryptedData) {
      const decrypted = decryptAES(response.data.encryptedData, response.data.iv, CONFIG.mainKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 获取授权成功');
        console.log(`   Access Token: ${decrypted.access_token ? decrypted.access_token.substring(0, 40) + '...' : 'N/A'}`);
        return { success: true, data: decrypted };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 3. 测试 get_points 端点
async function testGetPoints() {
  console.log('\n📝 测试 3: get_points - 积分查询');
  console.log('   端点: /api/get_points');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    
    const signString = String(timestamp);
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      device_code,
      timestamp,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_points', requestData);
    
    if (response.statusCode === 200 && response.data.iv && response.data.encryptedData) {
      const decrypted = decryptAES(response.data.encryptedData, response.data.iv, CONFIG.pluginKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 查询成功');
        console.log(`   积分: ${decrypted.points}`);
        console.log(`   总积分: ${decrypted.initial_points}`);
        return { success: true, data: decrypted };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 4. 测试 get_settings 端点
async function testGetSettings() {
  console.log('\n📝 测试 4: get_settings - 系统设置');
  console.log('   端点: /api/get_settings');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    
    const signString = cdk + timestamp + device_code;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      timestamp,
      device_code,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_settings', requestData);
    
    if (response.statusCode === 200 && response.data.iv && response.data.encryptedData) {
      const decrypted = decryptAES(response.data.encryptedData, response.data.iv, CONFIG.pluginKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 获取设置成功');
        console.log(`   免魔法: ${decrypted.magic_free_enabled ? '✅' : '❌'}`);
        return { success: true, data: decrypted };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 5. 测试 get_max_config 端点
async function testGetMaxConfig() {
  console.log('\n📝 测试 5: get_max_config - CursorMax配置');
  console.log('   端点: /api/get_max_config');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code, version } = CONFIG.testData;
    
    const signString = cdk + device_code + timestamp + version;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      device_code,
      timestamp,
      version,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_max_config', requestData);
    
    if (response.statusCode === 200) {
      console.log('   ✅ 通过 - 获取配置成功');
      console.log('   响应:', JSON.stringify(response.data).substring(0, 100) + '...');
      return { success: true, data: response.data };
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 6. 测试 refresh_auth 端点
async function testRefreshAuth() {
  console.log('\n📝 测试 6: refresh_auth - 无感换号');
  console.log('   端点: /api/refresh_auth');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    
    const signString = cdk + timestamp + device_code;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      timestamp,
      device_code,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/refresh_auth', requestData);
    
    if (response.statusCode === 200 && response.data.iv && response.data.encryptedData) {
      const decrypted = decryptAES(response.data.encryptedData, response.data.iv, CONFIG.pluginKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 换号成功');
        console.log(`   新邮箱: ${decrypted.email || 'N/A'}`);
        return { success: true, data: decrypted };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 7. 测试 toggle_magic_free_mode 端点
async function testToggleMagicFree() {
  console.log('\n📝 测试 7: toggle_magic_free_mode - 免魔法切换');
  console.log('   端点: /api/toggle_magic_free_mode');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    
    const signString = cdk + timestamp + device_code;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      timestamp,
      device_code,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/toggle_magic_free_mode', requestData);
    
    if (response.statusCode === 200 && response.data.iv && response.data.encryptedData) {
      const decrypted = decryptAES(response.data.encryptedData, response.data.iv, CONFIG.pluginKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 切换成功');
        console.log(`   免魔法状态: ${decrypted.magic_free_enabled ? '✅ 开启' : '❌ 关闭'}`);
        return { success: true, data: decrypted };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 8. 测试 unbind_device 端点
async function testUnbindDevice() {
  console.log('\n📝 测试 8: unbind_device - 解绑设备');
  console.log('   端点: /api/unbind_device');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    
    const signString = cdk + timestamp + device_code;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      timestamp,
      device_code,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/unbind_device', requestData);
    
    if (response.statusCode === 200 && response.data.iv && response.data.encryptedData) {
      const decrypted = decryptAES(response.data.encryptedData, response.data.iv, CONFIG.pluginKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 解绑成功');
        return { success: true, data: decrypted };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 9. 测试 get_code 端点
async function testGetCode() {
  console.log('\n📝 测试 9: get_code - 重置插件');
  console.log('   端点: /api/get_code');
  
  try {
    const timestamp = Date.now();
    const { cdk, version, device_code } = CONFIG.testData;
    
    const signString = cdk + version + timestamp + device_code;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      version,
      timestamp,
      device_code,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_code', requestData);
    
    if (response.statusCode === 200) {
      console.log('   ✅ 通过 - 获取代码成功');
      console.log('   响应类型:', typeof response.data);
      return { success: true, data: response.data };
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// 10. 测试 get_restore_code 端点
async function testGetRestoreCode() {
  console.log('\n📝 测试 10: get_restore_code - 停用插件');
  console.log('   端点: /api/get_restore_code');
  
  try {
    const timestamp = Date.now();
    const { cdk, version, device_code } = CONFIG.testData;
    
    const signString = cdk + version + timestamp + device_code;
    const signature = generateSignature(signString, CONFIG.pluginKeys.hmacKey);
    
    const requestData = {
      cdk,
      version,
      timestamp,
      device_code,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_restore_code', requestData);
    
    if (response.statusCode === 200 && response.data.iv && response.data.encryptedData) {
      const decrypted = decryptAES(response.data.encryptedData, response.data.iv, CONFIG.pluginKeys.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 获取停用代码成功');
        return { success: true, data: decrypted };
      } else {
        console.log('   ⚠️  响应:', decrypted);
        return { success: false, data: decrypted };
      }
    } else {
      console.log(`   ❌ 失败 (${response.statusCode}):`, response.data);
      return { success: false, error: response.data };
    }
  } catch (error) {
    console.log('   ❌ 错误:', error.message);
    return { success: false, error: error.message };
  }
}

// ==================== 主测试流程 ====================

async function runAllTests() {
  console.log('\n🚀 Railway 服务器端点测试');
  console.log('='.repeat(80));
  console.log(`🌐 服务器: ${CONFIG.serverUrl}`);
  console.log(`🎫 CDK: ${CONFIG.testData.cdk}`);
  console.log(`📦 版本: ${CONFIG.testData.version}`);
  console.log('='.repeat(80));
  
  const results = {
    total: 10,
    passed: 0,
    failed: 0,
    tests: []
  };
  
  // 按顺序执行测试
  const tests = [
    { name: 'activate', fn: testActivate },
    { name: 'get_auth', fn: testGetAuth },
    { name: 'get_points', fn: testGetPoints },
    { name: 'get_settings', fn: testGetSettings },
    { name: 'get_max_config', fn: testGetMaxConfig },
    { name: 'refresh_auth', fn: testRefreshAuth },
    { name: 'toggle_magic_free_mode', fn: testToggleMagicFree },
    { name: 'unbind_device', fn: testUnbindDevice },
    { name: 'get_code', fn: testGetCode },
    { name: 'get_restore_code', fn: testGetRestoreCode }
  ];
  
  for (const test of tests) {
    const result = await test.fn();
    results.tests.push({
      name: test.name,
      ...result
    });
    
    if (result.success) {
      results.passed++;
    } else {
      results.failed++;
    }
    
    // 延迟，避免请求过快
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  // 输出总结
  console.log('\n' + '='.repeat(80));
  console.log('\n📊 测试结果汇总:');
  console.log(`   总测试数: ${results.total}`);
  console.log(`   ✅ 通过: ${results.passed}`);
  console.log(`   ❌ 失败: ${results.failed}`);
  console.log(`   成功率: ${((results.passed / results.total) * 100).toFixed(1)}%`);
  
  console.log('\n📋 详细结果:');
  results.tests.forEach((test, index) => {
    console.log(`   ${index + 1}. ${test.name.padEnd(25)} ${test.success ? '✅ 通过' : '❌ 失败'}`);
  });
  
  console.log('\n' + '='.repeat(80));
  
  if (results.passed === results.total) {
    console.log('\n🎉 所有测试通过！Railway 服务器运行正常。\n');
  } else {
    console.log('\n⚠️  部分测试失败，请检查服务器日志或数据库。\n');
  }
  
  // 保存测试报告
  const reportFile = path.join(__dirname, `railway_test_report_${Date.now()}.json`);
  fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
  console.log(`📄 测试报告已保存: ${reportFile}\n`);
}

// 运行测试
runAllTests().catch(console.error);

