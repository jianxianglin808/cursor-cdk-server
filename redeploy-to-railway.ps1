# 重新部署到Railway的PowerShell脚本

$ErrorActionPreference = "Stop"
$env:RAILWAY_TOKEN = "bb6098fc-8c08-4624-ada6-9cfeda5cd1af"

Write-Host "🚂 开始重新部署到Railway..." -ForegroundColor Cyan
Write-Host ""

# 设置工作目录
Set-Location "D:\测试版本\cursor-infinity-N1-6.1\本地服务器\cursor-infinity-server"

# 确认已链接项目
Write-Host "📡 检查Railway项目连接..." -ForegroundColor Yellow
$whoami = railway whoami 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Railway未登录" -ForegroundColor Red
    exit 1
}
Write-Host "✅ 已登录: $whoami" -ForegroundColor Green
Write-Host ""

# 从GitHub仓库部署
Write-Host "📦 从GitHub仓库创建新服务..." -ForegroundColor Yellow
Write-Host "   仓库: jianxianglin808/nity-server" -ForegroundColor Cyan
Write-Host ""
Write-Host "⚠️  请注意：这个命令需要手动操作" -ForegroundColor Yellow
Write-Host "   建议使用Railway网页界面操作更可靠" -ForegroundColor Yellow
Write-Host ""

# 显示操作指南
Write-Host "📋 手动操作步骤：" -ForegroundColor Cyan
Write-Host "   1. 访问: https://railway.app/project/55e49ef0-1129-47fe-8dbc-b19649c82f93" -ForegroundColor White
Write-Host "   2. 点击 '+ New' → 'GitHub Repo'" -ForegroundColor White
Write-Host "   3. 选择 'jianxianglin808/nity-server'" -ForegroundColor White
Write-Host "   4. Railway会自动检测Dockerfile并部署" -ForegroundColor White
Write-Host "   5. 等待部署完成（5-10分钟）" -ForegroundColor White
Write-Host ""
Write-Host "   然后添加数据库：" -ForegroundColor White
Write-Host "   6. 点击 '+ New' → 'Database' → 'Add MySQL'" -ForegroundColor White
Write-Host "   7. 点击 '+ New' → 'Database' → 'Add Redis'" -ForegroundColor White
Write-Host ""

# 询问是否继续
$continue = Read-Host "是否要打开Railway网页？(Y/N)"
if ($continue -eq "Y" -or $continue -eq "y") {
    Start-Process "https://railway.app/project/55e49ef0-1129-47fe-8dbc-b19649c82f93"
    Write-Host "✅ 已打开Railway项目页面" -ForegroundColor Green
} else {
    Write-Host "ℹ️  您可以稍后手动访问Railway部署" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "完成部署后，运行以下命令测试：" -ForegroundColor Cyan
Write-Host "   node ../../../端点测试文件/test_railway_final.js" -ForegroundColor White

