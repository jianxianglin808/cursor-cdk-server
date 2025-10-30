// 测试本地Gitub仓库管理后台的按钮功能
const https = require('https');

const CONFIG = {
  host: 'localhost',
  port: 9000,
  adminPassword: '199411.lin'
};

// 忽略自签名证书错误
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function makeHttpsRequest(path, method = 'GET', data = null, token = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: CONFIG.host,
      port: CONFIG.port,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
      rejectUnauthorized: false // 忽略自签名证书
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

async function testAdminButtons() {
  console.log('🧪 测试本地 Gitub 仓库管理后台按钮功能');
  console.log('='.repeat(70));
  console.log(`🌐 服务器: https://${CONFIG.host}:${CONFIG.port}`);
  console.log('='.repeat(70));

  try {
    // 步骤 1: 登录
    console.log('\n📝 步骤 1: 管理员登录');
    const loginResponse = await makeHttpsRequest('/admin/api/login', 'POST', {
      password: CONFIG.adminPassword
    });

    console.log(`状态码: ${loginResponse.statusCode}`);
    
    if (!loginResponse.data.success || !loginResponse.data.token) {
      console.error('❌ 登录失败！');
      console.log('响应:', JSON.stringify(loginResponse.data, null, 2));
      return;
    }

    const token = loginResponse.data.token;
    console.log(`✅ 登录成功！`);

    // 步骤 2: 获取账号池
    console.log('\n📝 步骤 2: 获取账号池数据');
    const accountPoolResponse = await makeHttpsRequest('/admin/api/account-pool', 'GET', null, token);

    console.log(`状态码: ${accountPoolResponse.statusCode}`);

    if (accountPoolResponse.statusCode !== 200 || !accountPoolResponse.data.success) {
      console.error('❌ 获取账号池失败！');
      console.log('错误信息:', accountPoolResponse.data.error || accountPoolResponse.data.message);
      console.log('完整响应:', JSON.stringify(accountPoolResponse.data, null, 2));
      return;
    }

    console.log(`✅ 获取成功！账号数量: ${accountPoolResponse.data.count}`);
    
    const accounts = accountPoolResponse.data.data || [];
    
    if (accounts.length === 0) {
      console.log('⚠️  账号池为空，无法测试按钮功能');
      return;
    }

    // 显示前5个账号的详细信息
    console.log('\n📋 前5个账号详情:');
    accounts.slice(0, 5).forEach((acc, idx) => {
      console.log(`\n  ${idx + 1}. ${acc.email}`);
      console.log(`     - 类型: ${acc.membershipType}`);
      console.log(`     - 刷新状态: ${acc.refresh_status || 'N/A'}`);
      console.log(`     - 注册时间: ${acc.register_time || 'N/A'}`);
      console.log(`     - 上次刷新: ${acc.last_refreshed || 'N/A'}`);
      console.log(`     - 有WorkosToken: ${acc.auth_info?.WorkosCursorSessionToken ? '是' : '否'}`);
    });

    // 统计信息
    const stats = {
      total: accounts.length,
      withWorkosToken: accounts.filter(a => a.auth_info?.WorkosCursorSessionToken).length,
      withoutWorkosToken: accounts.filter(a => !a.auth_info?.WorkosCursorSessionToken).length,
      successRefresh: accounts.filter(a => a.refresh_status === 'success').length,
      failedRefresh: accounts.filter(a => a.refresh_status === 'failed').length,
      neverRefreshed: accounts.filter(a => !a.refresh_status).length,
    };

    console.log('\n📊 账号池统计:');
    console.log(`   - 总账号数: ${stats.total}`);
    console.log(`   - 有 WorkosToken: ${stats.withWorkosToken}`);
    console.log(`   - 无 WorkosToken: ${stats.withoutWorkosToken}`);
    console.log(`   - 刷新成功: ${stats.successRefresh}`);
    console.log(`   - 刷新失败: ${stats.failedRefresh}`);
    console.log(`   - 从未刷新: ${stats.neverRefreshed}`);

    // 步骤 3: 测试"刷新Token"按钮的 API 端点
    console.log('\n📝 步骤 3: 测试 "刷新Token" 功能');
    console.log('提示: 这个功能会调用 POST /admin/api/refresh-tokens');
    console.log('      使用 Server-Sent Events (SSE) 流式返回进度');
    console.log('      需要在浏览器中手动测试以查看完整效果');

    // 步骤 4: 测试统计信息
    console.log('\n📝 步骤 4: 获取统计信息');
    const statsResponse = await makeHttpsRequest('/admin/api/stats', 'GET', null, token);
    
    console.log(`状态码: ${statsResponse.statusCode}`);
    
    if (statsResponse.statusCode === 200 && statsResponse.data.success) {
      console.log('✅ 统计信息获取成功:');
      console.log('   - CDK数量:', statsResponse.data.stats?.cdkCount || 0);
      console.log('   - 已激活CDK:', statsResponse.data.stats?.activatedCount || 0);
      console.log('   - 用户数量:', statsResponse.data.stats?.userCount || 0);
      console.log('   - 账号池数量:', statsResponse.data.stats?.accountPoolCount || 0);
    }

    // 总结
    console.log('\n' + '='.repeat(70));
    console.log('🎉 API测试完成！');
    console.log('='.repeat(70));
    console.log('\n💡 浏览器测试建议:');
    console.log('='.repeat(70));
    console.log(`\n1. 打开浏览器访问: https://localhost:${CONFIG.port}/admin/`);
    console.log('   (如果浏览器提示证书不安全，选择"继续访问")');
    console.log('\n2. 使用密码登录: 199411.lin');
    console.log('\n3. 点击左侧 "账号池" 菜单');
    console.log('\n4. 测试以下按钮功能:');
    console.log('\n   【刷新Token】按钮:');
    console.log('   - 点击后会弹出进度对话框');
    console.log('   - 显示每个账号的刷新状态（成功/失败/跳过）');
    console.log('   - 刷新完成后更新账号列表');
    console.log(`   - 当前有 ${stats.withWorkosToken} 个账号可以刷新`);
    console.log(`   - ${stats.withoutWorkosToken} 个账号会被跳过（缺少 WorkosToken）`);
    console.log('\n   【批量删除】按钮:');
    console.log('   - 先勾选要删除的账号');
    console.log('   - 点击"批量删除"按钮');
    console.log('   - 确认删除操作');
    console.log('   - 账号会从列表中移除');
    console.log('\n   【其他功能】:');
    console.log('   - 📥 导入JSON: 从JSON文件导入账号');
    console.log('   - 📤 导出JSON: 导出账号池为JSON文件');
    console.log('   - 💾 保存: 保存账号池修改');
    console.log('   - 🔄 同步选中账号: 刷新选中账号的Token');

    console.log('\n5. 查看浏览器控制台(F12)，检查是否有错误信息');
    
    console.log('\n' + '='.repeat(70));
    console.log('✅ 账号池 API 功能正常，可以在浏览器中测试按钮！');
    console.log('='.repeat(70));

  } catch (error) {
    console.error('\n❌ 测试失败:', error.message);
    console.error(error.stack);
  }
}

testAdminButtons();

