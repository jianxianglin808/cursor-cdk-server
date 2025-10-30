@echo off
chcp 65001 >nul
echo.
echo ================================================
echo   Railway 服务器部署脚本
echo ================================================
echo.
echo 正在部署修复后的代码到 Railway...
echo.

cd /d "%~dp0"

echo 步骤 1: 检查修改
git status
echo.

echo 步骤 2: 部署到 Railway
railway up
echo.

if %ERRORLEVEL% EQU 0 (
    echo ================================================
    echo ✅ 部署成功！
    echo ================================================
    echo.
    echo 修复内容：
    echo - 刷新账号功能的数据库字段错误已修复
    echo - 将 WHERE email 改为 WHERE account_email
    echo.
    echo 现在可以在管理后台测试"刷新选中账号"功能了！
    echo.
) else (
    echo ================================================
    echo ❌ 部署失败！
    echo ================================================
    echo.
    echo 可能的原因：
    echo 1. 未登录 Railway，请先运行: railway login
    echo 2. 未链接项目，请先运行: railway link
    echo.
)

pause

