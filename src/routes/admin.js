// src/routes/admin.js - 管理后台API路由
const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs').promises;
const router = express.Router();

// 导入配置和引擎
const config = require('../config/index');
const { getConnection } = require('../config/database');

// 管理员密码
const ADMIN_PASSWORD = '199411.lin';
const JWT_SECRET = config.crypto.hmacKey;

// 认证中间件
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: '未授权访问'
    });
  }

  const token = authHeader.substring(7);
  
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: '令牌无效'
    });
  }
};

// 生成CDK码
function generateCDKCode(type) {
  const segments = [];
  for (let i = 0; i < 3; i++) {
    const segment = crypto.randomBytes(2).toString('hex').toUpperCase();
    segments.push(segment);
  }
  return `${type}-${segments.join('-')}`;
}

// 静态文件服务 - 管理页面
router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/admin/index.html'));
});

router.get('/admin.css', (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/admin/admin.css'));
});

router.get('/admin.js', (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/admin/admin.js'));
});

// 管理员登录
router.post('/api/login', async (req, res) => {
  try {
    const { password } = req.body;
    
    if (!password) {
      return res.status(400).json({
        success: false,
        message: '请输入密码'
      });
    }

    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({
        success: false,
        message: '密码错误'
      });
    }

    // 生成JWT令牌
    const token = jwt.sign(
      { 
        admin: true,
        loginTime: Date.now()
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: '登录成功',
      token
    });

  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({
      success: false,
      message: '服务器错误'
    });
  }
});

