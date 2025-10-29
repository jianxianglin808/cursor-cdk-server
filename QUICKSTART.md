# 🚀 快速开始

## 📦 本地测试（最简单）

### Windows

```powershell
# PowerShell运行
.\deploy.ps1
```

### Linux/Mac

```bash
# 添加执行权限
chmod +x deploy.sh

# 运行部署脚本
./deploy.sh
```

### 手动部署

```bash
docker-compose up -d
```

---

## ☁️ 云端部署推荐

### 1️⃣ 阿里云/腾讯云 ECS（国内首选）⭐⭐⭐⭐⭐

**优势：** 稳定、快速、完全控制

**步骤：**
```bash
# 1. 连接服务器
ssh root@your-server-ip

# 2. 安装Docker
curl -fsSL https://get.docker.com | sh

# 3. 上传项目
scp -r ./cursor-infinity-server root@your-server:/opt/

# 4. 启动服务
cd /opt/cursor-infinity-server
docker-compose up -d

# 5. 开放防火墙
ufw allow 8080/tcp
ufw allow 9000/tcp
```

**访问地址：**
- API: `http://your-server-ip:8080`
- 管理后台: `http://your-server-ip:9000/admin`

**预估成本：** ¥60-150/月（2核4G）

---

### 2️⃣ Railway（国际最简单）⭐⭐⭐⭐

**优势：** 一键部署，自动HTTPS

**步骤：**
1. 访问 https://railway.app
2. 连接GitHub仓库
3. 选择项目
4. 添加MySQL和Redis插件
5. 点击 Deploy

**预估成本：** $5-20/月

---

### 3️⃣ AWS EC2（国际稳定）⭐⭐⭐⭐

**优势：** 免费试用1年

**步骤：**
```bash
# 同阿里云部署步骤
```

---

### 4️⃣ Render.com（免费方案）⭐⭐⭐

**优势：** 有免费额度

**步骤：**
1. 访问 https://render.com
2. 创建 Web Service
3. 连接仓库
4. 添加 PostgreSQL 和 Redis
5. 部署

---

## 🔧 配置修改

### 修改端口

编辑 `docker-compose.yml`：

```yaml
ports:
  - "8888:8080"  # 改为8888端口
  - "9999:9000"  # 改为9999端口
```

### 修改密码

编辑 `docker-compose.yml`：

```yaml
environment:
  DB_PASSWORD: "your-strong-password"
  REDIS_PASSWORD: "your-redis-password"
  ADMIN_PASSWORD: "your-admin-password"
```

### 添加域名

使用Nginx反向代理：

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;
    
    location / {
        proxy_pass http://localhost:8080;
        proxy_set_header Host $host;
    }
}
```

---

## 📊 验证部署

### 健康检查

```bash
# API服务
curl http://localhost:8080/health

# 管理后台
curl http://localhost:9000/health
```

### 查看日志

```bash
# 实时日志
docker-compose logs -f

# 最近100行
docker-compose logs --tail=100

# 只看应用日志
docker-compose logs -f app
```

### 查看服务状态

```bash
docker-compose ps
```

---

## 🆘 常见问题

### 端口被占用

```bash
# 查看占用端口的进程
netstat -tulpn | grep 8080

# 或者修改端口（见上方"修改端口"）
```

### 容器无法启动

```bash
# 查看详细错误
docker-compose logs app

# 重新构建
docker-compose build --no-cache
docker-compose up -d
```

### 数据库连接失败

```bash
# 检查MySQL容器
docker-compose ps mysql

# 查看MySQL日志
docker-compose logs mysql

# 重启MySQL
docker-compose restart mysql
```

---

## 🎯 下一步

1. ✅ 访问管理后台：http://localhost:9000/admin
2. ✅ 登录密码：`199411.lin`
3. ✅ 生成CDK码
4. ✅ 配置账号池
5. ✅ 测试API接口

---

## 📚 完整文档

- 详细部署指南：[DEPLOYMENT.md](./DEPLOYMENT.md)
- 环境变量配置：[ENV_CONFIG.md](./ENV_CONFIG.md)
- 项目说明：[README.md](./README.md)

---

**🎉 部署成功后，记得修改默认密码！**

