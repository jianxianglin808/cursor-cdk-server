# 环境变量配置说明

## 如何配置环境变量

Docker Compose 会自动使用 `docker-compose.yml` 中的环境变量配置，无需额外创建 `.env` 文件。

如果需要自定义配置，请修改 `docker-compose.yml` 中的 `environment` 部分。

## 重要配置项

### 数据库密码（必须修改）

```yaml
environment:
  DB_PASSWORD: "your-strong-password-here"      # MySQL密码
  REDIS_PASSWORD: "your-redis-password-here"    # Redis密码
```

### 服务器端口（可选）

```yaml
ports:
  - "8080:8080"   # HTTP API端口
  - "9000:9000"   # 管理后台端口
```

如果端口冲突，可以修改为：
```yaml
ports:
  - "8888:8080"   # 将8080端口映射到主机的8888
  - "9999:9000"   # 将9000端口映射到主机的9999
```

### 加密密钥（生产环境建议修改）

在 `src/config/index.js` 中修改：

```javascript
crypto: {
  hmacKey: 'your-32-character-secret-key-here',
  aesKey: 'your-32-character-aes-key-here',
}
```

## 云服务器环境变量

如果使用云服务（如 Railway、Heroku），可以设置以下环境变量：

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `NODE_ENV` | 运行环境 | `production` |
| `PORT_HTTP` | HTTP API端口 | `8080` |
| `PORT_HTTPS` | HTTPS端口 | `9000` |
| `DB_HOST` | MySQL主机 | `mysql` |
| `DB_PORT` | MySQL端口 | `3306` |
| `DB_USER` | 数据库用户 | `cursor_user` |
| `DB_PASSWORD` | 数据库密码 | `cursor_pass_2024` |
| `DB_NAME` | 数据库名称 | `cursor_infinity` |
| `REDIS_HOST` | Redis主机 | `redis` |
| `REDIS_PORT` | Redis端口 | `6379` |
| `REDIS_PASSWORD` | Redis密码 | `redis_pass_2024` |
| `TZ` | 时区 | `Asia/Shanghai` |

## 安全建议

1. **生产环境必须修改所有默认密码**
2. 使用强密码（至少16位，包含大小写字母、数字、特殊字符）
3. 定期更换密码
4. 不要将密码提交到Git仓库

