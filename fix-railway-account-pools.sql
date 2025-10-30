-- 修复 Railway 数据库的 account_pools 表结构
-- 添加缺失的字段

USE railway;

-- 查看当前表结构
DESCRIBE account_pools;

-- 添加缺失的字段（如果不存在）
ALTER TABLE account_pools 
ADD COLUMN IF NOT EXISTS cdk_type VARCHAR(20) AFTER cdk;

-- 查看修改后的表结构
DESCRIBE account_pools;

-- 确认修复
SELECT 'account_pools 表结构已修复' AS status;

