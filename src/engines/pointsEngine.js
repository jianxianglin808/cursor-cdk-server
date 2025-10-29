// src/engines/pointsEngine.js - 积分引擎实现
// 严格按照架构文件.md和各个端点拦截数据标准实现

class PointsEngine {
  constructor(mysql, redis) {
    this.mysql = mysql;
    this.redis = redis;
    
    // 积分消耗规则（匹配架构文件.md）
    this.consumptionRules = {
      AI_DIALOG: 0,           // AI对话：不扣除积分
      SWITCH_ACCOUNT: 100,    // 无感换号：100积分/次（所有CDK统一）
      OTHER_FUNCTIONS: 0      // 其他功能：不扣除积分
    };
    
    // 积分计算公式：accounts × 100
    this.pointsFormula = (accounts) => accounts * 100;
  }

  /**
   * 计算初始积分（严格按照架构文件.md公式）
   * @param {string} cdkType - CDK类型
   * @param {number} accountCount - 账号数量
   * @returns {number} 初始积分
   */
  calculateInitialPoints(cdkType, accountCount) {
    // 初始积分 = accounts × 100
    const points = this.pointsFormula(accountCount);
    
    // 验证与已知CDK类型的匹配
    const expectedPoints = {
      'DAYPRO': 500,      // 5 × 100
      'WEEKPRO': 3500,    // 35 × 100
      'MONTHPRO': 15000,  // 150 × 100
      'QUARTERPRO': 45000, // 450 × 100
      'DAY': 500,
      'WEEK': 3500,
      'MONTH': 15000,
      'QUARTER': 45000
    };
    
    if (expectedPoints[cdkType] && expectedPoints[cdkType] !== points) {
      console.warn(`Points calculation mismatch for ${cdkType}: expected ${expectedPoints[cdkType]}, calculated ${points}`);
    }
    
    return points;
  }

  /**
   * 查询积分余额
   * @param {string} cdk - CDK字符串
   * @returns {object} 积分信息
   */
  async getPointsBalance(cdk) {
    try {
      // 先从Redis缓存获取
      const cached = await this.getCachedPoints(cdk);
      if (cached) {
        return cached;
      }

      // 从数据库查询积分（匹配架构文件SQL）
      const query = `SELECT points, initial_points, activated_at FROM users WHERE cdk = ?`;
      const [rows] = await this.mysql.execute(query, [cdk]);
      
      if (rows.length === 0) {
        throw new Error('User not found');
      }

      const user = rows[0];
      const pointsInfo = {
        cdk,
        currentPoints: user.points,
        initialPoints: user.initial_points,
        usedPoints: user.initial_points - user.points,
        usageRate: ((user.initial_points - user.points) / user.initial_points * 100).toFixed(2) + '%',
        activatedAt: user.activated_at,
        lastUpdated: new Date()
      };

      // 缓存积分信息（TTL: 30秒）
      await this.cachePoints(cdk, pointsInfo);
      
      return pointsInfo;

    } catch (error) {
      throw new Error(`Failed to get points balance: ${error.message}`);
    }
  }

  /**
   * 检查积分是否足够（用于换号前验证）
   * @param {string} cdk - CDK字符串
   * @param {number} requiredPoints - 所需积分（默认100）
   * @returns {object} 检查结果
   */
  async checkPointsSufficiency(cdk, requiredPoints = this.consumptionRules.SWITCH_ACCOUNT) {
    try {
      const pointsInfo = await this.getPointsBalance(cdk);
      
      return {
        sufficient: pointsInfo.currentPoints >= requiredPoints,
        currentPoints: pointsInfo.currentPoints,
        requiredPoints,
        shortage: Math.max(0, requiredPoints - pointsInfo.currentPoints)
      };

    } catch (error) {
      return {
        sufficient: false,
        currentPoints: 0,
        requiredPoints,
        shortage: requiredPoints,
        error: error.message
      };
    }
  }