// 生成CDK
router.post('/api/generate-cdk', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    const { cdkType, quantity, batchName } = req.body;
    
    // 验证参数
    if (!cdkType || !quantity) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数'
      });
    }

    // 验证CDK类型
    const validTypes = ['DAYPRO', 'WEEKPRO', 'MONTHPRO', 'QUARTERPRO', 'DAY', 'WEEK', 'MONTH', 'QUARTER'];
    if (!validTypes.includes(cdkType)) {
      return res.status(400).json({
        success: false,
        message: '无效的CDK类型'
      });
    }

    // 验证数量
    if (quantity < 1 || quantity > 1000) {
      return res.status(400).json({
        success: false,
        message: '生成数量必须在1-1000之间'
      });
    }

    connection = await getConnection();
    
    // 生成批次ID
    const batchId = `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const finalBatchName = batchName || `自动批次_${new Date().toISOString().slice(0, 10)}`;
    
    // 生成CDK列表
    const cdks = [];
    const insertValues = [];
    
    for (let i = 0; i < quantity; i++) {
      const cdkCode = generateCDKCode(cdkType);
      cdks.push(cdkCode);
      insertValues.push([cdkCode, cdkType, batchId, finalBatchName, false, new Date()]);
    }

    // 批量插入数据库
    const insertQuery = `
      INSERT INTO generated_cdks (cdk_code, cdk_type, batch_id, batch_name, is_used, created_at) 
      VALUES ?
    `;
    
    await connection.query(insertQuery, [insertValues]);

    res.json({
      success: true,
      message: `成功生成${quantity}个${cdkType}类型的CDK`,
      data: {
        cdks,
        batchId,
        batchName: finalBatchName,
        quantity,
        type: cdkType
      }
    });

  } catch (error) {
    console.error('Generate CDK error:', error);
    res.status(500).json({
      success: false,
      message: '生成CDK失败：' + error.message
    });
  } finally {
    if (connection) connection.release();
  }
});

// 获取CDK列表
router.get('/api/cdk-list', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    connection = await getConnection();
    
    // 获取总数
    const [countResult] = await connection.query('SELECT COUNT(*) as total FROM generated_cdks');
    const total = countResult[0].total;
    
    // 获取CDK列表
    const [cdks] = await connection.query(`
      SELECT cdk_code, cdk_type, batch_id, batch_name, is_used, created_at
      FROM generated_cdks 
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `, [limit, offset]);

    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      data: {
        cdks,
        pagination: {
          page,
          limit,
          total,
          totalPages
        }
      }
    });

  } catch (error) {
    console.error('Get CDK list error:', error);
    res.status(500).json({
      success: false,
      message: '获取CDK列表失败'
    });
  } finally {
    if (connection) connection.release();
  }
});

// 删除CDK
router.delete('/api/delete-cdk', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    const { cdkCode } = req.body;
    
    if (!cdkCode) {
      return res.status(400).json({
        success: false,
        message: '缺少CDK码'
      });
    }

    connection = await getConnection();
    
    // 检查CDK是否已使用
    const [existing] = await connection.query(
      'SELECT is_used FROM generated_cdks WHERE cdk_code = ?',
      [cdkCode]
    );
    
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'CDK不存在'
      });
    }
    
    if (existing[0].is_used) {
      return res.status(400).json({
        success: false,
        message: '已使用的CDK无法删除'
      });
    }

    // 删除CDK
    await connection.query('DELETE FROM generated_cdks WHERE cdk_code = ?', [cdkCode]);

    res.json({
      success: true,
      message: 'CDK删除成功'
    });

  } catch (error) {
    console.error('Delete CDK error:', error);
    res.status(500).json({
      success: false,
      message: '删除CDK失败'
    });
  } finally {
    if (connection) connection.release();
  }
});

// 导出CDK
router.get('/api/export-cdk', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    const { type, status, batch } = req.query;
    
    connection = await getConnection();
    
    // 构建查询条件
    let whereClause = 'WHERE 1=1';
    const params = [];
    
    if (type) {
      whereClause += ' AND cdk_type = ?';
      params.push(type);
    }
    
    if (status === 'used') {
      whereClause += ' AND is_used = TRUE';
    } else if (status === 'unused') {
      whereClause += ' AND is_used = FALSE';
    }
    
    if (batch) {
      whereClause += ' AND batch_name LIKE ?';
      params.push(`%${batch}%`);
    }

    // 查询CDK
    const [cdks] = await connection.query(`
      SELECT cdk_code, cdk_type, batch_name, is_used, created_at
      FROM generated_cdks 
      ${whereClause}
      ORDER BY created_at DESC
    `, params);

    // 生成TXT内容
    let txtContent = `# Cursor Infinity CDK 导出文件\n`;
    txtContent += `# 导出时间: ${new Date().toLocaleString('zh-CN')}\n`;
    txtContent += `# 总数量: ${cdks.length}\n`;
    txtContent += `# 筛选条件: 类型=${type || '全部'}, 状态=${status || '全部'}, 批次=${batch || '全部'}\n\n`;
    
    // 按类型分组
    const groupedCdks = {};
    cdks.forEach(cdk => {
      if (!groupedCdks[cdk.cdk_type]) {
        groupedCdks[cdk.cdk_type] = [];
      }
      groupedCdks[cdk.cdk_type].push(cdk);
    });

    // 输出CDK
    Object.keys(groupedCdks).forEach(cdkType => {
      const typeCdks = groupedCdks[cdkType];
      txtContent += `\n## ${cdkType} 类型 (${typeCdks.length}个)\n`;
      txtContent += `${'-'.repeat(50)}\n`;
      
      typeCdks.forEach(cdk => {
        const statusText = cdk.is_used ? '[已使用]' : '[未使用]';
        const dateText = new Date(cdk.created_at).toLocaleString('zh-CN');
        txtContent += `${cdk.cdk_code} ${statusText} ${cdk.batch_name} ${dateText}\n`;
      });
    });

    // 设置响应头
    const filename = `CDK_导出_${new Date().toISOString().slice(0, 10)}_${Date.now()}.txt`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    
    res.send(txtContent);

  } catch (error) {
    console.error('Export CDK error:', error);
    res.status(500).json({
      success: false,
      message: '导出CDK失败'
    });
  } finally {
    if (connection) connection.release();
  }
});

