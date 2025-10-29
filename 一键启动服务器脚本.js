#!/usr/bin/env node
// 🚀 Cursor Infinity Server 一键启动脚本
// 支持跨平台运行，自动检查环境和依赖

const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const util = require('util');

const execAsync = util.promisify(exec);

// 配置
const CONFIG = {
    HTTP_PORT: process.env.PORT_HTTP || 8080,
    HTTPS_PORT: process.env.PORT_HTTPS || 9000,
    NODE_ENV: process.env.NODE_ENV || 'production',
    HTTPS_DISABLED: false  // 启用HTTPS服务器（管理后台需要）
};

// 控制台输出工具
const log = {
    info: (msg) => console.log(`ℹ️  ${msg}`),
    success: (msg) => console.log(`✅ ${msg}`),
    warning: (msg) => console.log(`⚠️  ${msg}`),
    error: (msg) => console.log(`❌ ${msg}`),
    title: (msg) => {
        console.log('\n' + '='.repeat(50));
        console.log(`🚀 ${msg}`);
        console.log('='.repeat(50));
    }
};

// 检查端口是否被占用，并返回占用该端口的PID
async function getPortOccupyingPID(port) {
    try {
        const { stdout } = await execAsync(`netstat -ano | findstr :${port}`);
        if (stdout.trim() === '') {
            return null; // 端口未被占用
        }
        
        // 解析 netstat 输出，提取 PID
        // 输出格式: TCP    0.0.0.0:9000    0.0.0.0:0    LISTENING    12345
        const lines = stdout.trim().split('\n');
        for (const line of lines) {
            // 查找 LISTENING 状态的连接
            if (line.includes('LISTENING') || line.includes('ESTABLISHED')) {
                const parts = line.trim().split(/\s+/);
                const pid = parts[parts.length - 1]; // PID 在最后一列
                if (pid && !isNaN(pid)) {
                    return parseInt(pid);
                }
            }
        }
        return null;
    } catch (error) {
        return null; // 如果命令失败，认为端口可用
    }
}

// 关闭占用端口的进程
async function killProcessByPID(pid) {
    try {
        log.warning(`正在终止进程 PID: ${pid}...`);
        await execAsync(`taskkill /F /PID ${pid}`);
        log.success(`进程 PID ${pid} 已被终止`);
        // 等待一小段时间，确保端口释放
        await new Promise(resolve => setTimeout(resolve, 1000));
        return true;
    } catch (error) {
        log.error(`无法终止进程 PID ${pid}: ${error.message}`);
        return false;
    }
}

// 释放端口（如果被占用）
async function ensurePortAvailable(port) {
    const pid = await getPortOccupyingPID(port);
    if (pid === null) {
        log.success(`端口 ${port} 可用`);
        return true;
    }
    
    log.warning(`端口 ${port} 被进程 PID ${pid} 占用`);
    const killed = await killProcessByPID(pid);
    
    if (killed) {
        // 再次检查端口是否已释放
        const stillOccupied = await getPortOccupyingPID(port);
        if (stillOccupied === null) {
            log.success(`端口 ${port} 已释放`);
            return true;
        } else {
            log.error(`端口 ${port} 仍被占用`);
            return false;
        }
    }
    
    return false;
}

// 检查Node.js环境
async function checkNodeEnvironment() {
    try {
        const { stdout } = await execAsync('node --version');
        log.success(`Node.js 版本: ${stdout.trim()}`);
        return true;
    } catch (error) {
        log.error('Node.js 未安装或不在PATH中');
        log.info('请先安装 Node.js: https://nodejs.org/');
        return false;
    }
}

// 检查依赖包
async function checkDependencies() {
    const packagePath = path.join(__dirname, 'package.json');
    const nodeModulesPath = path.join(__dirname, 'node_modules');
    
    if (!fs.existsSync(packagePath)) {
        log.error('package.json 未找到');
        return false;
    }
    
    if (!fs.existsSync(nodeModulesPath)) {
        log.warning('node_modules 不存在，正在安装依赖...');
        try {
            await execAsync('npm install', { cwd: __dirname });
            log.success('依赖安装完成');
            return true;
        } catch (error) {
            log.error(`依赖安装失败: ${error.message}`);
            return false;
        }
    }
    
    log.success('依赖包检查通过');
    return true;
}

// 检查数据库连接
async function checkDatabaseConnection() {
    try {
        // 简单的数据库连接测试
        const mysql = require('mysql2/promise');
        const connection = await mysql.createConnection({
            host: 'localhost',
            user: 'cursor_user',
            password: 'cursor_pass',
            database: 'cursor_infinity',
            timeout: 5000
        });
        await connection.end();
        log.success('数据库连接正常');
        return true;
    } catch (error) {
        log.warning(`数据库连接失败: ${error.message}`);
        log.info('服务器将继续启动，但某些功能可能不可用');
        return false;
    }
}

