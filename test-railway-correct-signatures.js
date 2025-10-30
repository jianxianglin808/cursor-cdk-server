// Railway 服务器完整测试 - 使用正确的签名规则
// CDK: DAYPRO-FC30-5A10-5488

const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const path = require('path');

// ==================== 配置区 ====================
const CONFIG = {
  serverUrl: 'https://nity-server-production.up.railway.app',
  host: 'nity-server-production.up.railway.app',
  
  hmacKey: 'Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1',
  aesKey: 'zj2F9#aU3$vE5nX3@qR7tY4wF2*hA1cR',
  
  testData: {
    cdk: "DAYPRO-FC30-5A10-5488",
    version: "1.7.54",
    device_code: "CI_" + crypto.randomBytes(32).toString('hex'),
    author_id: null  // 激活后获取
  }
};

// ==================== 工具函数 ====================

function generateSignature(data, hmacKey) {
  return crypto.createHmac('sha256', hmacKey).update(data, 'utf8').digest('hex');
}

function decryptAES(encryptedData, iv, aesKey) {
  try {
    const keyBuffer = Buffer.from(aesKey, 'utf8');
    const ivBuffer = Buffer.from(iv, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, ivBuffer);
    let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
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

// ==================== 测试函数 ====================

// 1. 测试 activate 端点
// 签名规则: cdk + version + timestamp + author_id
async function testActivate() {
  console.log('\n📝 测试 1: activate - CDK激活');
  console.log('   端点: /api/activate');
  
  try {
    const timestamp = Date.now();
    const { cdk, version, device_code } = CONFIG.testData;
    const author_id = "test_" + Math.floor(Math.random() * 1000000000);
    CONFIG.testData.author_id = author_id;
    
    const signString = cdk + version + timestamp + author_id;
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString.substring(0, 60)}...`);
    
    const requestData = {
      cdk, version, timestamp, author_id, device_code,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/activate', requestData);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      const decrypted = decryptAES(response.data.data.encrypted, response.data.data.iv, CONFIG.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 激活成功');
        console.log(`   JWT: ${decrypted.jwt ? decrypted.jwt.substring(0, 50) + '...' : 'N/A'}`);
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

// 2. 测试 get_points 端点
// 签名规则: timestamp (只用时间戳)
async function testGetPoints() {
  console.log('\n📝 测试 2: get_points - 积分查询');
  console.log('   端点: /api/get_points');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    
    const signString = String(timestamp);
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString}`);
    
    const requestData = {
      cdk, device_code, timestamp,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_points', requestData);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      const decrypted = decryptAES(response.data.data.encrypted, response.data.data.iv, CONFIG.aesKey);
      
      if (decrypted && decrypted.status === 'success') {
        console.log('   ✅ 通过 - 查询成功');
        console.log(`   积分: ${decrypted.points}`);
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

// 3. 测试 get_settings 端点
// 签名规则: device_code + timestamp + author_id
async function testGetSettings() {
  console.log('\n📝 测试 3: get_settings - 系统设置');
  console.log('   端点: /api/get_settings');
  
  try {
    const timestamp = Date.now();
    const { device_code, author_id } = CONFIG.testData;
    
    if (!author_id) {
      console.log('   ⚠️  需要先激活CDK获取author_id');
      return { success: false, error: 'Need author_id from activation' };
    }
    
    const signString = device_code + timestamp + author_id;
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString.substring(0, 60)}...`);
    
    const requestData = {
      device_code, timestamp, author_id,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/get_settings', requestData);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      const decrypted = decryptAES(response.data.data.encrypted, response.data.data.iv, CONFIG.aesKey);
      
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

// 4. 测试 get_max_config 端点
// 签名规则: cdk + version + timestamp
async function testGetMaxConfig() {
  console.log('\n📝 测试 4: get_max_config - CursorMax配置');
  console.log('   端点: /api/get_max_config');
  
  try {
    const timestamp = Date.now();
    const { cdk, version, device_code } = CONFIG.testData;
    
    const signString = cdk + version + timestamp;
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString}`);
    
    const requestData = {
      cdk, version, timestamp, device_code,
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

// 5. 测试 refresh_auth 端点
// 签名规则: cdk + device_code + version + forced(0或1) + timestamp
async function testRefreshAuth() {
  console.log('\n📝 测试 5: refresh_auth - 无感换号');
  console.log('   端点: /api/refresh_auth');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code, version } = CONFIG.testData;
    const forced = 0;  // 0=正常换号, 1=强制换号
    
    const signString = cdk + device_code + version + forced + timestamp;
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString.substring(0, 60)}...`);
    
    const requestData = {
      cdk, device_code, version, forced, timestamp,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/refresh_auth', requestData);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      const decrypted = decryptAES(response.data.data.encrypted, response.data.data.iv, CONFIG.aesKey);
      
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

// 6. 测试 toggle_magic_free_mode 端点
// 签名规则: cdk + device_code + enabled + timestamp
async function testToggleMagicFree() {
  console.log('\n📝 测试 6: toggle_magic_free_mode - 免魔法切换');
  console.log('   端点: /api/toggle_magic_free_mode');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    const enabled = 1;  // 1=开启, 0=关闭
    
    const signString = cdk + device_code + enabled + timestamp;
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString.substring(0, 60)}...`);
    
    const requestData = {
      cdk, device_code, enabled, timestamp,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/toggle_magic_free_mode', requestData);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      const decrypted = decryptAES(response.data.data.encrypted, response.data.data.iv, CONFIG.aesKey);
      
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

// 7. 测试 unbind_device 端点
// 签名规则: URLSearchParams格式，按字母顺序
async function testUnbindDevice() {
  console.log('\n📝 测试 7: unbind_device - 解绑设备');
  console.log('   端点: /api/unbind_device');
  
  try {
    const timestamp = Date.now();
    const { cdk, device_code } = CONFIG.testData;
    
    const params = { cdk, device_code, timestamp };
    const sortedKeys = Object.keys(params).sort();
    const sortedParams = {};
    sortedKeys.forEach(key => { sortedParams[key] = params[key]; });
    
    const signString = new URLSearchParams(sortedParams).toString();
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString}`);
    
    const requestData = {
      cdk, device_code, timestamp,
      sign: signature
    };
    
    const response = await makeHttpsRequest('/api/unbind_device', requestData);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      const decrypted = decryptAES(response.data.data.encrypted, response.data.data.iv, CONFIG.aesKey);
      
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

// 8. 测试 get_code 端点
// 签名规则: cdk + version + timestamp
async function testGetCode() {
  console.log('\n📝 测试 8: get_code - 重置插件');
  console.log('   端点: /api/get_code');
  
  try {
    const timestamp = Date.now();
    const { cdk, version, device_code } = CONFIG.testData;
    
    const signString = cdk + version + timestamp;
    const signature = generateSignature(signString, CONFIG.hmacKey);
    
    console.log(`   签名字符串: ${signString}`);
    
    const requestData = {
      cdk, version, timestamp, device_code,
      client_hashes: {},  // 获取所有文件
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

// ==================== 主测试流程 ====================

async function runAllTests() {
  console.log('\n🚀 Railway 服务器端点测试（正确签名规则）');
  console.log('='.repeat(80));
  console.log(`🌐 服务器: ${CONFIG.serverUrl}`);
  console.log(`🎫 CDK: ${CONFIG.testData.cdk}`);
  console.log(`📦 版本: ${CONFIG.testData.version}`);
  console.log('='.repeat(80));
  
  const results = {
    total: 8,
    passed: 0,
    failed: 0,
    tests: []
  };
  
  const tests = [
    { name: 'activate', fn: testActivate },
    { name: 'get_points', fn: testGetPoints },
    { name: 'get_settings', fn: testGetSettings },
    { name: 'get_max_config', fn: testGetMaxConfig },
    { name: 'refresh_auth', fn: testRefreshAuth },
    { name: 'toggle_magic_free_mode', fn: testToggleMagicFree },
    { name: 'unbind_device', fn: testUnbindDevice },
    { name: 'get_code', fn: testGetCode }
  ];
  
  for (const test of tests) {
    const result = await test.fn();
    results.tests.push({ name: test.name, ...result });
    
    if (result.success) {
      results.passed++;
    } else {
      results.failed++;
    }
    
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
    console.log('\n⚠️  部分测试失败，请检查服务器日志。\n');
  }
  
  const reportFile = path.join(__dirname, `railway_test_correct_${Date.now()}.json`);
  fs.writeFileSync(reportFile, JSON.stringify(results, null, 2));
  console.log(`📄 测试报告已保存: ${reportFile}\n`);
}

runAllTests().catch(console.error);

