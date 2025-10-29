const fs = require('fs');
const path = require('path');

const accountPoolPath = path.join(__dirname, '账号池.json');
const accounts = JSON.parse(fs.readFileSync(accountPoolPath, 'utf-8'));

if (accounts.length > 0) {
  // 标记第一个账号为失败
  accounts[0].refresh_status = 'failed';
  accounts[0].refresh_error = '测试错误 - 用于测试Token刷新功能';
  accounts[0].last_refreshed = new Date().toISOString();
  
  // 备份
  fs.writeFileSync('账号池.backup.' + Date.now() + '.json', JSON.stringify(accounts, null, 2));
  
  // 保存
  fs.writeFileSync(accountPoolPath, JSON.stringify(accounts, null, 2), 'utf-8');
  
  console.log('✅ 已将账号标记为失败:', accounts[0].email);
  console.log('现在可以测试刷新Token功能了！');
} else {
  console.log('❌ 账号池为空，无法创建测试场景');
}