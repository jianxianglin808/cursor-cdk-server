// 测试 Railway 服务器的 get_auth 端点
// 这是获取 AI 对话授权的核心端点

const crypto = require('crypto');
const https = require('https');

const CONFIG = {
  serverUrl: 'https://nity-server-production.up.railway.app',
  host: 'nity-server-production.up.railway.app',
  
  // get_auth 使用 main.js 的密钥（不是插件密钥）
  mainKeys: {
    hmacKey: 'dK5#jM9!sP3$rT6nX2@wQ4zV7%yB8*LpN1',
    aesKey: 'pL8mX3@qR$vN6#kZ9sD2%wO7*YtF4eG1jH'
  },
  
  cdk: "DAYPRO-FC30-5A10-5488"
};

function generateSignature(data, hmacKey) {
  return crypto.createHmac('sha256', hmacKey).update(data, 'utf8').digest('hex');
}

function decryptAES(encryptedData, iv, aesKey) {
  try {
    // ⚠️ get_auth 使用 SHA-256 摘要处理 AES 密钥
    const keyDigest = crypto.createHash('sha256')
      .update(Buffer.from(aesKey, 'utf8'))
      .digest();
    
    const ivBuffer = Buffer.from(iv, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-cbc', keyDigest, ivBuffer);
    let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return JSON.parse(decrypted);
  } catch (error) {
    console.error('❌ 解密失败:', error.message);
    return null;
  }
}

function makeHttpsRequest(endpoint, urlParams, data, method = 'POST') {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    const fullPath = urlParams ? `${endpoint}?${urlParams}` : endpoint;
    
    const options = {
      hostname: CONFIG.host,
      port: 443,
      path: fullPath,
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

async function testGetAuthModel() {
  console.log('\n📝 测试 get_auth - AI对话授权 (action=model)');
  console.log('   端点: /api/get_auth');
  console.log('   这是获取 Cursor AI 对话权限的核心端点\n');
  
  try {
    const timestamp = Date.now();
    const action = "model";
    
    // ⚠️ 签名规则: cdk + timestamp (不包括 action)
    const signString = CONFIG.cdk + timestamp;
    const signature = generateSignature(signString, CONFIG.mainKeys.hmacKey);
    
    console.log('请求参数:');
    console.log(`   CDK: ${CONFIG.cdk}`);
    console.log(`   Action: ${action}`);
    console.log(`   Timestamp: ${timestamp}`);
    console.log(`   URL参数 t: ${timestamp + 1}`);
    console.log(`   签名字符串: ${signString}`);
    console.log(`   签名: ${signature}\n`);
    
    // POST Body
    const requestData = {
      cdk: CONFIG.cdk,
      timestamp: timestamp,
      sign: signature
    };
    
    // URL 参数
    const urlParams = `action=${action}&t=${timestamp + 1}`;
    
    const response = await makeHttpsRequest('/api/get_auth', urlParams, requestData);
    
    console.log(`响应状态码: ${response.statusCode}\n`);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      console.log('✅ 收到加密响应，正在解密...\n');
      
      const decrypted = decryptAES(
        response.data.data.encrypted,
        response.data.data.iv,
        CONFIG.mainKeys.aesKey
      );
      
      if (decrypted) {
        console.log('✅ 解密成功！\n');
        console.log('解密后的数据:');
        console.log('='.repeat(80));
        console.log(JSON.stringify(decrypted, null, 2));
        console.log('='.repeat(80));
        
        if (decrypted.token) {
          console.log('\n🎉 get_auth (model) 测试成功！');
          console.log(`   Token: ${decrypted.token.substring(0, 50)}...`);
          console.log(`   Token 长度: ${decrypted.token.length}`);
          console.log(`   User: ${decrypted.user}`);
          console.log(`   UUID: ${decrypted.uuid}`);
          return true;
        }
      }
    } else {
      console.log('❌ 响应格式不正确:');
      console.log(JSON.stringify(response.data, null, 2));
    }
    
    return false;
    
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    return false;
  }
}

async function testGetAuthBeat() {
  console.log('\n📝 测试 get_auth - 心跳检测 (action=beat)');
  console.log('   端点: /api/get_auth');
  console.log('   这是保持会话活跃的心跳端点\n');
  
  try {
    const timestamp = Date.now();
    const action = "beat";
    
    // ⚠️ 签名规则: cdk + timestamp (不包括 action)
    const signString = CONFIG.cdk + timestamp;
    const signature = generateSignature(signString, CONFIG.mainKeys.hmacKey);
    
    console.log('请求参数:');
    console.log(`   CDK: ${CONFIG.cdk}`);
    console.log(`   Action: ${action}`);
    console.log(`   Timestamp: ${timestamp}`);
    console.log(`   URL参数 t: ${timestamp + 1}`);
    console.log(`   签名: ${signature}\n`);
    
    // POST Body
    const requestData = {
      cdk: CONFIG.cdk,
      timestamp: timestamp,
      sign: signature
    };
    
    // URL 参数
    const urlParams = `action=${action}&t=${timestamp + 1}`;
    
    const response = await makeHttpsRequest('/api/get_auth', urlParams, requestData);
    
    console.log(`响应状态码: ${response.statusCode}\n`);
    
    if (response.data && response.data.data && response.data.data.encrypted) {
      console.log('✅ 收到加密响应，正在解密...\n');
      
      const decrypted = decryptAES(
        response.data.data.encrypted,
        response.data.data.iv,
        CONFIG.mainKeys.aesKey
      );
      
      if (decrypted) {
        console.log('✅ 解密成功！\n');
        console.log('解密后的数据:');
        console.log('='.repeat(80));
        console.log(JSON.stringify(decrypted, null, 2));
        console.log('='.repeat(80));
        
        console.log('\n🎉 get_auth (beat) 测试成功！');
        return true;
      }
    } else {
      console.log('❌ 响应格式不正确:');
      console.log(JSON.stringify(response.data, null, 2));
    }
    
    return false;
    
  } catch (error) {
    console.error('❌ 测试失败:', error.message);
    return false;
  }
}

async function runTests() {
  console.log('\n🚀 Railway get_auth 端点完整测试');
  console.log('='.repeat(80));
  console.log(`🌐 服务器: ${CONFIG.serverUrl}`);
  console.log(`🎫 CDK: ${CONFIG.cdk}`);
  console.log('='.repeat(80));
  
  // 测试 action=model
  const modelResult = await testGetAuthModel();
  
  // 等待一下
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // 测试 action=beat
  const beatResult = await testGetAuthBeat();
  
  console.log('\n' + '='.repeat(80));
  console.log('📊 测试结果汇总:');
  console.log(`   get_auth (model): ${modelResult ? '✅ 通过' : '❌ 失败'}`);
  console.log(`   get_auth (beat):  ${beatResult ? '✅ 通过' : '❌ 失败'}`);
  console.log('='.repeat(80));
  
  if (modelResult && beatResult) {
    console.log('\n🎉 所有测试通过！get_auth 端点工作正常！\n');
  } else {
    console.log('\n⚠️  部分测试失败，请检查配置。\n');
  }
}

runTests();

