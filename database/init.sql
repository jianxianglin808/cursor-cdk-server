-- ===================================================================
-- Cursor Infinity Server 数据库初始化脚本 (更新版)
-- 严格按照架构文件.md精确设计 + 管理后台支持
-- ===================================================================

-- 1. 创建数据库
CREATE DATABASE IF NOT EXISTS cursor_infinity CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE cursor_infinity;

-- 2. 执行完整表结构（从架构文档复制）

-- 用户表 (精确字段)
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  author_id VARCHAR(20) UNIQUE NOT NULL,
  email VARCHAR(100) NOT NULL,                   -- 当前分配的邮箱
  cdk VARCHAR(25) UNIQUE NOT NULL,
  cdk_type VARCHAR(20) NOT NULL,                 -- DAYPRO, WEEKPRO, etc.
  points INT NOT NULL,                           -- 当前积分余额
  initial_points INT NOT NULL,                   -- 初始积分
  activated_at TIMESTAMP NOT NULL,               -- 首次激活时间
  expires_at TIMESTAMP NOT NULL,                 -- 过期时间
  magic_free_enabled BOOLEAN DEFAULT TRUE,      -- 免魔法模式状态
  is_existing BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 生成的CDK表 (管理后台新增)
CREATE TABLE generated_cdks (
  id INT PRIMARY KEY AUTO_INCREMENT,
  cdk_code VARCHAR(25) UNIQUE NOT NULL,          -- CDK码
  cdk_type VARCHAR(20) NOT NULL,                 -- CDK类型
  batch_id VARCHAR(50) NOT NULL,                 -- 批次ID
  batch_name VARCHAR(100),                       -- 批次名称
  is_used BOOLEAN DEFAULT FALSE,                 -- 是否已被使用
  used_by VARCHAR(20) NULL,                      -- 使用者author_id
  used_at TIMESTAMP NULL,                        -- 使用时间
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cdk_code (cdk_code),
  INDEX idx_cdk_type (cdk_type),
  INDEX idx_batch_id (batch_id),
  INDEX idx_is_used (is_used),
  INDEX idx_created_at (created_at)
);

-- 账号池表
CREATE TABLE account_pools (
  id INT PRIMARY KEY AUTO_INCREMENT,
  cdk VARCHAR(25) UNIQUE NOT NULL,
  email_pool JSON NOT NULL,                      -- 邮箱池数组
  user_id_pool JSON NOT NULL,                    -- 用户ID池数组（与邮箱池一一对应）
  current_index INT DEFAULT 0,                   -- 当前使用邮箱索引
  total_accounts INT NOT NULL,                   -- 总邮箱数量
  switch_count INT DEFAULT 0,                    -- 换号次数
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_switch_at TIMESTAMP NULL
);

-- 设备绑定表
CREATE TABLE device_bindings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  device_code VARCHAR(71) NOT NULL,              -- CI_前缀
  version VARCHAR(20),                           -- 插件版本
  bound_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_user_device (user_id, device_code)
);

-- 积分交易记录表
CREATE TABLE points_transactions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  transaction_type ENUM('switch_account', 'refund', 'adjustment') NOT NULL,
  amount INT NOT NULL,                           -- 正数=消耗，负数=退还
  balance_before INT NOT NULL,                   -- 交易前余额
  balance_after INT NOT NULL,                    -- 交易后余额
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 文件验证记录表
CREATE TABLE file_verifications (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  device_code VARCHAR(71) NOT NULL,
  version VARCHAR(20) NOT NULL,
  client_hashes JSON NOT NULL,                  -- 客户端哈希
  verification_result ENUM('success', 'version_error', 'hash_mismatch') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 系统配置表
CREATE TABLE system_configs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  config_key VARCHAR(100) UNIQUE NOT NULL,
  config_value TEXT NOT NULL,
  config_type ENUM('string', 'number', 'boolean', 'json') DEFAULT 'string',
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 访问日志表
CREATE TABLE access_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  endpoint VARCHAR(50) NOT NULL,
  user_id INT NULL,
  device_code VARCHAR(71) NULL,
  ip_address VARCHAR(45),
  user_agent TEXT,
  request_params JSON,
  response_code INT,
  response_time_ms INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_endpoint_time (endpoint, created_at),
  INDEX idx_user_time (user_id, created_at)
);

-- 管理员操作日志表 (新增)
CREATE TABLE admin_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  admin_token VARCHAR(255) NOT NULL,             -- 管理员令牌标识
  action VARCHAR(50) NOT NULL,                   -- 操作类型
  target_type VARCHAR(50),                       -- 目标类型 (cdk, user, config等)
  target_id VARCHAR(100),                        -- 目标ID
  details JSON,                                  -- 操作详情
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_action_time (action, created_at),
  INDEX idx_target (target_type, target_id)
);

-- 3. 创建索引优化
CREATE INDEX idx_users_cdk ON users(cdk);
CREATE INDEX idx_users_author_id ON users(author_id);
CREATE INDEX idx_device_bindings_user_device ON device_bindings(user_id, device_code);
CREATE INDEX idx_points_transactions_user_time ON points_transactions(user_id, created_at);

-- 额外优化索引
CREATE INDEX idx_account_pools_cdk ON account_pools(cdk);
CREATE INDEX idx_users_cdk_type ON users(cdk_type);
CREATE INDEX idx_users_expires_at ON users(expires_at);
CREATE INDEX idx_file_verifications_user_device ON file_verifications(user_id, device_code);
CREATE INDEX idx_system_configs_key ON system_configs(config_key);

