@echo off
chcp 65001 > nul
echo ========================================
echo Railway 部署脚本
echo ========================================
echo.

cd /d "%~dp0"

echo 📝 步骤 1: 链接 Railway 项目
echo.
railway link
echo.

if errorlevel 1 (
    echo ❌ 链接项目失败！请检查：
    echo    1. 是否已经运行 railway login
    echo    2. 项目名称是否正确
    pause
    exit /b 1
)

echo.
echo ✅ 项目链接成功！
echo.
echo 📤 步骤 2: 开始部署到 Railway...
echo.

railway up

echo.
echo ========================================
if errorlevel 1 (
    echo ❌ 部署失败！请检查错误信息
) else (
    echo ✅ 部署成功！
    echo.
    echo 🎉 修复已部署到 Railway！
    echo.
    echo 📋 请验证以下功能：
    echo    1. 刷新选中账号
    echo    2. 刷新Token
    echo    3. 批量删除
    echo.
    echo 🌐 管理后台: https://nity-server-production.up.railway.app/admin/
)
echo ========================================
echo.
pause