  /**
   * 扣除积分（事务安全）
   * @param {string} cdk - CDK字符串
   * @param {number} points - 扣除的积分数量
   * @param {string} description - 扣除描述
   * @returns {object} 扣除结果
   */
  async deductPoints(cdk, points, description = 'Points deduction') {
    let connection;
    try {
      // 获取连接并开始事务（严格按照架构文件.md事务安全规则）
      connection = await this.mysql.getConnection();
      await connection.beginTransaction();

      try {
        // 锁定用户记录并检查积分（FOR UPDATE确保原子性）
        const lockQuery = `SELECT id, points FROM users WHERE cdk = ? FOR UPDATE`;
        const [lockRows] = await connection.execute(lockQuery, [cdk]);
        
        if (lockRows.length === 0) {
          throw new Error('User not found');
        }

        const user = lockRows[0];
        const currentPoints = user.points;

        // 余额检查：IF points < required THEN REJECT请求
        if (currentPoints < points) {
          throw new Error(`Insufficient points: have ${currentPoints}, need ${points}`);
        }

        // 扣除积分：UPDATE users SET points = points - amount
        const newPoints = currentPoints - points;
        const updateQuery = `UPDATE users SET points = ?, updated_at = NOW() WHERE id = ?`;
        await connection.execute(updateQuery, [newPoints, user.id]);

        // 记录积分交易
        const transactionQuery = `
          INSERT INTO points_transactions (user_id, transaction_type, amount, balance_before, balance_after, description, created_at)
          VALUES (?, 'switch_account', ?, ?, ?, ?, NOW())
        `;
        
        await connection.execute(transactionQuery, [
          user.id,
          points,  // 正数表示消耗
          currentPoints,
          newPoints,
          description
        ]);

        // 提交事务
        await connection.commit();
        connection.release();

        // 清除Redis缓存
        await this.clearPointsCache(cdk);

        return {
          success: true,
          deductedPoints: points,
          previousPoints: currentPoints,
          currentPoints: newPoints,
          description
        };

      } catch (error) {
        // 回滚事务
        await connection.rollback();
        connection.release();
        throw error;
      }

    } catch (error) {
      throw new Error(`Failed to deduct points: ${error.message}`);
    }
  }

  /**
   * 增加积分（退款或调整）
   * @param {string} cdk - CDK字符串
   * @param {number} points - 增加的积分数量
   * @param {string} description - 增加描述
   * @returns {object} 增加结果
   */
  async addPoints(cdk, points, description = 'Points addition') {
    let connection;
    try {
      // 获取连接并开始事务
      connection = await this.mysql.getConnection();
      await connection.beginTransaction();

      try {
        // 锁定用户记录
        const lockQuery = `SELECT id, points FROM users WHERE cdk = ? FOR UPDATE`;
        const [lockRows] = await connection.execute(lockQuery, [cdk]);
        
        if (lockRows.length === 0) {
          throw new Error('User not found');
        }

        const user = lockRows[0];
        const currentPoints = user.points;

        // 增加积分
        const newPoints = currentPoints + points;
        const updateQuery = `UPDATE users SET points = ?, updated_at = NOW() WHERE id = ?`;
        await connection.execute(updateQuery, [newPoints, user.id]);

        // 记录积分交易
        const transactionQuery = `
          INSERT INTO points_transactions (user_id, transaction_type, amount, balance_before, balance_after, description, created_at)
          VALUES (?, 'refund', ?, ?, ?, ?, NOW())
        `;
        
        await connection.execute(transactionQuery, [
          user.id,
          -points,  // 负数表示增加
          currentPoints,
          newPoints,
          description
        ]);

        // 提交事务
        await connection.commit();
        connection.release();

        // 清除Redis缓存
        await this.clearPointsCache(cdk);

        return {
          success: true,
          addedPoints: points,
          previousPoints: currentPoints,
          currentPoints: newPoints,
          description
        };

      } catch (error) {
        await connection.rollback();
        connection.release();
        throw error;
      }

    } catch (error) {
      throw new Error(`Failed to add points: ${error.message}`);
    }
  }

