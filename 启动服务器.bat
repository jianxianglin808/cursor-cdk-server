@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title Cursor Infinity Server - 启动器选择
color 0B

:menu
cls
echo.
echo ╔════════════════════════════════════════════════════════════╗
echo ║                                                            ║
echo ║          🚀 Cursor Infinity Server 启动器选择              ║
echo ║                                                            ║
echo ╚════════════════════════════════════════════════════════════╝
echo.
echo.
echo  请选择启动方式:
echo.
echo  [1] 批处理启动 (start.bat)          - 简单快速
echo  [2] PowerShell 启动 (start.ps1)     - 推荐使用
echo  [3] Node.js 完整启动                - 功能最全
echo.
echo  [4] 查看使用说明
echo  [5] 退出
echo.
echo ────────────────────────────────────────────────────────────
echo.

set /p choice=请输入选项 (1-5): 

if "%choice%"=="1" goto bat_start
if "%choice%"=="2" goto ps_start
if "%choice%"=="3" goto node_start
if "%choice%"=="4" goto show_help
if "%choice%"=="5" goto exit
goto invalid

:bat_start
echo.
echo 正在使用批处理方式启动...
echo.
call start.bat
goto menu

:ps_start
echo.
echo 正在使用 PowerShell 方式启动...
echo.
powershell -ExecutionPolicy Bypass -File start.ps1
goto menu

:node_start
echo.
echo 正在使用 Node.js 完整方式启动...
echo.
node 一键启动服务器脚本.js
goto menu

:show_help
echo.
echo 正在打开使用说明...
start 启动器使用说明.md
timeout /t 2 /nobreak >nul
goto menu

:invalid
echo.
echo ✗ 无效的选项，请输入 1-5
timeout /t 2 /nobreak >nul
goto menu

:exit
echo.
echo 感谢使用 Cursor Infinity Server！
timeout /t 1 /nobreak >nul
exit


