-- 添加 access_token_pool 字段到 account_pools 表
-- 用于存储每个账号对应的 accessToken（从账号池.json读取）

ALTER TABLE account_pools 
ADD COLUMN access_token_pool JSON NULL COMMENT 'AccessToken池数组（与邮箱池一一对应）' 
AFTER user_id_pool;

-- 说明：
-- access_token_pool 存储格式: ["eyJhbGci...", "eyJhbGci...", ...]
-- 每个accessToken对应email_pool中相同索引的邮箱
-- 使用这个字段避免每次都从账号池.json重新读取