// 下载批次
router.get('/api/download-batch/:batchId', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    const { batchId } = req.params;
    
    connection = await getConnection();
    
    // 查询批次CDK
    const [cdks] = await connection.query(
      'SELECT cdk_code, cdk_type, batch_name, created_at FROM generated_cdks WHERE batch_id = ? ORDER BY created_at',
      [batchId]
    );

    if (cdks.length === 0) {
      return res.status(404).json({
        success: false,
        message: '批次不存在'
      });
    }

    // 生成TXT内容
    const batchInfo = cdks[0];
    let txtContent = `# Cursor Infinity CDK 批次导出\n`;
    txtContent += `# 批次ID: ${batchId}\n`;
    txtContent += `# 批次名称: ${batchInfo.batch_name}\n`;
    txtContent += `# CDK类型: ${batchInfo.cdk_type}\n`;
    txtContent += `# 生成时间: ${new Date(batchInfo.created_at).toLocaleString('zh-CN')}\n`;
    txtContent += `# CDK数量: ${cdks.length}\n\n`;
    txtContent += `${'='.repeat(60)}\n\n`;

    cdks.forEach((cdk, index) => {
      txtContent += `${index + 1}. ${cdk.cdk_code}\n`;
    });

    const filename = `CDK_批次_${batchId}_${batchInfo.cdk_type}.txt`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    
    res.send(txtContent);

  } catch (error) {
    console.error('Download batch error:', error);
    res.status(500).json({
      success: false,
      message: '下载批次失败'
    });
  } finally {
    if (connection) connection.release();
  }
});

// 获取统计信息
router.get('/api/stats', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    connection = await getConnection();
    
    // 获取基础统计
    const [basicStats] = await connection.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN is_used = TRUE THEN 1 ELSE 0 END) as used,
        SUM(CASE WHEN is_used = FALSE THEN 1 ELSE 0 END) as unused,
        SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) as todayGenerated
      FROM generated_cdks
    `);

    // 获取类型分布
    const [typeDistribution] = await connection.query(`
      SELECT cdk_type, COUNT(*) as count
      FROM generated_cdks
      GROUP BY cdk_type
      ORDER BY count DESC
    `);

    const typeData = {};
    typeDistribution.forEach(item => {
      typeData[item.cdk_type] = item.count;
    });

    res.json({
      success: true,
      data: {
        total: basicStats[0].total,
        used: basicStats[0].used,
        unused: basicStats[0].unused,
        todayGenerated: basicStats[0].todayGenerated,
        typeDistribution: typeData
      }
    });

  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取统计信息失败'
    });
  } finally {
    if (connection) connection.release();
  }
});

// 获取广告内容
router.get('/api/get-ad-content', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    connection = await getConnection();
    
    const [rows] = await connection.query(
      'SELECT config_value FROM system_configs WHERE config_key = ?',
      ['common_problem_html']
    );

    const defaultHtml = `<p>💡重要提示:</p>
