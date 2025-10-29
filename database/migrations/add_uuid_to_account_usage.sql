-- 为 account_usage 表添加 uuid 字段
-- UUID 标准格式: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx (36字符)
-- 每个账号分配时生成唯一UUID，跟随账号一起使用

-- 检查字段是否已存在，如果不存在则添加
ALTER TABLE account_usage 
ADD COLUMN IF NOT EXISTS uuid VARCHAR(36) DEFAULT NULL COMMENT '账号UUID（标准格式36字符）';

-- 为字段添加索引（可选，提升查询性能）
CREATE INDEX IF NOT EXISTS idx_account_usage_uuid ON account_usage(uuid);

-- 为已存在的账号生成UUID（如果uuid为空）
UPDATE account_usage 
SET uuid = UUID() 
WHERE uuid IS NULL OR uuid = '';

-- 查看更新结果
SELECT 
    id, 
    account_email, 
    uuid,
    machine_id,
    mac_machine_id,
    status
FROM account_usage 
LIMIT 10;

