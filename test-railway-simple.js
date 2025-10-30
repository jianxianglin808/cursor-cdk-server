// 简化版 Railway 测试 - 测试 activate 端点
const crypto = require('crypto');
const https = require('https');

const CONFIG = {
  host: 'nity-server-production.up.railway.app',
  hmacKey: 'Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1',
  aesKey: 'zj2F9#aU3$vE5nX3@qR7tY4wF2*hA1cR',
  cdk: "WEEKPRO-BF71-ABE5-8036",
  version: "1.7.54"
};

function generateSignature(data, hmacKey) {
  return crypto.createHmac('sha256', hmacKey).update(data, 'utf8').digest('hex');
}

function decryptAES(encryptedData, iv, aesKey) {
  try {
    // 使用UTF-8字符串直接作为密钥（不做SHA-256哈希）
    const keyBuffer = Buffer.from(aesKey, 'utf8');
    const ivBuffer = Buffer.from(iv, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuffer, ivBuffer);
    let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return JSON.parse(decrypted);
  } catch (error) {
    console.error('解密失败:', error.message);
    return null;
  }
}

function makeHttpsRequest(path, data) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    
    const options = {
      hostname: CONFIG.host,
      port: 443,
      path: path,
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

async function testActivate() {
  console.log('\n🧪 测试 activate 端点\n');
  console.log('配置:');
  console.log(`  服务器: ${CONFIG.host}`);
  console.log(`  CDK: ${CONFIG.cdk}`);
  console.log(`  版本: ${CONFIG.version}\n`);
  
  const timestamp = Date.now();
  const author_id = "test_" + Math.floor(Math.random() * 1000000000);
  const device_code = "CI_test_device_" + timestamp;
  
  const signString = CONFIG.cdk + CONFIG.version + timestamp + author_id;
  const signature = generateSignature(signString, CONFIG.hmacKey);
  
  console.log('请求数据:');
  console.log(`  CDK: ${CONFIG.cdk}`);
  console.log(`  版本: ${CONFIG.version}`);
  console.log(`  时间戳: ${timestamp}`);
  console.log(`  Author ID: ${author_id}`);
  console.log(`  Device Code: ${device_code}`);
  console.log(`  签名字符串: ${signString}`);
  console.log(`  签名: ${signature}\n`);
  
  const requestData = {
    cdk: CONFIG.cdk,
    version: CONFIG.version,
    timestamp: timestamp,
    author_id: author_id,
    device_code: device_code,
    sign: signature
  };
  
  try {
    const response = await makeHttpsRequest('/api/activate', requestData);
    
    console.log('响应:');
    console.log(`  状态码: ${response.statusCode}`);
    console.log(`  响应数据:`, JSON.stringify(response.data, null, 2));
    
    // 检查是否返回了加密数据
    if (response.data && response.data.data && response.data.data.encrypted) {
      console.log('\n尝试解密响应...');
      const decrypted = decryptAES(
        response.data.data.encrypted,
        response.data.data.iv,
        CONFIG.aesKey
      );
      
      if (decrypted) {
        console.log('\n✅ 解密成功!');
        console.log('解密后的数据:');
        console.log(JSON.stringify(decrypted, null, 2));
        
        if (decrypted.status === 'success') {
          console.log('\n🎉 activate 端点测试成功!');
          if (decrypted.jwt) {
            console.log(`\nJWT: ${decrypted.jwt.substring(0, 50)}...`);
          }
          return true;
        }
      }
    }
    
    return false;
  } catch (error) {
    console.error('\n❌ 测试失败:', error.message);
    return false;
  }
}

testActivate();