// 启动服务器
function startServer() {
    return new Promise((resolve, reject) => {
        log.title('启动 Cursor Infinity Server');
        
        // 设置环境变量
        const env = {
            ...process.env,
            PORT_HTTP: CONFIG.HTTP_PORT,
            PORT_HTTPS: CONFIG.HTTPS_PORT,
            HTTPS_DISABLED: CONFIG.HTTPS_DISABLED ? 'true' : 'false',
            NODE_ENV: CONFIG.NODE_ENV
        };
        
        console.log(`📍 HTTP API端口: ${CONFIG.HTTP_PORT} (所有9个API端点)`);
        console.log(`📍 HTTP管理后台端口: 9000 (管理后台)`);
        console.log(`📍 API地址: http://localhost:${CONFIG.HTTP_PORT}/api`);
        console.log(`📍 管理后台: http://localhost:9000/admin`);
        console.log('='.repeat(50));
        console.log('💡 按 Ctrl+C 停止服务器\n');
        
        // 启动子进程
        const serverProcess = spawn('node', ['src/server.js'], {
            cwd: __dirname,
            env: env,
            stdio: 'inherit'
        });
        
        serverProcess.on('error', (error) => {
            log.error(`服务器启动失败: ${error.message}`);
            reject(error);
        });
        
        serverProcess.on('exit', (code) => {
            if (code === 0) {
                log.info('服务器正常退出');
            } else {
                log.warning(`服务器退出，代码: ${code}`);
            }
            resolve(code);
        });
        
        // 处理进程信号
        process.on('SIGINT', () => {
            log.info('\n收到停止信号，正在关闭服务器...');
            serverProcess.kill('SIGINT');
        });
        
        process.on('SIGTERM', () => {
            log.info('\n收到终止信号，正在关闭服务器...');
            serverProcess.kill('SIGTERM');
        });
    });
}

// 主函数
async function main() {
    try {
        log.title('Cursor Infinity Server 启动检查');
        
        // 1. 检查Node.js环境
        log.info('检查运行环境...');
        if (!(await checkNodeEnvironment())) {
            process.exit(1);
        }
        
        // 2. 检查依赖包
        log.info('检查依赖包...');
        if (!(await checkDependencies())) {
            process.exit(1);
        }
        
        // 3. 检查并释放端口（HTTP端口：8080 + HTTPS端口：9000）
        log.info('检查端口可用性...');
        
        // 检查并释放 HTTP 端口 (8080)
        log.info(`检查 HTTP 端口 ${CONFIG.HTTP_PORT}...`);
        if (!(await ensurePortAvailable(CONFIG.HTTP_PORT))) {
            log.error(`无法释放 HTTP 端口 ${CONFIG.HTTP_PORT}`);
            process.exit(1);
        }
        
        // 检查并释放管理后台端口 (9000)
        log.info(`检查管理后台端口 9000...`);
        if (!(await ensurePortAvailable(9000))) {
            log.error(`无法释放管理后台端口 9000`);
            process.exit(1);
        }
        
        log.success('所有端口已就绪！');
        
        // 4. 检查数据库连接（可选）
        log.info('检查数据库连接...');
        await checkDatabaseConnection();
        
        // 5. 启动服务器
        await startServer();
        
    } catch (error) {
        log.error(`启动过程中发生错误: ${error.message}`);
        console.error(error);
        process.exit(1);
    }
}

// 显示帮助信息
function showHelp() {
    console.log(`
🚀 Cursor Infinity Server 一键启动脚本

使用方法:
  node 一键启动服务器脚本.js                     # 使用默认端口启动
  PORT_HTTP=8080 node 一键启动服务器脚本.js       # 指定HTTP端口启动
  PORT_HTTPS=9000 node 一键启动服务器脚本.js      # 指定HTTPS端口启动

环境变量:
  PORT_HTTP      HTTP服务器端口 (默认: 8080)
  PORT_HTTPS     HTTPS服务器端口 (默认: 9000)
  NODE_ENV       运行环境 (默认: production)

端口说明:
  ✅ HTTP API端口（8080）：所有9个API端点
  ✅ HTTP管理后台端口（9000）：管理后台界面
  ⚠️  如果端口被占用，脚本会自动终止占用进程

功能说明:
  • HTTP API端口（8080）：支持所有9个API端点
  • HTTP管理后台（9000）：管理界面，无需SSL证书
  • 管理后台地址：http://localhost:9000/admin
  • 应用层AES-256加密保护敏感数据

示例:
  node 一键启动服务器脚本.js
  PORT_HTTP=8081 PORT_HTTPS=9001 node 一键启动服务器脚本.js
`);
}

// 处理命令行参数
if (process.argv.includes('--help') || process.argv.includes('-h')) {
    showHelp();
    process.exit(0);
}

// 运行主函数
if (require.main === module) {
    main().catch(error => {
        log.error(`未处理的错误: ${error.message}`);
        process.exit(1);
    });
}
