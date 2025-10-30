// 测试 Railway 管理后台 API
const https = require('https');

const CONFIG = {
  serverUrl: 'https://nity-server-production.up.railway.app',
  host: 'nity-server-production.up.railway.app',
  adminPassword: '199411.lin'  // 从 admin.js 第14行获取的管理员密码
};

function makeRequest(path, method = 'GET', data = null, token = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: CONFIG.host,
      port: 443,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
      rejectUnauthorized: false
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    if (data && method !== 'GET') {
      const postData = JSON.stringify(data);
      options.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = https.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => { responseData += chunk; });
      res.on('end', () => {
        try {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            data: JSON.parse(responseData)
          });
        } catch (error) {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            data: responseData
          });
        }
      });
    });

    req.on('error', reject);

    if (data && method !== 'GET') {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

async function testAdminAPI() {
  console.log('🚀 测试 Railway 管理后台 API');
  console.log('='.repeat(70));
  console.log(`服务器: ${CONFIG.serverUrl}`);
  console.log('='.repeat(70));

  try {
    // 步骤 1: 登录获取 token
    console.log('\n📝 步骤 1: 管理员登录');
    const loginResponse = await makeRequest('/admin/api/login', 'POST', {
      password: CONFIG.adminPassword
    });

    console.log(`状态码: ${loginResponse.statusCode}`);
    console.log(`响应:`, JSON.stringify(loginResponse.data, null, 2));

    if (!loginResponse.data.success || !loginResponse.data.token) {
      console.error('❌ 登录失败！');
      return;
    }

    const token = loginResponse.data.token;
    console.log(`✅ 登录成功！Token: ${token.substring(0, 30)}...`);

    // 等待一下
    await new Promise(resolve => setTimeout(resolve, 1000));

    // 步骤 2: 获取账号池
    console.log('\n📝 步骤 2: 获取账号池数据');
    const accountPoolResponse = await makeRequest('/admin/api/account-pool', 'GET', null, token);

    console.log(`状态码: ${accountPoolResponse.statusCode}`);

    if (accountPoolResponse.statusCode === 200) {
      console.log(`✅ 获取成功！`);
      console.log(`账号数量: ${accountPoolResponse.data.count || 0}`);

      if (accountPoolResponse.data.count > 0) {
        console.log('\n前5个账号:');
        const accounts = accountPoolResponse.data.data || [];
        accounts.slice(0, 5).forEach((acc, idx) => {
          console.log(`  ${idx + 1}. ${acc.email} - ${acc.membershipType} - 刷新状态: ${acc.refresh_status || 'N/A'}`);
        });
      } else {
        console.log('⚠️  账号池为空！');
      }
    } else {
      console.log(`❌ 获取失败！`);
      console.log(`响应:`, JSON.stringify(accountPoolResponse.data, null, 2));
    }

    // 步骤 3: 获取统计信息
    console.log('\n📝 步骤 3: 获取统计信息');
    const statsResponse = await makeRequest('/admin/api/stats', 'GET', null, token);

    console.log(`状态码: ${statsResponse.statusCode}`);

    if (statsResponse.statusCode === 200) {
      console.log(`✅ 获取成功！`);
      console.log(`统计信息:`, JSON.stringify(statsResponse.data.data, null, 2));
    } else {
      console.log(`❌ 获取失败！`);
      console.log(`响应:`, JSON.stringify(statsResponse.data, null, 2));
    }

    console.log('\n' + '='.repeat(70));
    console.log('✅ 测试完成！');

  } catch (error) {
    console.error('\n❌ 测试失败:', error.message);
    console.error(error.stack);
  }
}

testAdminAPI();

