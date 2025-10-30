// 测试 Railway 云端服务器
// 使用方法: node test-railway-server.js

const axios = require('axios');

// Railway 服务器地址（根据实际情况修改）
const RAILWAY_SERVER_URL = process.env.RAILWAY_SERVER_URL || 'https://nity-server-production.up.railway.app';

console.log('\n🧪 Railway 云端服务器测试工具\n');
console.log('='.repeat(80));
console.log(`🌐 服务器地址: ${RAILWAY_SERVER_URL}`);
console.log('='.repeat(80) + '\n');

// 测试用例
const tests = [
  {
    name: '健康检查',
    method: 'GET',
    url: '/',
    expectedStatus: 200
  },
  {
    name: '管理后台访问',
    method: 'GET',
    url: '/admin/',
    expectedStatus: 200
  },
  {
    name: '获取系统设置（无签名）',
    method: 'POST',
    url: '/get_settings',
    data: {
      username: 'test@example.com',
      timestamp: Date.now(),
      device_id: 'test_device',
      signature: 'invalid_signature'
    },
    expectedStatus: [400, 401, 403] // 预期会失败，因为签名无效
  }
];

async function runTests() {
  let passedCount = 0;
  let failedCount = 0;
  const results = [];
  
  for (let i = 0; i < tests.length; i++) {
    const test = tests[i];
    console.log(`\n📝 测试 ${i + 1}/${tests.length}: ${test.name}`);
    console.log(`   ${test.method} ${test.url}`);
    
    try {
      const config = {
        method: test.method,
        url: `${RAILWAY_SERVER_URL}${test.url}`,
        timeout: 10000,
        validateStatus: () => true // 不自动抛出错误
      };
      
      if (test.data) {
        config.data = test.data;
        config.headers = { 'Content-Type': 'application/json' };
      }
      
      const startTime = Date.now();
      const response = await axios(config);
      const duration = Date.now() - startTime;
      
      const expectedStatuses = Array.isArray(test.expectedStatus) 
        ? test.expectedStatus 
        : [test.expectedStatus];
      
      const passed = expectedStatuses.includes(response.status);
      
      if (passed) {
        console.log(`   ✅ 通过 (${response.status}) - ${duration}ms`);
        passedCount++;
      } else {
        console.log(`   ❌ 失败`);
        console.log(`   预期状态码: ${expectedStatuses.join(' 或 ')}`);
        console.log(`   实际状态码: ${response.status}`);
        failedCount++;
      }
      
      results.push({
        test: test.name,
        passed,
        status: response.status,
        duration,
        data: response.data ? JSON.stringify(response.data).substring(0, 100) : null
      });
      
    } catch (error) {
      console.log(`   ❌ 失败: ${error.message}`);
      failedCount++;
      results.push({
        test: test.name,
        passed: false,
        error: error.message
      });
      
      if (error.code === 'ENOTFOUND') {
        console.log('\n⚠️  无法访问服务器，可能原因:');
        console.log('   1. 服务器未部署或未启动');
        console.log('   2. 服务器地址不正确');
        console.log('   3. 网络连接问题');
        break;
      }
    }
  }
  
  // 总结
  console.log('\n' + '='.repeat(80));
  console.log('\n📊 测试结果汇总:\n');
  console.log(`   总测试数: ${tests.length}`);
  console.log(`   ✅ 通过: ${passedCount}`);
  console.log(`   ❌ 失败: ${failedCount}`);
  console.log(`   成功率: ${((passedCount / tests.length) * 100).toFixed(1)}%`);
  
  console.log('\n📋 详细结果:\n');
  results.forEach((result, index) => {
    console.log(`   ${index + 1}. ${result.test}`);
    console.log(`      状态: ${result.passed ? '✅ 通过' : '❌ 失败'}`);
    if (result.status) {
      console.log(`      HTTP状态: ${result.status}`);
    }
    if (result.duration) {
      console.log(`      响应时间: ${result.duration}ms`);
    }
    if (result.error) {
      console.log(`      错误: ${result.error}`);
    }
    if (result.data) {
      console.log(`      响应: ${result.data}...`);
    }
    console.log();
  });
  
  console.log('='.repeat(80) + '\n');
  
  if (passedCount === tests.length) {
    console.log('🎉 所有测试通过！Railway 服务器运行正常。\n');
  } else {
    console.log('⚠️  部分测试失败，请检查服务器日志。\n');
  }
}

// 测试数据库连接
async function testDatabase() {
  console.log('\n🗄️  测试 Railway 数据库连接...\n');
  
  require('./railway-db-config');
  const mysql = require('mysql2/promise');
  
  const dbConfig = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  };
  
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    console.log('   ✅ 数据库连接成功');
    
    const [tables] = await connection.execute('SHOW TABLES');
    console.log(`   ✅ 数据库有 ${tables.length} 个表`);
    
    const [users] = await connection.execute('SELECT COUNT(*) as count FROM users');
    console.log(`   ✅ 用户表有 ${users[0].count} 条记录`);
    
    return true;
  } catch (error) {
    console.log('   ❌ 数据库连接失败:', error.message);
    return false;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// 主函数
async function main() {
  // 先测试数据库
  const dbOk = await testDatabase();
  
  if (!dbOk) {
    console.log('\n⚠️  数据库连接失败，服务器可能无法正常工作');
    console.log('💡 建议先运行: node sync-to-railway.js\n');
    return;
  }
  
  // 再测试服务器
  await runTests();
}

main().catch(console.error);

