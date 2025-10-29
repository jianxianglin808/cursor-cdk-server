-- 添加免魔法模式限制配置项
-- 修复免魔法功能不工作的问题

-- 检查配置项是否已存在，如果不存在则插入
INSERT INTO system_configs (config_key, config_value, config_type, description)
SELECT 'magic_free_limit_enabled', '0', 'number', '免魔法模式限制开关（0=不限制，1=限制）'
WHERE NOT EXISTS (
    SELECT 1 FROM system_configs WHERE config_key = 'magic_free_limit_enabled'
);

-- 如果已存在，更新为0（不限制）
UPDATE system_configs 
SET config_value = '0', 
    config_type = 'number',
    description = '免魔法模式限制开关（0=不限制，1=限制）'
WHERE config_key = 'magic_free_limit_enabled';

-- 验证配置
SELECT 
    config_key, 
    config_value, 
    config_type, 
    description 
FROM system_configs 
WHERE config_key = 'magic_free_limit_enabled';

