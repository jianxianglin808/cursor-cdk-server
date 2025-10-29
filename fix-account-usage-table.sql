-- 修复account_usage表结构
-- 先删除旧表，然后创建新表

DROP TABLE IF EXISTS account_usage;

CREATE TABLE account_usage (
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