  /**
   * 获取积分交易历史
   * @param {string} cdk - CDK字符串
   * @param {number} limit - 记录数量限制
   * @returns {array} 交易记录
   */
  async getPointsTransactionHistory(cdk, limit = 50) {
    try {
      const query = `
        SELECT pt.*, u.cdk 
        FROM points_transactions pt
        JOIN users u ON pt.user_id = u.id
        WHERE u.cdk = ?
        ORDER BY pt.created_at DESC
        LIMIT ?
      `;
      
      const [rows] = await this.mysql.execute(query, [cdk, limit]);
      
      return rows.map(row => ({
        id: row.id,
        transactionType: row.transaction_type,
        amount: row.amount,
        balanceBefore: row.balance_before,
        balanceAfter: row.balance_after,
        description: row.description,
        createdAt: row.created_at
      }));

    } catch (error) {
      throw new Error(`Failed to get transaction history: ${error.message}`);
    }
  }

  /**
   * 批量查询多个用户的积分
   * @param {string[]} cdks - CDK数组
   * @returns {object} 积分信息映射
   */
  async getBatchPointsBalance(cdks) {
    try {
      const placeholders = cdks.map(() => '?').join(',');
      const query = `SELECT cdk, points, initial_points FROM users WHERE cdk IN (${placeholders})`;
      const [rows] = await this.mysql.execute(query, cdks);
      
      const result = {};
      rows.forEach(row => {
        result[row.cdk] = {
          currentPoints: row.points,
          initialPoints: row.initial_points,
          usedPoints: row.initial_points - row.points
        };
      });
      
      return result;

    } catch (error) {
      throw new Error(`Failed to get batch points: ${error.message}`);
    }
  }

  // ===================================================================
  // Redis缓存管理方法
  // ===================================================================

  /**
   * 缓存积分信息
   * @param {string} cdk - CDK字符串
   * @param {object} pointsInfo - 积分信息
   */
  async cachePoints(cdk, pointsInfo) {
    const key = `points:${cdk}`;
    const value = JSON.stringify(pointsInfo);
    await this.redis.setex(key, 30, value); // TTL: 30秒
  }

  /**
   * 获取缓存的积分信息
   * @param {string} cdk - CDK字符串
   * @returns {object|null} 缓存的积分信息
   */
  async getCachedPoints(cdk) {
    const key = `points:${cdk}`;
    const cached = await this.redis.get(key);
    return cached ? JSON.parse(cached) : null;
  }

  /**
   * 清除积分缓存
   * @param {string} cdk - CDK字符串
   */
  async clearPointsCache(cdk) {
    const key = `points:${cdk}`;
    await this.redis.del(key);
  }

  // ===================================================================
  // 统计和报告方法
  // ===================================================================

  /**
   * 获取积分系统统计
   * @returns {object} 统计信息
   */
  async getPointsStatistics() {
    try {
      const queries = [
        'SELECT COUNT(*) as totalUsers FROM users',
        'SELECT SUM(points) as totalCurrentPoints FROM users',
        'SELECT SUM(initial_points) as totalInitialPoints FROM users',
        'SELECT COUNT(*) as totalTransactions FROM points_transactions',
        'SELECT SUM(ABS(amount)) as totalPointsFlow FROM points_transactions WHERE transaction_type = "deduction"'
      ];

      const results = await Promise.all(
        queries.map(query => this.mysql.execute(query))
      );

      return {
        totalUsers: results[0][0][0].totalUsers,
        totalCurrentPoints: results[1][0][0].totalCurrentPoints || 0,
        totalInitialPoints: results[2][0][0].totalInitialPoints || 0,
        totalUsedPoints: (results[2][0][0].totalInitialPoints || 0) - (results[1][0][0].totalCurrentPoints || 0),
        totalTransactions: results[3][0][0].totalTransactions,
        totalPointsFlow: results[4][0][0].totalPointsFlow || 0,
        averagePointsPerUser: results[0][0][0].totalUsers > 0 ? 
          Math.round((results[1][0][0].totalCurrentPoints || 0) / results[0][0][0].totalUsers) : 0
      };

    } catch (error) {
      throw new Error(`Failed to get statistics: ${error.message}`);
    }
  }
}

// 导出积分引擎类
module.exports = PointsEngine;