<p>现插件已支持Claude4.5，Max上下文为1M<br>为优化使用体验，后端已完成调整，相关调整如下：<br>✅1. 关闭插件的Max功能，只开启会话中的Max，即可启用满血版Max模式，并享有1M上下文支持，该模式下将消耗双倍token。<br>✅2. 若非核心需求，会话中Max关闭以降低额度消耗。<br>✅3. 待后续插件全面实现对Max模式的完美适配</p>
<p>👏6.0.2「公测版已上线，加载更快更稳定」</p>
<p>⚠️如遇到登录限流，表明当前节点人数较多，已自动为您分配备用账号池。</p>
<p>⏰CDK卡密到期提醒说明：到期前24小时+1小时开始推送</p>
<p>【免魔法模式常见问题】</p>
<p>Q：免魔法使用Claude或GPT等AI模型，提示429或其他网络异常<br>A：免魔法账号有限且不稳定，如对稳定性要求较高，建议关闭免魔法功能。</p>
<p>Q：免魔法模式下使用AI超时或卡顿<br>A：免魔法节点网络较慢且不稳定，建议开启科学上网工具使用。</p>
<p>⭐ 近期反馈问题已修复，感谢大家反馈！如有问题请及时联系。</p>`;

    const content = rows.length > 0 ? rows[0].config_value : defaultHtml;

    res.json({
      success: true,
      data: {
        content: content
      }
    });

  } catch (error) {
    console.error('Get ad content error:', error);
    res.status(500).json({
      success: false,
      message: '获取广告内容失败'
    });
  } finally {
    if (connection) connection.release();
  }
});

// 更新广告内容
router.post('/api/update-ad-content', authMiddleware, async (req, res) => {
  let connection;
  
  try {
    const { content } = req.body;
    
    if (!content) {
      return res.status(400).json({
        success: false,
        message: '广告内容不能为空'
      });
    }

    connection = await getConnection();
    
    // 检查配置是否存在
    const [existing] = await connection.query(
      'SELECT id FROM system_configs WHERE config_key = ?',
      ['common_problem_html']
    );

    if (existing.length > 0) {
      // 更新现有配置
      await connection.query(
        'UPDATE system_configs SET config_value = ?, updated_at = NOW() WHERE config_key = ?',
        [content, 'common_problem_html']
      );
    } else {
      // 插入新配置
      await connection.query(
        'INSERT INTO system_configs (config_key, config_value, created_at, updated_at) VALUES (?, ?, NOW(), NOW())',
        ['common_problem_html', content]
      );
    }

    res.json({
      success: true,
      message: '广告内容更新成功'
    });

  } catch (error) {
    console.error('Update ad content error:', error);
    res.status(500).json({
      success: false,
      message: '更新广告内容失败：' + error.message
    });
  } finally {
    if (connection) connection.release();
  }
});

// ===================================================================
// 账号池管理 API
// ===================================================================

// 刷新账号订阅信息和使用量（从数据库读取和更新）
router.post('/api/refresh-accounts', authMiddleware, async (req, res) => {
  let connection;
  try {
    const { emails } = req.body;
    
    if (!Array.isArray(emails) || emails.length === 0) {
      return res.status(400).json({
        success: false,
        message: '请选择要刷新的账号'
      });
    }
    
    connection = await getConnection();
    
    // 从数据库读取需要刷新的账号
    const placeholders = emails.map(() => '?').join(',');
    const [accountsToRefresh] = await connection.query(
      `SELECT *, account_email as email FROM account_usage WHERE account_email IN (${placeholders})`,
      emails
    );
    
    if (accountsToRefresh.length === 0) {
      return res.status(404).json({
        success: false,
        message: '未找到要刷新的账号'
      });
    }
    
    // 使用Server-Sent Events流式返回进度
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    
    const axios = require('axios');
    let successCount = 0;
    let failedCount = 0;
    
    // 刷新每个账号
    for (let i = 0; i < accountsToRefresh.length; i++) {
      const account = accountsToRefresh[i];
      
      try {
        // 发送进度事件
        res.write(`data: ${JSON.stringify({
          type: 'progress',
          email: account.email,
          current: i + 1,
          total: accountsToRefresh.length,
          status: 'processing'
        })}\n\n`);
        
        // Railway数据库使用独立字段存储 token
        const sessionToken = account.workos_token;
        
        if (!sessionToken) {
          throw new Error('缺少WorkosCursorSessionToken');
        }
        
        // API 1: 获取订阅信息（使用Cookie认证）
        const subscriptionResponse = await axios.get('https://cursor.com/api/auth/stripe', {
          headers: {
            'Cookie': `WorkosCursorSessionToken=${sessionToken}`,
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/1.2.2 Chrome/132.0.6834.210 Electron/34.5.1 Safari/537.36',
            'Accept': '*/*'
          },
          timeout: 10000
        });
        
        if (subscriptionResponse.status === 200) {
          const data = subscriptionResponse.data;
          
          // 更新订阅信息
          account.membershipType = data.membershipType || 'unknown';
          account.individualMembershipType = data.individualMembershipType || '';
          account.trialDaysRemaining = data.trialDaysRemaining || 0;
          account.daysRemainingOnTrial = data.daysRemainingOnTrial || 0;
        }
        
        // API 2: 获取使用量（使用Cookie认证）
        try {
          const usageResponse = await axios.get('https://cursor.com/api/usage-summary', {
            headers: {
              'Cookie': `WorkosCursorSessionToken=${sessionToken}`,
              'Content-Type': 'application/json',
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cursor/1.2.2 Chrome/132.0.6834.210 Electron/34.5.1 Safari/537.36',
              'Accept': '*/*'
            },
            timeout: 10000
          });
          
          if (usageResponse.status === 200) {
            const data = usageResponse.data;
            account.gpt4_usage = data.gpt4Usage || 0;
            account.claude_usage = data.claudeUsage || 0;
            account.total_usage = data.totalUsage || 0;
          }
        } catch (usageError) {
          console.warn(`获取 ${account.email} 使用量失败:`, usageError.message);
        }
        
        // 更新数据库中的账号信息
        await connection.execute(`
          UPDATE account_usage SET
            account_type = ?,
            individual_membership_type = ?,
            trial_days_remaining = ?,
            days_remaining_on_trial = ?,
            gpt4_usage = ?,
            claude_usage = ?,
            total_usage = ?,
            last_refresh_time = ?,
            refresh_status = 'success',
            refresh_error = NULL
          WHERE account_email = ?
        `, [
          account.membershipType || 'unknown',
          account.individualMembershipType || '',
          account.trialDaysRemaining || 0,
          account.daysRemainingOnTrial || 0,
          account.gpt4_usage || 0,
          account.claude_usage || 0,
          account.total_usage || 0,
          new Date(),
          account.email
        ]);
        
        successCount++;
        
        // 发送成功事件
        res.write(`data: ${JSON.stringify({
          type: 'progress',
          email: account.email,
          current: i + 1,
          total: accountsToRefresh.length,
          status: 'success',
          data: {
            membershipType: account.membershipType,
            trialDaysRemaining: account.trialDaysRemaining,
            gpt4_usage: account.gpt4_usage,
            claude_usage: account.claude_usage
          }
        })}\n\n`);
        
      } catch (error) {
        failedCount++;
        console.error(`刷新账号 ${account.email} 失败:`, error.message);
        
        // 更新数据库标记刷新失败（不删除账号）
        try {
          await connection.execute(`
            UPDATE account_usage SET
              last_refresh_time = ?,
              refresh_status = 'failed',
              refresh_error = ?
            WHERE account_email = ?
          `, [new Date(), error.message, account.email]);
        } catch (updateError) {
          console.error(`更新失败状态失败 ${account.email}:`, updateError.message);
        }
        
        // 发送失败事件
        res.write(`data: ${JSON.stringify({
          type: 'progress',
          email: account.email,
          current: i + 1,
          total: accountsToRefresh.length,
          status: 'failed',
          error: error.message
        })}\n\n`);
      }
    }
    
    // 发送完成事件
    res.write(`data: ${JSON.stringify({
      type: 'complete',
      success: successCount,
      failed: failedCount,
      total: accountsToRefresh.length
    })}\n\n`);
    
    res.end();
    
  } catch (error) {
    console.error('刷新账号失败:', error);
    res.write(`data: ${JSON.stringify({
      type: 'error',
      message: error.message
    })}\n\n`);
    res.end();
  } finally {
    if (connection) connection.release();
  }
});

// 刷新失败账号的Token（使用转换器，从数据库读取和更新）
router.post('/api/refresh-tokens', authMiddleware, async (req, res) => {
  let connection;
  try {
    const { emails } = req.body;
    
    connection = await getConnection();
    
    // 从数据库读取需要刷新的账号
    let accountsToRefresh;
    if (Array.isArray(emails) && emails.length > 0) {
      const placeholders = emails.map(() => '?').join(',');
      [accountsToRefresh] = await connection.query(
        `SELECT *, account_email as email FROM account_usage WHERE account_email IN (${placeholders})`,
        emails
      );
    } else {
      // 刷新所有 status 为特定状态的账号（Railway 数据库使用 status 字段）
      [accountsToRefresh] = await connection.query(
        `SELECT *, account_email as email FROM account_usage WHERE status = 'discarded'`
      );
    }
    
    if (accountsToRefresh.length === 0) {
      return res.status(404).json({
        success: false,
        message: '没有需要刷新Token的账号'
      });
    }
    
    // 使用Server-Sent Events流式返回进度
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    
    // 导入Token转换器
    const SessionTokenConverter = require('../../scripts/转换token.js');
    const converter = new SessionTokenConverter();
    
    let successCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    
    // 刷新每个账号的Token
    for (let i = 0; i < accountsToRefresh.length; i++) {
      const account = accountsToRefresh[i];
      
      try {
        // 发送进度事件
        res.write(`data: ${JSON.stringify({
          type: 'progress',
          email: account.email,
          current: i + 1,
          total: accountsToRefresh.length,
          status: 'processing'
        })}\n\n`);
        
        // Railway数据库使用独立字段存储 token
        const sessionToken = account.workos_token;
        
        if (!sessionToken) {
          skippedCount++;
          res.write(`data: ${JSON.stringify({
            type: 'progress',
            email: account.email,
            current: i + 1,
            total: accountsToRefresh.length,
            status: 'skipped',
            error: '缺少WorkosCursorSessionToken'
          })}\n\n`);
          continue;
        }
        
        // 调用转换器转换Token
        const result = await converter.convertWorkosToSessionJwt(sessionToken);
        
        if (result.success && result.accessToken) {
          // 解析并更新账号的Token
          let authInfo = {};
          if (account.auth_info) {
            try {
              authInfo = JSON.parse(account.auth_info);
            } catch (e) {
              console.warn(`解析 auth_info 失败:`, e);
            }
          }
          
          authInfo['cursorAuth/accessToken'] = result.accessToken;
          authInfo['cursorAuth/refreshToken'] = result.refreshToken;
          
          // 更新数据库
          await connection.execute(`
            UPDATE account_usage SET
              auth_info = ?,
              refresh_status = 'success',
              refresh_error = NULL,
              last_refresh_time = ?
            WHERE account_email = ?
          `, [JSON.stringify(authInfo), new Date(), account.email]);
          
          successCount++;
          
          res.write(`data: ${JSON.stringify({
            type: 'progress',
            email: account.email,
            current: i + 1,
            total: accountsToRefresh.length,
            status: 'success',
            data: {
              tokenLength: result.accessToken.length
            }
          })}\n\n`);
        } else {
          failedCount++;
          
          res.write(`data: ${JSON.stringify({
            type: 'progress',
            email: account.email,
            current: i + 1,
            total: accountsToRefresh.length,
            status: 'failed',
            error: `Token转换失败${result.statusCode ? `(状态码: ${result.statusCode})` : ''}`
          })}\n\n`);
        }
        
        // 每个账号之间延迟1秒，避免请求过快
        if (i < accountsToRefresh.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
      } catch (error) {
        failedCount++;
        console.error(`刷新Token ${account.email} 失败:`, error.message);
        
        res.write(`data: ${JSON.stringify({
          type: 'progress',
          email: account.email,
          current: i + 1,
          total: accountsToRefresh.length,
          status: 'failed',
          error: error.message
        })}\n\n`);
      }
    }
    
    // 发送完成事件
    res.write(`data: ${JSON.stringify({
      type: 'complete',
      success: successCount,
      failed: failedCount,
      skipped: skippedCount,
      total: accountsToRefresh.length
    })}\n\n`);
    
    res.end();
    
  } catch (error) {
    console.error('刷新Token失败:', error);
    res.write(`data: ${JSON.stringify({
      type: 'error',
      message: error.message
    })}\n\n`);
    res.end();
  } finally {
    if (connection) connection.release();
  }
});

// 获取账号池（从数据库读取）
router.get('/api/account-pool', authMiddleware, async (req, res) => {
  let connection;
  try {
    connection = await getConnection();
    
    // 从数据库读取所有账号
    const [accounts] = await connection.query(`
      SELECT 
        account_email as email,
        account_password as password,
        access_token,
        refresh_token,
        workos_token,
        machine_id,
        mac_machine_id,
        cdk,
        status,
        allocated_at,
        discarded_at,
        created_at,
        updated_at,
        uuid
      FROM account_usage
      ORDER BY account_email
    `);
    
    // 转换数据格式以匹配前端期望
    const formattedAccounts = accounts.map(account => {
      // 构建 auth_info 对象
      const authInfo = {
        'cursorAuth/accessToken': account.access_token || '',
        'cursorAuth/refreshToken': account.refresh_token || '',
        'WorkosCursorSessionToken': account.workos_token || ''
      };
      
      return {
        email: account.email,
        password: account.password || '',
        register_time: account.created_at ? new Date(account.created_at).toISOString().split('T')[0] : '',
        registerTimeStamp: account.created_at ? new Date(account.created_at).getTime() : 0,
        auth_info: authInfo,
        membershipType: account.status === 'in_use' ? 'in_use' : account.status,
        individualMembershipType: '',
        trialDaysRemaining: 0,
        daysRemainingOnTrial: 0,
        gpt4_usage: 0,
        claude_usage: 0,
        total_usage: 0,
        last_refreshed: account.updated_at ? account.updated_at.toISOString() : null,
        refresh_status: account.status,
        refresh_error: null,
        uuid: account.uuid || '',
        cdk: account.cdk || '',
        machine_id: account.machine_id || '',
        mac_machine_id: account.mac_machine_id || ''
      };
    });
    
    res.json({
      success: true,
      data: formattedAccounts,
      count: formattedAccounts.length
    });
  } catch (error) {
    console.error('读取账号池失败:', error);
    res.status(500).json({
      success: false,
      message: '读取账号池失败',
      error: error.message
    });
  } finally {
    if (connection) connection.release();
  }
});

// 保存账号池（保存到数据库）
router.post('/api/account-pool', authMiddleware, async (req, res) => {
  let connection;
  try {
    const { accounts } = req.body;
    
    if (!Array.isArray(accounts)) {
      return res.status(400).json({
        success: false,
        message: '账号池数据格式错误'
      });
    }
    
    connection = await getConnection();
    
    // 批量保存账号到数据库
    let savedCount = 0;
    for (const account of accounts) {
      try {
        // 将 auth_info 从JSON对象转换为TEXT
        const authInfoText = account.auth_info ? JSON.stringify(account.auth_info) : null;
        
        // 使用 INSERT ... ON DUPLICATE KEY UPDATE 保存或更新账号
        await connection.execute(`
          INSERT INTO account_usage (
            account_email,
            account_type,
            individual_membership_type,
            trial_days_remaining,
            days_remaining_on_trial,
            gpt4_usage,
            claude_usage,
            total_usage,
            last_refresh_time,
            refresh_status,
            refresh_error,
            account_password,
            register_time,
            register_timestamp,
            auth_info
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            account_type = VALUES(account_type),
            individual_membership_type = VALUES(individual_membership_type),
            trial_days_remaining = VALUES(trial_days_remaining),
            days_remaining_on_trial = VALUES(days_remaining_on_trial),
            gpt4_usage = VALUES(gpt4_usage),
            claude_usage = VALUES(claude_usage),
            total_usage = VALUES(total_usage),
            last_refresh_time = VALUES(last_refresh_time),
            refresh_status = VALUES(refresh_status),
            refresh_error = VALUES(refresh_error),
            account_password = VALUES(account_password),
            register_time = VALUES(register_time),
            register_timestamp = VALUES(register_timestamp),
            auth_info = VALUES(auth_info)
        `, [
          account.email,
          account.membershipType || account.account_type || 'unknown',
          account.individualMembershipType || account.individual_membership_type || '',
          account.trialDaysRemaining || account.trial_days_remaining || 0,
          account.daysRemainingOnTrial || account.days_remaining_on_trial || 0,
          account.gpt4_usage || 0,
          account.claude_usage || 0,
          account.total_usage || 0,
          account.last_refreshed || account.last_refresh_time || null,
          account.refresh_status || null,
          account.refresh_error || null,
          account.password || '',
          account.register_time || '',
          account.registerTimeStamp || account.register_timestamp || 0,
          authInfoText
        ]);
        
        savedCount++;
      } catch (error) {
        console.error(`保存账号 ${account.email} 失败:`, error);
      }
    }
    
    res.json({
      success: true,
      message: '账号池保存成功',
      count: savedCount
    });
  } catch (error) {
    console.error('保存账号池失败:', error);
    res.status(500).json({
      success: false,
      message: '保存账号池失败',
      error: error.message
    });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
