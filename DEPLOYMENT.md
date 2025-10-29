# 🚀 Cursor Infinity Server 部署指南

## 📋 目录
- [Docker 部署（推荐）](#docker-部署推荐)
- [云服务器部署](#云服务器部署)
- [生产环境配置](#生产环境配置)
- [常见问题](#常见问题)

---

## 🐳 Docker 部署（推荐）

### 前置要求
- Docker 20.10+
- Docker Compose 2.0+
- 2GB+ 可用内存

### 一键启动（最简单）

```bash
# 1. 克隆/上传项目到服务器
cd cursor-infinity-server

# 2. 启动所有服务（Node.js + MySQL + Redis）
docker-compose up -d

# 3. 查看日志
docker-compose logs -f app

# 4. 检查服务状态
docker-compose ps
```

### 访问服务
- **HTTP API**: http://your-server:8080
- **管理后台**: http://your-server:9000/admin
- **健康检查**: http://your-server:8080/health

### 常用命令

```bash
# 停止服务
docker-compose down

# 停止并删除数据卷（完全清理）
docker-compose down -v

# 重启服务
docker-compose restart

# 查看实时日志
docker-compose logs -f

# 进入容器
docker exec -it cursor-infinity-server sh

# 查看数据库
docker exec -it cursor-mysql mysql -u cursor_user -pcursor_pass_2024 cursor_infinity
```

---

## ☁️ 云服务器部署

### 方案1：阿里云/腾讯云 ECS（推荐）

#### 1. 购买服务器
- **配置建议**: 2核4GB内存，40GB硬盘
- **操作系统**: Ubuntu 22.04 / CentOS 8
- **带宽**: 3Mbps+

#### 2. 安装Docker

```bash
# Ubuntu/Debian
curl -fsSL https://get.docker.com | sh
sudo systemctl start docker
sudo systemctl enable docker

# 安装Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose
```

#### 3. 上传项目

```bash
# 方式1：使用git（推荐）
git clone <your-repo-url>
cd cursor-infinity-server

# 方式2：使用scp上传
scp -r ./cursor-infinity-server root@your-server:/opt/
```

#### 4. 配置环境变量（可选）

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑配置（修改密码等敏感信息）
nano .env
```

#### 5. 启动服务

```bash
docker-compose up -d
```

#### 6. 配置防火墙

```bash
# 开放端口
sudo ufw allow 8080/tcp   # HTTP API
sudo ufw allow 9000/tcp   # 管理后台
sudo ufw enable
```

#### 7. 配置域名（可选）

使用 Nginx 反向代理：

```nginx
# /etc/nginx/sites-available/cursor-infinity
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}

server {
    listen 80;
    server_name admin.yourdomain.com;

    location / {
        proxy_pass http://localhost:9000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

启用配置：
```bash
sudo ln -s /etc/nginx/sites-available/cursor-infinity /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

### 方案2：Railway.app（最简单）

#### 1. 准备项目
确保项目根目录有以下文件：
- `Dockerfile`
- `railway.json`（如果需要）

#### 2. 部署步骤
1. 访问 https://railway.app
2. 点击 "Start a New Project"
3. 选择 "Deploy from GitHub repo"
4. 选择你的仓库
5. 添加环境变量（从 `.env.example` 复制）
6. 添加 MySQL 和 Redis 插件
7. 点击 Deploy

#### 3. 配置数据库连接
Railway会自动设置以下环境变量：
- `DATABASE_URL`
- `REDIS_URL`

需要在代码中适配这些变量。

---

### 方案3：AWS EC2

#### 1. 创建EC2实例
- **实例类型**: t3.medium (2核4GB)
- **AMI**: Amazon Linux 2 / Ubuntu 22.04
- **安全组**: 开放 8080, 9000 端口

#### 2. 连接服务器

```bash
ssh -i your-key.pem ec2-user@your-instance-ip
```

#### 3. 安装Docker（同上）

#### 4. 部署（同阿里云步骤）

---

## 🔒 生产环境配置

### 1. 修改默认密码

编辑 `docker-compose.yml` 或 `.env`：

```yaml
environment:
  DB_PASSWORD: "your-strong-password-here"
  REDIS_PASSWORD: "your-redis-password-here"
  ADMIN_PASSWORD: "your-admin-password-here"
```

### 2. 启用HTTPS（推荐）

使用 Let's Encrypt 免费证书：

```bash
# 安装certbot
sudo apt install certbot python3-certbot-nginx

# 获取证书
sudo certbot --nginx -d api.yourdomain.com -d admin.yourdomain.com

# 自动续期
sudo certbot renew --dry-run
```

### 3. 配置日志轮转

创建 `/etc/logrotate.d/cursor-infinity`：

```
/opt/cursor-infinity-server/logs/*.log {
    daily
    rotate 30
    compress
    delaycompress
    notifempty
    create 0640 node node
    sharedscripts
}
```

### 4. 监控和告警

使用 Docker 健康检查 + 外部监控工具（如 UptimeRobot）

---

## 🔧 数据库管理

### 备份数据库

```bash
# 手动备份
docker exec cursor-mysql mysqldump -u cursor_user -pcursor_pass_2024 cursor_infinity > backup_$(date +%Y%m%d).sql

# 自动备份（添加到crontab）
0 2 * * * cd /opt/cursor-infinity-server && docker exec cursor-mysql mysqldump -u cursor_user -pcursor_pass_2024 cursor_infinity | gzip > backups/backup_$(date +\%Y\%m\%d).sql.gz
```

### 恢复数据库

```bash
# 从备份恢复
docker exec -i cursor-mysql mysql -u cursor_user -pcursor_pass_2024 cursor_infinity < backup.sql
```

### 查看数据库

```bash
# 进入MySQL容器
docker exec -it cursor-mysql mysql -u cursor_user -pcursor_pass_2024 cursor_infinity

# 查看表
SHOW TABLES;

# 查看用户数据
SELECT * FROM users LIMIT 10;
```

---

## 🐛 常见问题

### 1. 容器无法启动

```bash
# 查看详细日志
docker-compose logs app

# 检查端口占用
sudo netstat -tulpn | grep -E '8080|9000|3306|6379'
```

### 2. 数据库连接失败

- 检查 MySQL 容器是否健康：`docker-compose ps`
- 查看 MySQL 日志：`docker-compose logs mysql`
- 验证密码是否正确

### 3. 内存不足

```bash
# 增加Docker内存限制
# 编辑 docker-compose.yml
services:
  app:
    mem_limit: 1g
  mysql:
    mem_limit: 512m
  redis:
    mem_limit: 256m
```

### 4. 性能优化

```yaml
# docker-compose.yml 性能优化
services:
  mysql:
    command: >
      --innodb-buffer-pool-size=512M
      --max_connections=500
      --query_cache_size=32M
```

---

## 📊 监控和维护

### 查看资源使用

```bash
# 查看容器资源使用
docker stats

# 查看磁盘使用
docker system df

# 清理无用镜像
docker system prune -a
```

### 日志管理

```bash
# 查看最近100行日志
docker-compose logs --tail=100 app

# 实时跟踪日志
docker-compose logs -f --tail=50 app

# 清理日志（Docker会自动轮转）
docker container prune
```

---

## 🆘 技术支持

如遇问题，请提供以下信息：
1. 操作系统版本
2. Docker版本：`docker --version`
3. 完整错误日志：`docker-compose logs`
4. 服务器配置（CPU/内存/硬盘）

---

## 📝 更新日志

### v1.0.0 (2024-10-29)
- ✅ 初始版本
- ✅ Docker Compose 一键部署
- ✅ MySQL + Redis 集成
- ✅ 健康检查机制
- ✅ 生产环境优化

---

**部署成功后，请访问管理后台配置CDK和账号池！**