-- 4. 创建触发器 - CDK使用状态同步
DELIMITER $$

CREATE TRIGGER update_cdk_used_status
AFTER INSERT ON users
FOR EACH ROW
BEGIN
  UPDATE generated_cdks 
  SET is_used = TRUE, 
      used_by = NEW.author_id, 
      used_at = NEW.created_at 
  WHERE cdk_code = NEW.cdk;
END$$

DELIMITER ;

-- 5. 插入初始系统配置
INSERT INTO system_configs (config_key, config_value, config_type, description) VALUES
('server_status', 'active', 'string', '服务器运行状态'),
('maintenance_mode', 'false', 'boolean', '维护模式开关'),
('max_devices_per_user', '2', 'number', '每用户最大设备数'),
('switch_account_cost', '100', 'number', '无感换号积分消耗'),
('jwt_expires_days', '60', 'number', 'JWT令牌有效期（天）'),
('supported_versions', '["1.1.3","1.2.0-1.6.35"]', 'json', '支持的客户端版本'),
('admin_panel_enabled', 'true', 'boolean', '管理后台启用状态'),
('cdk_generation_enabled', 'true', 'boolean', 'CDK生成功能启用状态'),
('magic_free_limit_enabled', '0', 'number', '免魔法模式限制开关（0=不限制，1=限制）');

-- 6. 插入示例CDK数据 (可选)
INSERT INTO generated_cdks (cdk_code, cdk_type, batch_id, batch_name, is_used) VALUES
('DAYPRO-1A2B-3C4D-5E6F', 'DAYPRO', 'batch_demo_001', '演示批次', FALSE),
('WEEKPRO-2B3C-4D5E-6F7G', 'WEEKPRO', 'batch_demo_001', '演示批次', FALSE),
('MONTHPRO-3C4D-5E6F-7G8H', 'MONTHPRO', 'batch_demo_001', '演示批次', FALSE);

-- 7. 创建视图 - CDK统计视图
CREATE VIEW v_cdk_stats AS
SELECT 
  cdk_type,
  COUNT(*) as total_count,
  SUM(CASE WHEN is_used = TRUE THEN 1 ELSE 0 END) as used_count,
  SUM(CASE WHEN is_used = FALSE THEN 1 ELSE 0 END) as unused_count,
  MIN(created_at) as first_generated,
  MAX(created_at) as last_generated
FROM generated_cdks
GROUP BY cdk_type;

-- 8. 创建存储过程 - 批量生成CDK
DELIMITER $$

CREATE PROCEDURE GenerateCDKBatch(
  IN p_cdk_type VARCHAR(20),
  IN p_quantity INT,
  IN p_batch_name VARCHAR(100)
)
BEGIN
  DECLARE i INT DEFAULT 0;
  DECLARE v_batch_id VARCHAR(50);
  DECLARE v_cdk_code VARCHAR(25);
  
  -- 生成批次ID
  SET v_batch_id = CONCAT('batch_', UNIX_TIMESTAMP(), '_', SUBSTRING(MD5(RAND()), 1, 8));
  
  -- 循环生成CDK
  WHILE i < p_quantity DO
    -- 生成CDK码 (简化版本，实际应该在应用层生成)
    SET v_cdk_code = CONCAT(p_cdk_type, '-', 
                           UPPER(SUBSTRING(MD5(RAND()), 1, 4)), '-',
                           UPPER(SUBSTRING(MD5(RAND()), 1, 4)), '-',
                           UPPER(SUBSTRING(MD5(RAND()), 1, 4)));
    
    INSERT INTO generated_cdks (cdk_code, cdk_type, batch_id, batch_name, is_used)
    VALUES (v_cdk_code, p_cdk_type, v_batch_id, p_batch_name, FALSE);
    
    SET i = i + 1;
  END WHILE;
  
  -- 返回批次信息
  SELECT v_batch_id as batch_id, p_quantity as generated_count;
END$$

DELIMITER ;

-- 数据库初始化完成
SELECT 'Database cursor_infinity initialized successfully with admin panel support!' as status;

-- 显示表结构统计
SELECT 
  'Tables Created' as category,
  COUNT(*) as count
FROM information_schema.tables 
WHERE table_schema = 'cursor_infinity';

SELECT 
  'Indexes Created' as category,
  COUNT(*) as count
FROM information_schema.statistics 
WHERE table_schema = 'cursor_infinity';

-- 显示CDK类型配置参考
SELECT '======================== CDK类型配置参考 ========================' as info;
SELECT 'DAYPRO: 1天Pro版 - 5账号, 500积分, 免魔法' as type_info
UNION ALL SELECT 'WEEKPRO: 7天Pro版 - 35账号, 3500积分, 免魔法'
UNION ALL SELECT 'MONTHPRO: 30天Pro版 - 150账号, 15000积分, 免魔法+MAX'
UNION ALL SELECT 'QUARTERPRO: 90天Pro版 - 450账号, 45000积分, 免魔法+MAX'
UNION ALL SELECT 'DAY: 1天普通版 - 5账号, 500积分'
UNION ALL SELECT 'WEEK: 7天普通版 - 35账号, 3500积分'
UNION ALL SELECT 'MONTH: 30天普通版 - 150账号, 15000积分, MAX'
UNION ALL SELECT 'QUARTER: 90天普通版 - 450账号, 45000积分, MAX';