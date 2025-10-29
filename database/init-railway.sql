-- ===================================================================
-- Cursor Infinity Server - Railway 数据库初始化脚本
-- 适配 Railway MySQL 默认数据库名
-- ===================================================================

-- 使用 Railway 默认数据库
USE railway;

-- 2. 执行完整表结构

-- 用户表
CREATE TABLE IF NOT EXISTS users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  author_id VARCHAR(20) UNIQUE NOT NULL,
  email VARCHAR(100) NOT NULL,
  cdk VARCHAR(25) UNIQUE NOT NULL,
  cdk_type VARCHAR(20) NOT NULL,
  points INT NOT NULL,
  initial_points INT NOT NULL,
  activated_at TIMESTAMP NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  magic_free_enabled BOOLEAN DEFAULT TRUE,
  is_existing BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 生成的CDK表
CREATE TABLE IF NOT EXISTS generated_cdks (
  id INT PRIMARY KEY AUTO_INCREMENT,
  cdk_code VARCHAR(25) UNIQUE NOT NULL,
  cdk_type VARCHAR(20) NOT NULL,
  batch_id VARCHAR(50) NOT NULL,
  batch_name VARCHAR(100),
  is_used BOOLEAN DEFAULT FALSE,
  used_by VARCHAR(20) NULL,
  used_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cdk_code (cdk_code),
  INDEX idx_cdk_type (cdk_type),
  INDEX idx_batch_id (batch_id),
  INDEX idx_is_used (is_used),
  INDEX idx_created_at (created_at)
);

-- 账号池表
CREATE TABLE IF NOT EXISTS account_pools (
  id INT PRIMARY KEY AUTO_INCREMENT,
  cdk VARCHAR(25) UNIQUE NOT NULL,
  email_pool JSON NOT NULL,
  user_id_pool JSON NOT NULL,
  current_index INT DEFAULT 0,
  total_accounts INT NOT NULL,
  switch_count INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_switch_at TIMESTAMP NULL
);

-- 账号使用记录表（重要！）
CREATE TABLE IF NOT EXISTS account_usage (
  id INT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(100) UNIQUE NOT NULL,
  password VARCHAR(100),
  account_type VARCHAR(50) DEFAULT 'free_trial',
  individual_membership_type VARCHAR(50),
  trial_days_remaining INT DEFAULT 0,
  days_remaining_on_trial INT DEFAULT 0,
  gpt4_usage INT DEFAULT 0,
  claude_usage INT DEFAULT 0,
  total_usage INT DEFAULT 0,
  last_refresh_time TIMESTAMP NULL,
  refresh_status VARCHAR(20),
  refresh_error TEXT,
  register_time VARCHAR(50),
  register_timestamp BIGINT DEFAULT 0,
  auth_info TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email),
  INDEX idx_account_type (account_type),
  INDEX idx_last_refresh (last_refresh_time)
);

-- 设备绑定表
CREATE TABLE IF NOT EXISTS device_bindings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  device_code VARCHAR(71) NOT NULL,
  version VARCHAR(20),
  bound_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_device (user_id, device_code)
);

-- 积分交易记录表
CREATE TABLE IF NOT EXISTS points_transactions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  transaction_type ENUM('switch_account', 'refund', 'adjustment') NOT NULL,
  amount INT NOT NULL,
  balance_before INT NOT NULL,
  balance_after INT NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 文件验证记录表
CREATE TABLE IF NOT EXISTS file_verifications (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  device_code VARCHAR(71) NOT NULL,
  version VARCHAR(20) NOT NULL,
  client_hashes JSON NOT NULL,
  verification_result ENUM('success', 'version_error', 'hash_mismatch') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 系统配置表
CREATE TABLE IF NOT EXISTS system_configs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  config_key VARCHAR(100) UNIQUE NOT NULL,
  config_value TEXT NOT NULL,
  config_type ENUM('string', 'number', 'boolean', 'json') DEFAULT 'string',
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 访问日志表
CREATE TABLE IF NOT EXISTS access_logs (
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

-- 管理员操作日志表
CREATE TABLE IF NOT EXISTS admin_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  admin_token VARCHAR(255) NOT NULL,
  action VARCHAR(50) NOT NULL,
  target_type VARCHAR(50),
  target_id VARCHAR(100),
  details JSON,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_action_time (action, created_at),
  INDEX idx_target (target_type, target_id)
);

-- 插入初始系统配置
INSERT IGNORE INTO system_configs (config_key, config_value, config_type, description) VALUES
('server_status', 'active', 'string', '服务器运行状态'),
('maintenance_mode', 'false', 'boolean', '维护模式开关'),
('max_devices_per_user', '2', 'number', '每用户最大设备数'),
('switch_account_cost', '100', 'number', '无感换号积分消耗'),
('jwt_expires_days', '60', 'number', 'JWT令牌有效期（天）'),
('supported_versions', '["1.1.3","1.2.0-1.6.35"]', 'json', '支持的客户端版本'),
('admin_panel_enabled', 'true', 'boolean', '管理后台启用状态'),
('cdk_generation_enabled', 'true', 'boolean', 'CDK生成功能启用状态'),
('magic_free_limit_enabled', '0', 'number', '免魔法模式限制开关'),
('common_problem_html', '<h3>常见问题</h3><p>请访问官网查看详细帮助文档</p>', 'string', '常见问题HTML内容');

-- 插入示例CDK数据
INSERT IGNORE INTO generated_cdks (cdk_code, cdk_type, batch_id, batch_name, is_used) VALUES
('DAYPRO-DEMO-0001-TEST', 'DAYPRO', 'batch_demo_001', '演示批次', FALSE),
('WEEKPRO-DEMO-0002-TEST', 'WEEKPRO', 'batch_demo_001', '演示批次', FALSE),
('MONTHPRO-DEMO-0003-TEST', 'MONTHPRO', 'batch_demo_001', '演示批次', FALSE);

-- 数据库初始化完成
SELECT 'Railway database initialized successfully!' as status;

-- 显示创建的表
SHOW TABLES;

