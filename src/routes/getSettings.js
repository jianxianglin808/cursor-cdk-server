// src/routes/getSettings.js - 系统配置端点路由
// 严格按照架构文件.md和api_get_settings拦截数据标准实现

const express = require('express');
const router = express.Router();

// 导入核心引擎
const ConfigEngine = require('../engines/configEngine');

// 导入数据库连接
const { mysqlPool, redis } = require('../config/database');

// 创建引擎实例
const configEngine = new ConfigEngine(mysqlPool, redis);

/**
 * 系统配置获取端点处理器
 * 端点: POST /api/get_settings
 * 协议: HTTPS
 * 参数: author_id, device_code, timestamp, sign (4参数签名)
 */
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    // 1. 参数验证
    const { author_id, device_code, timestamp } = req.body;
    
    if (!author_id || !device_code || !timestamp) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters',
        required: ['author_id', 'device_code', 'timestamp', 'sign']
      });
    }

    // 2. 获取系统配置（严格匹配api_get_settings拦截数据格式）
    const systemConfigs = await configEngine.getConfigs([
      'maintenance_mode',
      'maintenance_msg', 
      'latest_version',
      'buy_url',
      'download_url',
      'magic_free_limit_enabled',
      'common_problem_status',
      'active_account_pool',
      'common_problem_html',  // 广告内容配置
      'update_msg'  // 更新提示消息
    ]);

    // 3. 生成常见问题HTML（从数据库读取，如果没有则使用默认值）
    const defaultHtml = `<p>💡重要提示:</p>
<p>现插件已支持Claude4.5，Max上下文为1M<br>为优化使用体验，后端已完成调整，相关调整如下：<br>✅1. 关闭插件的Max功能，只开启会话中的Max，即可启用满血版Max模式，并享有1M上下文支持，该模式下将消耗双倍token。<br>✅2. 若非核心需求，会话中Max关闭以降低额度消耗。<br>✅3. 待后续插件全面实现对Max模式的完美适配</p>
<p>👏6.0.2「公测版已上线，加载更快更稳定」</p>
<p>⚠️如遇到登录限流，表明当前节点人数较多，已自动为您分配备用账号池。</p>
<p>⏰CDK卡密到期提醒说明：到期前24小时+1小时开始推送</p>
<p>【免魔法模式常见问题】</p>
<p>Q：免魔法使用Claude或GPT等AI模型，提示429或其他网络异常<br>A：免魔法账号有限且不稳定，如对稳定性要求较高，建议关闭免魔法功能。</p>
<p>Q：免魔法模式下使用AI超时或卡顿<br>A：免魔法节点网络较慢且不稳定，建议开启科学上网工具使用。</p>
<p>⭐ 近期反馈问题已修复，感谢大家反馈！如有问题请及时联系。</p>`;
    
    const commonProblemHtml = systemConfigs.common_problem_html || defaultHtml;

    // 4. 构造系统设置响应数据（严格匹配原服务器响应格式）
    const settingsResponseData = {
      active_account_pool: systemConfigs.active_account_pool || "cursor_accounts",
      buy_url: systemConfigs.buy_url || "https://pay.ldxp.cn/shop/HS67LQ6L",
      cdk_expiration_prompt: "激活码已过期，请购买激活码1",
      common_problem: commonProblemHtml,
      common_problem_status: systemConfigs.common_problem_status || 1,  // 添加缺失字段
      download_url: systemConfigs.download_url || "https://wwhc.lanzoue.com/b013908sab",  // 添加缺失字段
      latest_version: systemConfigs.latest_version || "",  // 🔥 留空禁用版本检查
      magic_free_limit_enabled: systemConfigs.magic_free_limit_enabled !== undefined ? systemConfigs.magic_free_limit_enabled : 0,  // 🎯 默认0=不限制（与原服务器一致）
      maintenance_mode: systemConfigs.maintenance_mode || 0,
      maintenance_msg: systemConfigs.maintenance_msg || "🔔新版本调试用，如果你碰巧看到了，请等几秒后重新尝试！",
      operation_mode: "1",
      refresh_interval: 1,
      update_msg: systemConfigs.update_msg || "发现新版本可用！\n点击立即更新下载最新版本，享受更好的体验。",  // 正常的更新提示
      yearly_pool_enabled: 0
      // nonce和timestamp由encryptionHandler统一生成并自动添加
    };

    // 5. 记录访问日志
    const logQuery = `
      INSERT INTO access_logs (endpoint, user_id, device_code, ip_address, request_params, response_code, response_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const logParams = JSON.stringify({
      author_id: author_id,
      device_code: device_code,
      timestamp: timestamp
    });

    try {
      await mysqlPool.execute(logQuery, [
        'get_settings',
        null, // 无需user_id
        device_code,
        req.ip,
        logParams,
        200,
        Date.now() - startTime
      ]);
    } catch (logError) {
      console.error('Failed to log access:', logError);
    }

    // 6. 返回AES加密响应（严格匹配架构文件.md要求）
    if (res.encryptResponse) {
      // 测试环境使用Mock加密
      return res.json(res.encryptResponse(settingsResponseData));
    } else {
      // 生产环境由encryptionHandler中间件自动处理
      return res.json(settingsResponseData);
    }

  } catch (error) {
    console.error('Get settings endpoint error:', error);
    
    res.status(500).json({
      success: false,
      error: 'Failed to get settings',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    endpoint: 'get_settings',
    status: 'healthy',
    protocol: 'HTTPS',
    method: 'POST',
    params: 4,
    signature: 'HMAC-SHA256',
    encryption: 'AES-256-CBC',
    timestamp: Date.now()
  });
});

module.exports = router;
