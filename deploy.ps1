# ===================================================================
# Cursor Infinity Server - 一键部署脚本（Windows PowerShell）
# ===================================================================

$ErrorActionPreference = "Stop"

Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║                                                            ║" -ForegroundColor Cyan
Write-Host "║     🚀 Cursor Infinity Server 一键部署                     ║" -ForegroundColor Cyan
Write-Host "║                                                            ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# 检查Docker是否安装
try {
    $dockerVersion = docker --version
    Write-Host "✅ Docker 版本: $dockerVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Docker 未安装！" -ForegroundColor Red
    Write-Host ""
    Write-Host "请先安装 Docker Desktop for Windows" -ForegroundColor Yellow
    Write-Host "下载地址: https://www.docker.com/products/docker-desktop" -ForegroundColor Yellow
    exit 1
}

# 检查Docker Compose是否安装
try {
    $composeVersion = docker-compose --version
    Write-Host "✅ Docker Compose 版本: $composeVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Docker Compose 未安装！" -ForegroundColor Red
    exit 1
}
Write-Host ""

# 停止旧容器（如果存在）
Write-Host "📦 停止旧容器..." -ForegroundColor Yellow
docker-compose down 2>$null
Write-Host ""

# 构建镜像
Write-Host "🔨 构建Docker镜像..." -ForegroundColor Yellow
docker-compose build
Write-Host ""

# 启动服务
Write-Host "🚀 启动服务..." -ForegroundColor Yellow
docker-compose up -d
Write-Host ""

# 等待服务启动
Write-Host "⏳ 等待服务启动..." -ForegroundColor Yellow
Start-Sleep -Seconds 10
Write-Host ""

# 检查服务状态
Write-Host "📊 服务状态：" -ForegroundColor Cyan
docker-compose ps
Write-Host ""

# 健康检查
Write-Host "🏥 健康检查..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:8080/health" -UseBasicParsing -ErrorAction SilentlyContinue
    if ($response.StatusCode -eq 200) {
        Write-Host "✅ HTTP API 服务正常 (端口 8080)" -ForegroundColor Green
    }
} catch {
    Write-Host "⚠️  HTTP API 服务可能还在启动中..." -ForegroundColor Yellow
}

try {
    $response = Invoke-WebRequest -Uri "http://localhost:9000/health" -UseBasicParsing -ErrorAction SilentlyContinue
    if ($response.StatusCode -eq 200) {
        Write-Host "✅ 管理后台服务正常 (端口 9000)" -ForegroundColor Green
    }
} catch {
    Write-Host "⚠️  管理后台服务可能还在启动中..." -ForegroundColor Yellow
}
Write-Host ""

# 显示访问信息
Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║                  ✅ 部署完成！                              ║" -ForegroundColor Green
Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Green
Write-Host ""
Write-Host "📡 HTTP API 服务: http://localhost:8080" -ForegroundColor Cyan
Write-Host "🛠️  管理后台: http://localhost:9000/admin" -ForegroundColor Cyan
Write-Host "🔑 管理密码: 199411.lin" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 常用命令：" -ForegroundColor Yellow
Write-Host "  查看日志: docker-compose logs -f"
Write-Host "  停止服务: docker-compose down"
Write-Host "  重启服务: docker-compose restart"
Write-Host "  查看状态: docker-compose ps"
Write-Host ""
Write-Host "⚠️  生产环境部署请修改密码！详见 DEPLOYMENT.md" -ForegroundColor Red
Write-Host ""

