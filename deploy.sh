#!/bin/bash
# ===================================================================
# Cursor Infinity Server - 一键部署脚本（Linux/Mac）
# ===================================================================

set -e  # 遇到错误立即退出

echo "╔════════════════════════════════════════════════════════════╗"
echo "║                                                            ║"
echo "║     🚀 Cursor Infinity Server 一键部署                     ║"
echo "║                                                            ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# 检查Docker是否安装
if ! command -v docker &> /dev/null; then
    echo "❌ Docker 未安装！"
    echo ""
    echo "请先安装Docker："
    echo "  Ubuntu/Debian: curl -fsSL https://get.docker.com | sh"
    echo "  Mac: 下载 Docker Desktop"
    exit 1
fi

# 检查Docker Compose是否安装
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose 未安装！"
    echo ""
    echo "请先安装Docker Compose："
    echo "  sudo curl -L \"https://github.com/docker/compose/releases/latest/download/docker-compose-\$(uname -s)-\$(uname -m)\" -o /usr/local/bin/docker-compose"
    echo "  sudo chmod +x /usr/local/bin/docker-compose"
    exit 1
fi

echo "✅ Docker 版本: $(docker --version)"
echo "✅ Docker Compose 版本: $(docker-compose --version)"
echo ""

# 停止旧容器（如果存在）
echo "📦 停止旧容器..."
docker-compose down 2>/dev/null || true
echo ""

# 构建镜像
echo "🔨 构建Docker镜像..."
docker-compose build
echo ""

# 启动服务
echo "🚀 启动服务..."
docker-compose up -d
echo ""

# 等待服务启动
echo "⏳ 等待服务启动..."
sleep 10
echo ""

# 检查服务状态
echo "📊 服务状态："
docker-compose ps
echo ""

# 健康检查
echo "🏥 健康检查..."
if curl -f http://localhost:8080/health &> /dev/null; then
    echo "✅ HTTP API 服务正常 (端口 8080)"
else
    echo "⚠️  HTTP API 服务可能还在启动中..."
fi

if curl -f http://localhost:9000/health &> /dev/null; then
    echo "✅ 管理后台服务正常 (端口 9000)"
else
    echo "⚠️  管理后台服务可能还在启动中..."
fi
echo ""

# 显示访问信息
echo "╔════════════════════════════════════════════════════════════╗"
echo "║                  ✅ 部署完成！                              ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""
echo "📡 HTTP API 服务: http://localhost:8080"
echo "🛠️  管理后台: http://localhost:9000/admin"
echo "🔑 管理密码: 199411.lin"
echo ""
echo "📋 常用命令："
echo "  查看日志: docker-compose logs -f"
echo "  停止服务: docker-compose down"
echo "  重启服务: docker-compose restart"
echo "  查看状态: docker-compose ps"
echo ""
echo "⚠️  生产环境部署请修改密码！详见 DEPLOYMENT.md"
echo ""

