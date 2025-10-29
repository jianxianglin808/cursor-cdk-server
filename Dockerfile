# ===================================================================
# Cursor Infinity Server - Dockerfile
# Node.js 20 + Alpine Linux (轻量化生产镜像)
# ===================================================================

FROM node:20-alpine

# 设置工作目录
WORKDIR /app

# 安装必要的系统依赖
RUN apk add --no-cache \
    tini \
    tzdata \
    openssl \
    ca-certificates

# 设置时区为上海（中国标准时间）
ENV TZ=Asia/Shanghai
RUN ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone

# 复制 package.json 和 package-lock.json（利用Docker缓存）
COPY package*.json ./

# 安装生产依赖（不安装devDependencies）
RUN npm install --only=production --silent && \
    npm cache clean --force

# 复制应用代码
COPY . .

# 创建必要的目录
RUN mkdir -p logs certs && \
    chown -R node:node /app

# 生成自签名SSL证书（如果不存在）
RUN if [ ! -f certs/server.pfx ]; then \
        cd certs && \
        openssl req -x509 -newkey rsa:4096 -keyout server.key -out server.crt \
            -days 365 -nodes -subj "/CN=localhost" && \
        openssl pkcs12 -export -out server.pfx -inkey server.key -in server.crt -passout pass:cursor-infinity-ssl; \
    fi

# 切换到非root用户（安全最佳实践）
USER node

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:8080/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# 暴露端口
EXPOSE 8080 9000

# 使用 tini 作为 init 进程（优雅处理信号）
ENTRYPOINT ["/sbin/tini", "--"]

# 启动应用
CMD ["node", "src/server.js"]

