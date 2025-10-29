@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title Cursor Infinity Server
color 0A

echo.
echo ========================================
echo   Cursor Infinity Server 启动器
echo ========================================
echo.

cd /d "%~dp0"

:: 定义端口
set HTTP_PORT=8080
set ADMIN_PORT=9000

echo [1/3] 检查端口占用情况...
echo.

:: 检查并关闭 8080 端口占用
echo 检查 HTTP API 端口 %HTTP_PORT%...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%HTTP_PORT% " ^| findstr "LISTENING"') do (
    if not "%%a"=="" (
        echo    发现进程 PID: %%a 占用端口 %HTTP_PORT%
        echo    正在关闭进程...
        taskkill /PID %%a /F >nul 2>&1
        if !errorlevel! equ 0 (
            echo    ✓ 已关闭进程 %%a
        ) else (
            echo    ✗ 关闭进程失败，可能需要管理员权限
        )
    )
)

:: 检查并关闭 9000 端口占用
echo 检查管理后台端口 %ADMIN_PORT%...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%ADMIN_PORT% " ^| findstr "LISTENING"') do (
    if not "%%a"=="" (
        echo    发现进程 PID: %%a 占用端口 %ADMIN_PORT%
        echo    正在关闭进程...
        taskkill /PID %%a /F >nul 2>&1
        if !errorlevel! equ 0 (
            echo    ✓ 已关闭进程 %%a
        ) else (
            echo    ✗ 关闭进程失败，可能需要管理员权限
        )
    )
)

echo.
echo [2/3] 等待端口释放...
timeout /t 2 /nobreak >nul
echo    ✓ 端口已就绪
echo.

echo [3/3] 启动服务器...
echo    - HTTP API 端口: %HTTP_PORT%
echo    - 管理后台端口: %ADMIN_PORT%
echo.
echo ========================================
echo.

node src/server.js

if errorlevel 1 (
    echo.
    echo ========================================
    echo   ✗ 服务器启动失败！
    echo ========================================
    echo.
    echo 可能的原因：
    echo   1. Node.js 未安装
    echo   2. 依赖包未安装（请运行 npm install）
    echo   3. 端口仍被占用
    echo   4. 数据库连接失败
    echo.
    pause
    exit /b 1
)

echo.
echo ========================================
echo   服务器已停止
echo ========================================
pause

