-- ===================================================================
-- 为 Railway account_usage 表添加订阅信息和使用量字段
-- ===================================================================

USE railway;

-- 添加订阅信息和使用量相关字段（每个字段单独一条语句）
ALTER TABLE account_usage ADD COLUMN account_type VARCHAR(50) DEFAULT 'free_trial' AFTER account_password;
ALTER TABLE account_usage ADD COLUMN individual_membership_type VARCHAR(50) AFTER account_type;
ALTER TABLE account_usage ADD COLUMN trial_days_remaining INT DEFAULT 0 AFTER individual_membership_type;
ALTER TABLE account_usage ADD COLUMN days_remaining_on_trial INT DEFAULT 0 AFTER trial_days_remaining;
ALTER TABLE account_usage ADD COLUMN gpt4_usage INT DEFAULT 0 AFTER days_remaining_on_trial;
ALTER TABLE account_usage ADD COLUMN claude_usage INT DEFAULT 0 AFTER gpt4_usage;
ALTER TABLE account_usage ADD COLUMN total_usage INT DEFAULT 0 AFTER claude_usage;
ALTER TABLE account_usage ADD COLUMN last_refresh_time TIMESTAMP NULL AFTER total_usage;
ALTER TABLE account_usage ADD COLUMN refresh_status VARCHAR(20) AFTER last_refresh_time;
ALTER TABLE account_usage ADD COLUMN refresh_error TEXT AFTER refresh_status;
ALTER TABLE account_usage ADD COLUMN register_time VARCHAR(50) AFTER refresh_error;
ALTER TABLE account_usage ADD COLUMN register_timestamp BIGINT DEFAULT 0 AFTER register_time;
ALTER TABLE account_usage ADD COLUMN auth_info TEXT AFTER register_timestamp;

-- 添加索引以提高查询性能
CREATE INDEX idx_account_type ON account_usage(account_type);
CREATE INDEX idx_refresh_status ON account_usage(refresh_status);
CREATE INDEX idx_last_refresh ON account_usage(last_refresh_time);

SELECT '订阅信息字段添加成功！' as status;
