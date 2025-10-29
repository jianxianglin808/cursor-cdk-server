// src/engines/fileEngine.js - 文件引擎实现
// 严格按照架构文件.md和api_get_code端点拦截数据标准实现

const crypto = require('crypto');

class FileEngine {
  constructor(mysql, redis) {
    this.mysql = mysql;
    this.redis = redis;
    
    // 支持的版本配置（扩展到支持1.7.x版本）
    this.versionConfig = {
      special: ['1.1.3'],                    // 特殊支持版本
      range: { min: '1.0.0', max: '1.7.99' } // 扩展版本范围支持1.7.x
    };
    
    // 文件哈希配置
    this.hashConfig = {
      fileCount: 4,                          // 4个文件 (f1, f2, f3, f4)
      algorithm: 'md5',                      // MD5算法
      format: 'hex',                         // 32位小写十六进制
      length: 32                             // 预期长度
    };
    
    // 响应消息
    this.messages = {
      success: '获取成功',
      versionError: '目前仅支持Cursor：1.1.3、1.0.0 到 1.7.99版本'
    };
    
    // 缓存TTL（5分钟）
    this.cacheTTL = 300;
  }

  /**
   * 检查版本是否支持（严格按照架构文件.md规则）
   * @param {string} version - 版本号
   * @returns {boolean} 是否支持
   */
  isVersionSupported(version) {
    if (!version || typeof version !== 'string') {
      return false;
    }

    // 检查特殊版本：if (version === '1.1.3') return true
    if (this.versionConfig.special.includes(version)) {
      return true;
    }

    // 检查版本范围：if (version >= '1.2.0' && version <= '1.7.99') return true
    if (this.compareVersion(version, this.versionConfig.range.min) >= 0 && 
        this.compareVersion(version, this.versionConfig.range.max) <= 0) {
      return true;
    }

    // return false
    return false;
  }

  /**
   * 版本号比较
   * @param {string} version1 - 版本1
   * @param {string} version2 - 版本2
   * @returns {number} 比较结果 (-1: v1<v2, 0: v1==v2, 1: v1>v2)
   */
  compareVersion(version1, version2) {
    const v1Parts = version1.split('.').map(Number);
    const v2Parts = version2.split('.').map(Number);
    
    const maxLength = Math.max(v1Parts.length, v2Parts.length);
    
    for (let i = 0; i < maxLength; i++) {
      const v1Part = v1Parts[i] || 0;
      const v2Part = v2Parts[i] || 0;
      
      if (v1Part < v2Part) return -1;
      if (v1Part > v2Part) return 1;
    }
    
    return 0;
  }

  /**
   * 验证文件哈希格式
   * @param {object} clientHashes - 客户端哈希对象 {f1, f2, f3, f4}
   * @returns {object} 验证结果
   */
  validateFileHashes(clientHashes) {
    const result = {
      valid: true,
      errors: [],
      hashes: {},
      summary: {
        total: 0,
        valid: 0,
        invalid: 0
      }
    };

    // ✅ 原服务器逻辑：只验证是否是对象，不验证具体内容
    // 客户端可以发送：
    // 1. 空对象 {} → 返回所有文件
    // 2. 部分哈希 → 只比较提供的哈希
    // 3. 错误格式的哈希 → 视为不一致，返回文件
    // 4. null 或 undefined → 视为空对象
    
    if (clientHashes === null || clientHashes === undefined) {
      // null 或 undefined 视为空对象，有效
      return result;
    }
    
    if (typeof clientHashes !== 'object' || Array.isArray(clientHashes)) {
      result.valid = false;
      result.errors.push('Client hashes must be an object');
      return result;
    }

    // 任何对象（包括空对象）都是有效的
    // 具体的哈希比较在 performHashComparisonAndReturnFiles 中进行
    const clientHashKeys = Object.keys(clientHashes);
    result.summary.total = clientHashKeys.length;
    result.summary.valid = clientHashKeys.length;

    return result;
  }

  /**
   * 处理文件验证请求（匹配api_get_code端点）
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {object} clientHashes - 客户端哈希
   * @returns {object} 验证结果
   */
  async processFileVerification(userId, deviceCode, version, clientHashes) {
    try {
      // 版本检查
      if (!this.isVersionSupported(version)) {
        return {
          success: false,
          code: 404,
          message: this.messages.versionError,
          version,
          supportedVersions: {
            special: this.versionConfig.special,
            range: `${this.versionConfig.range.min} - ${this.versionConfig.range.max}`
          }
        };
      }

      // 哈希验证
      const hashValidation = this.validateFileHashes(clientHashes);
      
      // 验证策略：通常直接返回客户端哈希（表示验证通过）
      const verificationStrategy = await this.getVerificationStrategy(userId, version);
      
      let verificationResult;
      
      // 🔥 修正：执行真正的哈希对比和文件返回
      verificationResult = await this.performHashComparisonAndReturnFiles(userId, deviceCode, version, clientHashes);

      // 记录验证结果到数据库
      await this.recordFileVerification(userId, deviceCode, version, clientHashes, verificationResult);

      return verificationResult;

    } catch (error) {
      return {
        success: false,
        code: 500,
        message: 'Internal server error',
        error: error.message,
        version
      };
    }
  }

  /**
   * 🔥 获取完整代码文件（模式1）
   * 🌐 真实服务器实现：从服务器端文件存储读取
   * 
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {boolean} maxStatus - MAX状态
   * @returns {object} 完整代码响应
   */
  async getCompleteCodeFiles(userId, deviceCode, version, maxStatus) {
    try {
      const fs = require('fs');
      const path = require('path');
      
      // ✅ 使用客户端请求的版本号（不再强制使用固定版本）
      const versionDir = path.join(__dirname, '../../code_files/versions', version);
      
      console.log(`📂 [模式1] 客户端请求版本: ${version}`);
      console.log(`📂 [模式1] 读取版本目录: ${versionDir}`);
      
      // 检查版本目录是否存在
      if (!fs.existsSync(versionDir)) {
        console.error(`❌ 版本目录不存在: ${version}`);
        return {
          success: false,
          code: 404,
          message: `Version ${version} code files not found on server`,
          version: version,
          hint: `请先将版本 ${version} 的代码文件放到 code_files/versions/${version}/ 目录下`
        };
      }
      
      // 读取各个文件（直观映射，不交叉）
      const files = {};
      const fileMapping = {
        f1: 'f1_extensionDist.js',  // f1 对应 extensionDist.js (cursor-always-local/dist/main.js)
        f2: 'f2_main.js',           // f2 对应 main.js
        f3: 'f3_workbench.js',
        f4: 'f4_extensionHost.js'
      };
      
      let totalSize = 0;
      
      for (const [key, filename] of Object.entries(fileMapping)) {
        const filePath = path.join(versionDir, filename);
        
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, 'utf8');
          files[key] = content;
          totalSize += content.length;
          console.log(`✅ 读取 ${key}: ${filename} (${(content.length / 1024 / 1024).toFixed(2)} MB)`);
        } else {
          console.error(`❌ 文件不存在: ${filename}`);
          return {
            success: false,
            code: 500,
            message: `File ${filename} not found for version ${version}`,
            version,
            missingFile: filename
          };
        }
      }
      
      // 读取文件哈希（从 hashes.json）
      let fileHashes = {};
      const hashPath = path.join(versionDir, 'hashes.json');
      
      if (fs.existsSync(hashPath)) {
        fileHashes = JSON.parse(fs.readFileSync(hashPath, 'utf8'));
        console.log('✅ 读取预存的文件哈希值');
      } else {
        // 动态计算哈希值
        console.log('⚠️  hashes.json 不存在，动态计算...');
        for (const [key, content] of Object.entries(files)) {
          fileHashes[key] = crypto.createHash('md5').update(content).digest('hex');
        }
        
        // 保存计算的哈希值
        fs.writeFileSync(hashPath, JSON.stringify(fileHashes, null, 2), 'utf8');
        console.log('✅ 已保存计算的哈希值到 hashes.json');
      }
      
      console.log(`📊 总代码大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
      
      // 记录获取完整代码的日志
      await this.recordCodeRetrieval(userId, deviceCode, version, maxStatus, Object.keys(files).length);
      
      return {
        success: true,
        code: 200,
        message: this.messages.success,
        data: {
          file_hashes: fileHashes,
          files: files,  // 🔥 包含完整代码
          version: version
        },
        metadata: {
          mode: 'get_complete_code',
          max_status: maxStatus,
          files_count: Object.keys(files).length,
          total_size_mb: (totalSize / 1024 / 1024).toFixed(2),
          storage_path: versionDir
        }
      };
      
    } catch (error) {
      console.error('Failed to get complete code files:', error);
      return {
        success: false,
        code: 500,
        message: 'Failed to retrieve code files',
        error: error.message,
        version
      };
    }
  }

  /**
   * 记录完整代码获取日志
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {boolean} maxStatus - MAX状态
   * @param {number} filesCount - 文件数量
   */
  async recordCodeRetrieval(userId, deviceCode, version, maxStatus, filesCount) {
    try {
      const query = `
        INSERT INTO code_retrievals (user_id, device_code, version, max_status, files_count, created_at)
        VALUES (?, ?, ?, ?, ?, NOW())
      `;
      
      await this.mysql.execute(query, [
        userId,
        deviceCode,
        version,
        maxStatus ? 1 : 0,
        filesCount
      ]);

    } catch (error) {
      // 如果表不存在，创建它
      if (error.code === 'ER_NO_SUCH_TABLE') {
        try {
          const createTableQuery = `
            CREATE TABLE IF NOT EXISTS code_retrievals (
              id INT PRIMARY KEY AUTO_INCREMENT,
              user_id INT NOT NULL,
              device_code VARCHAR(100),
              version VARCHAR(20),
              max_status TINYINT DEFAULT 0,
              files_count INT DEFAULT 0,
              created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
              KEY idx_user_id (user_id),
              KEY idx_device_code (device_code),
              KEY idx_created_at (created_at)
            )
          `;
          await this.mysql.execute(createTableQuery);
          console.log('✅ 创建 code_retrievals 表成功');
          
          // 重试插入
          await this.mysql.execute(query, [userId, deviceCode, version, maxStatus ? 1 : 0, filesCount]);
        } catch (createError) {
          console.error('Failed to create code_retrievals table:', createError);
        }
      } else {
        console.error('Failed to record code retrieval:', error);
      }
    }
  }

  /**
   * 🔥 执行哈希对比并返回需要更新的文件
   * 严格按照原服务器 get_code 端点逻辑实现
   * 
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {object} clientHashes - 客户端哈希
   * @returns {object} 验证结果
   */
  async performHashComparisonAndReturnFiles(userId, deviceCode, version, clientHashes) {
    const fs = require('fs');
    const path = require('path');
    const crypto = require('crypto');
    
    try {
      // ✅ 使用客户端请求的版本号（不再强制使用固定版本）
      const versionDir = path.join(__dirname, '../../code_files/versions', version);
      const hashPath = path.join(versionDir, 'hashes.json');
      
      console.log(`🎯 [哈希比较] 客户端请求版本: ${version}`);
      
      // 1. 读取或计算服务器端哈希值
      let serverHashes = {};
      if (fs.existsSync(hashPath)) {
        serverHashes = JSON.parse(fs.readFileSync(hashPath, 'utf8'));
        console.log('✅ 读取服务器哈希值:', serverHashes);
      } else {
        // 如果不存在，计算文件哈希
        const fileMapping = {
          f1: 'f1_extensionDist.js',
          f2: 'f2_main.js',
          f3: 'f3_workbench.js',
          f4: 'f4_extensionHost.js'
        };
        
        console.log('⚠️  hashes.json 不存在，开始计算文件哈希...');
        for (const [key, filename] of Object.entries(fileMapping)) {
          const filePath = path.join(versionDir, filename);
          if (fs.existsSync(filePath)) {
            const content = fs.readFileSync(filePath);
            serverHashes[key] = crypto.createHash('md5').update(content).digest('hex');
            console.log(`   ${key}: ${serverHashes[key]}`);
          }
        }
        
        // 保存计算的哈希值
        fs.writeFileSync(hashPath, JSON.stringify(serverHashes, null, 2), 'utf8');
        console.log('✅ 已保存计算的哈希值到 hashes.json');
      }
      
      // 2. 获取客户端哈希（支持 client_restore_hashes 和 client_hashes）
      const effectiveClientHashes = clientHashes || {};
      console.log(`📥 客户端哈希数量: ${Object.keys(effectiveClientHashes).length}`);
      
      // 3. 文件映射
      const fileMapping = {
        f1: 'f1_extensionDist.js',
        f2: 'f2_main.js',
        f3: 'f3_workbench.js',
        f4: 'f4_extensionHost.js'
      };
      
      // 4. 按照原服务器逻辑进行哈希比较
      const files = {};
      const fileKeys = ['f1', 'f2', 'f3', 'f4'];
      let filesNeedUpdate = 0;
      
      console.log('\n🔍 开始哈希比较:');
      
      for (const key of fileKeys) {
        const clientHash = effectiveClientHashes[key];
        const serverHash = serverHashes[key];
        
        // 原服务器逻辑：如果客户端哈希不存在或与服务器哈希不一致，返回该文件
        if (!clientHash || clientHash !== serverHash) {
          const filename = fileMapping[key];
          const filePath = path.join(versionDir, filename);
          
          if (fs.existsSync(filePath)) {
            const content = fs.readFileSync(filePath, 'utf8');
            files[key] = content;
            filesNeedUpdate++;
            
            if (!clientHash) {
              console.log(`📦 ${key}: 客户端无哈希，返回文件 (${(content.length / 1024 / 1024).toFixed(2)} MB)`);
            } else {
              console.log(`📦 ${key}: 哈希不匹配，返回文件 (${(content.length / 1024 / 1024).toFixed(2)} MB)`);
              console.log(`   客户端: ${clientHash}`);
              console.log(`   服务器: ${serverHash}`);
            }
          } else {
            console.error(`❌ ${key}: 文件不存在 ${filename}`);
          }
        } else {
          console.log(`✅ ${key}: 哈希匹配，无需返回`);
          console.log(`   哈希值: ${serverHash}`);
        }
      }
      
      console.log(`\n📊 [哈希比较完成] 需要更新: ${filesNeedUpdate} 个文件`);
      
      // 5. 构造响应（严格按照原服务器格式）
      return {
        success: true,
        code: 200,
        message: this.messages.success,
        data: {
          file_hashes: serverHashes,  // ✅ 始终返回服务器真实哈希
          files: files,                // ✅ 根据比较结果返回文件（可能是空对象）
          version: version             // ✅ 返回请求的版本号
        },
        verification: {
          strategy: 'original_server_logic',
          hashValidation: true,
          clientHashCount: Object.keys(effectiveClientHashes).length,
          filesNeedUpdate: filesNeedUpdate
        }
      };
      
    } catch (error) {
      console.error('❌ Hash comparison failed:', error);
      return {
        success: false,
        code: 500,
        message: 'Hash comparison failed',
        error: error.message,
        version
      };
    }
  }

  /**
   * 获取验证策略
   * @param {number} userId - 用户ID
   * @param {string} version - 版本号
   * @returns {string} 验证策略
   */
  async getVerificationStrategy(userId, version) {
    // 默认策略：通过（匹配架构文件.md描述）
    return 'pass_through';
    
    // 可扩展的策略逻辑
    // 例如：根据用户等级、版本号等决定验证策略
    // if (version === '1.1.3') return 'strict';
    // return 'pass_through';
  }

  /**
   * 执行严格验证（可扩展功能）
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {object} clientHashes - 客户端哈希
   * @returns {object} 验证结果
   */
  async performStrictVerification(userId, deviceCode, version, clientHashes) {
    // 这里可以实现更严格的文件验证逻辑
    // 例如：与服务器预期哈希对比、文件完整性检查等
    
    const hashValidation = this.validateFileHashes(clientHashes);
    
    if (!hashValidation.valid) {
      return {
        success: false,
        code: 400,
        message: 'Invalid file hashes',
        errors: hashValidation.errors,
        version
      };
    }

    return {
      success: true,
      code: 200,
      message: this.messages.success,
      data: {
        file_hashes: clientHashes,
        files: {},
        version: version
      },
      verification: {
        strategy: 'strict',
        hashValidation: true,
        clientHashCount: Object.keys(clientHashes).length
      }
    };
  }

  /**
   * 记录文件验证结果到数据库
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {object} clientHashes - 客户端哈希
   * @param {object} result - 验证结果
   */
  async recordFileVerification(userId, deviceCode, version, clientHashes, result) {
    try {
      const query = `
        INSERT INTO file_verifications (user_id, device_code, version, client_hashes, verification_result, created_at)
        VALUES (?, ?, ?, ?, ?, NOW())
      `;
      
      const verificationResult = result.success ? 'success' : 
        (result.code === 404 ? 'version_error' : 'hash_mismatch');
      
      await this.mysql.execute(query, [
        userId,
        deviceCode,
        version,
        JSON.stringify(clientHashes || {}),
        verificationResult
      ]);

    } catch (error) {
      console.error('Failed to record file verification:', error);
      // 不抛出错误，避免影响主要验证流程
    }
  }

  /**
   * 获取文件验证历史
   * @param {number} userId - 用户ID
   * @param {number} limit - 记录数量限制
   * @returns {array} 验证历史
   */
  async getVerificationHistory(userId, limit = 50) {
    try {
      const query = `
        SELECT device_code, version, client_hashes, verification_result, created_at
        FROM file_verifications 
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `;
      
      const [rows] = await this.mysql.execute(query, [userId, limit]);
      
      return rows.map(row => ({
        deviceCode: row.device_code,
        version: row.version,
        clientHashes: JSON.parse(row.client_hashes),
        verificationResult: row.verification_result,
        createdAt: row.created_at
      }));

    } catch (error) {
      throw new Error(`Failed to get verification history: ${error.message}`);
    }
  }

  /**
   * 获取版本支持统计
   * @returns {object} 统计信息
   */
  async getVersionStatistics() {
    try {
      const queries = [
        'SELECT version, COUNT(*) as count FROM file_verifications GROUP BY version ORDER BY count DESC',
        'SELECT verification_result, COUNT(*) as count FROM file_verifications GROUP BY verification_result',
        'SELECT DATE(created_at) as date, COUNT(*) as count FROM file_verifications GROUP BY DATE(created_at) ORDER BY date DESC LIMIT 30'
      ];

      const results = await Promise.all(
        queries.map(query => this.mysql.execute(query))
      );

      return {
        versionDistribution: results[0][0],
        verificationResults: results[1][0],
        dailyVerifications: results[2][0],
        supportedVersions: {
          special: this.versionConfig.special,
          range: this.versionConfig.range
        },
        totalVerifications: results[1][0].reduce((sum, item) => sum + item.count, 0)
      };

    } catch (error) {
      return {
        error: error.message,
        supportedVersions: {
          special: this.versionConfig.special,
          range: this.versionConfig.range
        }
      };
    }
  }

  /**
   * 生成示例文件哈希（用于测试）
   * @returns {object} 示例哈希对象
   */
  generateSampleHashes() {
    const hashes = {};
    
    for (let i = 1; i <= this.hashConfig.fileCount; i++) {
      const fileKey = `f${i}`;
      const randomData = `sample_file_${i}_${Date.now()}`;
      hashes[fileKey] = crypto.createHash(this.hashConfig.algorithm).update(randomData).digest(this.hashConfig.format);
    }
    
    return hashes;
  }

  /**
   * 验证单个文件哈希
   * @param {string} hash - 哈希值
   * @returns {boolean} 是否有效
   */
  isValidFileHash(hash) {
    if (!hash || typeof hash !== 'string') {
      return false;
    }
    
    return hash.length === this.hashConfig.length && /^[a-f0-9]+$/.test(hash);
  }

  /**
   * 获取支持的版本信息
   * @returns {object} 版本信息
   */
  getSupportedVersions() {
    return {
      special: [...this.versionConfig.special],
      range: { ...this.versionConfig.range },
      description: `特殊版本: ${this.versionConfig.special.join(', ')}, 版本范围: ${this.versionConfig.range.min} - ${this.versionConfig.range.max}`,
      checkAlgorithm: {
        step1: `if (version === '${this.versionConfig.special[0]}') return true`,
        step2: `if (version >= '${this.versionConfig.range.min}' && version <= '${this.versionConfig.range.max}') return true`,
        step3: 'return false'
      }
    };
  }

  /**
   * 获取文件引擎配置信息
   * @returns {object} 配置信息
   */
  getFileEngineConfig() {
    return {
      versionConfig: this.versionConfig,
      hashConfig: this.hashConfig,
      messages: this.messages,
      cacheTTL: this.cacheTTL,
      sampleHashes: this.generateSampleHashes(),
      supportedVersionsCount: this.versionConfig.special.length + 
        (this.versionConfig.range.max.split('.').map(Number).reduce((a, b, i) => a + b * Math.pow(1000, 2 - i), 0) -
         this.versionConfig.range.min.split('.').map(Number).reduce((a, b, i) => a + b * Math.pow(1000, 2 - i), 0) + 1)
    };
  }

  /**
   * 批量验证版本
   * @param {string[]} versions - 版本数组
   * @returns {object} 批量验证结果
   */
  batchValidateVersions(versions) {
    const results = {};
    
    for (const version of versions) {
      results[version] = {
        supported: this.isVersionSupported(version),
        category: this.versionConfig.special.includes(version) ? 'special' : 
                 (this.isVersionSupported(version) ? 'range' : 'unsupported')
      };
    }
    
    return {
      results,
      summary: {
        total: versions.length,
        supported: Object.values(results).filter(r => r.supported).length,
        unsupported: Object.values(results).filter(r => !r.supported).length
      }
    };
  }

  // ====================================================================
  // 还原代码处理方法（对应"停用插件"按钮）
  // ====================================================================

  /**
   * 验证还原文件哈希格式
   * @param {object} clientRestoreHashes - 客户端还原哈希对象 {r1, r2, r3}
   * @returns {object} 验证结果
   */
  validateRestoreFileHashes(clientRestoreHashes) {
    const result = {
      valid: true,
      errors: [],
      hashes: {},
      summary: {
        total: 0,
        valid: 0,
        invalid: 0
      }
    };

    // ✅ 与 validateFileHashes 保持一致：允许 null、undefined、空对象
    // 客户端可以发送：
    // 1. null 或 undefined → 视为首次停用，返回所有还原文件
    // 2. 空对象 {} → 视为首次停用，返回所有还原文件
    // 3. 部分哈希 → 只比较提供的哈希
    // 4. 完整哈希 → 比较所有哈希
    
    if (clientRestoreHashes === null || clientRestoreHashes === undefined) {
      // null 或 undefined 视为首次停用，有效
      return result;
    }
    
    if (typeof clientRestoreHashes !== 'object' || Array.isArray(clientRestoreHashes)) {
      result.valid = false;
      result.errors.push('Client restore hashes must be an object');
      return result;
    }

    // 任何对象（包括空对象）都是有效的
    // 具体的哈希比较在 processRestoreFileVerification 中进行
    const clientHashKeys = Object.keys(clientRestoreHashes);
    
    // 如果是空对象，直接返回有效
    if (clientHashKeys.length === 0) {
      return result;
    }
    
    // 如果提供了哈希，验证格式（只验证提供的哈希，不要求全部）
    const expectedFiles = ['r1', 'r2', 'r3'];
    
    for (const fileKey of clientHashKeys) {
      result.summary.total++;
      
      // 检查是否是预期的文件键名
      if (!expectedFiles.includes(fileKey)) {
        result.valid = false;
        result.errors.push(`Unexpected file key: ${fileKey}, expected one of: ${expectedFiles.join(', ')}`);
        result.summary.invalid++;
        continue;
      }
      
      const hash = clientRestoreHashes[fileKey];
      
      // 验证MD5哈希格式：32位小写十六进制
      if (typeof hash !== 'string' || 
          hash.length !== this.hashConfig.length || 
          !/^[a-f0-9]+$/.test(hash)) {
        result.valid = false;
        result.errors.push(`Invalid hash format for ${fileKey}: expected 32-char lowercase hex`);
        result.hashes[fileKey] = { hash, valid: false };
        result.summary.invalid++;
      } else {
        result.hashes[fileKey] = { hash, valid: true };
        result.summary.valid++;
      }
    }

    return result;
  }

  /**
   * 处理还原文件验证请求（模式2）
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {object} clientRestoreHashes - 客户端还原哈希
   * @returns {object} 验证结果
   */
  async processRestoreFileVerification(userId, deviceCode, version, clientRestoreHashes) {
    try {
      // 版本检查
      if (!this.isVersionSupported(version)) {
        return {
          success: false,
          code: 404,
          message: this.messages.versionError,
          version,
          supportedVersions: {
            special: this.versionConfig.special,
            range: `${this.versionConfig.range.min} - ${this.versionConfig.range.max}`
          }
        };
      }

      // 哈希验证
      const hashValidation = this.validateRestoreFileHashes(clientRestoreHashes);
      
      if (!hashValidation.valid) {
        return {
          success: false,
          code: 400,
          message: 'Invalid restore file hashes',
          errors: hashValidation.errors,
          version
        };
      }

      // 获取服务器端还原文件哈希
      const serverHashes = await this.getRestoreFileHashes(version);
      
      // 对比哈希值，找出需要更新的文件
      const files = {};
      const hashComparison = {};
      
      // ✅ 修正逻辑：处理 null/undefined/空对象的情况
      // 如果客户端没有提供哈希（首次停用），返回所有还原文件
      const clientHashKeys = clientRestoreHashes ? Object.keys(clientRestoreHashes) : [];
      
      if (clientHashKeys.length === 0) {
        // 首次停用或无哈希：返回所有还原文件
        console.log('📦 [还原验证] 客户端未提供哈希，返回所有还原文件');
        
        for (const key of Object.keys(serverHashes)) {
          const fileContent = await this.getRestoreFileContent(version, key);
          if (fileContent) {
            files[key] = fileContent;
            console.log(`📦 [还原验证] ${key}: 返回文件 (${(fileContent.length / 1024 / 1024).toFixed(2)} MB)`);
          }
          
          hashComparison[key] = {
            client: null,
            server: serverHashes[key],
            match: false,
            reason: 'no_client_hash'
          };
        }
      } else {
        // 有哈希值：对比并返回不匹配的文件
        for (const [key, clientHash] of Object.entries(clientRestoreHashes)) {
          const serverHash = serverHashes[key];
          const isMatch = serverHash === clientHash;
          
          hashComparison[key] = {
            client: clientHash,
            server: serverHash,
            match: isMatch
          };
          
          if (!isMatch) {
            // 哈希不匹配，读取并返回该文件
            const fileContent = await this.getRestoreFileContent(version, key);
            if (fileContent) {
              files[key] = fileContent;
              console.log(`📦 [还原验证] ${key}: 哈希不匹配，返回文件 (${(fileContent.length / 1024 / 1024).toFixed(2)} MB)`);
            }
          } else {
            console.log(`✅ [还原验证] ${key}: 哈希匹配`);
          }
        }
      }
      
      const filesCount = Object.keys(files).length;
      console.log(`📊 [还原验证] 总计: ${filesCount} 个文件需要更新`);

      // 记录验证结果到数据库
      await this.recordRestoreFileVerification(userId, deviceCode, version, clientRestoreHashes, hashComparison);

      return {
        success: true,
        code: 200,
        message: this.messages.success,
        data: {
          file_hashes: serverHashes,  // 返回服务器端最新哈希
          files: files,                // 仅返回需要更新的文件
          version: version
        },
        verification: {
          strategy: 'hash_comparison',
          hashValidation: true,
          clientHashCount: Object.keys(clientRestoreHashes).length,
          filesNeedUpdate: filesCount,
          comparison: hashComparison
        }
      };

    } catch (error) {
      console.error('Failed to process restore file verification:', error);
      return {
        success: false,
        code: 500,
        message: 'Internal server error',
        error: error.message,
        version
      };
    }
  }

  /**
   * 获取完整还原代码文件（模式1）
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @returns {object} 完整还原代码响应
   */
  async getCompleteRestoreCodeFiles(userId, deviceCode, version) {
    try {
      const fs = require('fs');
      const path = require('path');
      
      // 从服务器还原代码目录读取
      const restoreDir = path.join(__dirname, '../../code_files/versions', version, 'restore');
      
      console.log(`📂 [模式1-还原] 读取还原代码目录: ${restoreDir}`);
      
      // 检查还原代码目录是否存在
      if (!fs.existsSync(restoreDir)) {
        console.error(`❌ 还原代码目录不存在: ${version}/restore`);
        return {
          success: false,
          code: 404,
          message: `Restore code files not found for version ${version}`,
          version,
          hint: `请先将版本 ${version} 的还原代码文件放到 code_files/versions/${version}/restore/ 目录下`
        };
      }
      
      // 读取还原文件（3个）- 直接映射到实际文件名
      const restoreFileMapping = {
        r1: 'r1.js', // extensionDist 原版 (cursor-always-local/dist/main.js)
        r2: 'r2.js', // main.js 原版
        r3: 'r3.js'  // workbench.js 原版
      };
      
      const files = {};
      let totalSize = 0;
      
      for (const [key, filename] of Object.entries(restoreFileMapping)) {
        const filePath = path.join(restoreDir, filename);
        
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, 'utf8');
          files[key] = content;
          totalSize += content.length;
          console.log(`✅ 读取还原代码 ${key}: ${filename} (${(content.length / 1024 / 1024).toFixed(2)} MB)`);
        } else {
          console.error(`❌ 还原文件不存在: ${filename}`);
          return {
            success: false,
            code: 500,
            message: `Restore file ${filename} not found for version ${version}`,
            version,
            missingFile: filename
          };
        }
      }
      
      // 读取还原文件哈希
      let fileHashes = {};
      const hashPath = path.join(restoreDir, 'hashes.json');
      
      if (fs.existsSync(hashPath)) {
        fileHashes = JSON.parse(fs.readFileSync(hashPath, 'utf8'));
        console.log('✅ 读取预存的还原文件哈希值');
      } else {
        // 动态计算哈希值
        console.log('⚠️  还原 hashes.json 不存在，动态计算...');
        for (const [key, content] of Object.entries(files)) {
          fileHashes[key] = crypto.createHash('md5').update(content).digest('hex');
        }
        
        // 保存计算的哈希值
        fs.writeFileSync(hashPath, JSON.stringify(fileHashes, null, 2), 'utf8');
        console.log('✅ 已保存计算的还原哈希值到 hashes.json');
      }
      
      console.log(`📊 总还原代码大小: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
      
      // 记录获取完整还原代码的日志
      await this.recordRestoreCodeRetrieval(userId, deviceCode, version, Object.keys(files).length);
      
      return {
        success: true,
        code: 200,
        message: this.messages.success,
        data: {
          file_hashes: fileHashes,
          files: files,  // 🔥 包含完整还原代码
          version: version
        },
        metadata: {
          mode: 'get_complete_restore_code',
          files_count: Object.keys(files).length,
          total_size_mb: (totalSize / 1024 / 1024).toFixed(2),
          storage_path: restoreDir
        }
      };
      
    } catch (error) {
      console.error('Failed to get complete restore code files:', error);
      return {
        success: false,
        code: 500,
        message: 'Failed to retrieve restore code files',
        error: error.message,
        version
      };
    }
  }

  /**
   * 获取还原文件哈希值
   * @param {string} version - 版本号
   * @returns {object} { r1: "...", r2: "...", r3: "..." }
   */
  async getRestoreFileHashes(version) {
    const fs = require('fs');
    const path = require('path');
    
    const hashPath = path.join(__dirname, '../../code_files/versions', version, 'restore', 'hashes.json');
    
    if (fs.existsSync(hashPath)) {
      return JSON.parse(fs.readFileSync(hashPath, 'utf8'));
    }
    
    // 如果不存在，动态计算
    console.log('⚠️  还原 hashes.json 不存在，尝试动态计算...');
    
    const restoreDir = path.join(__dirname, '../../code_files/versions', version, 'restore');
    const restoreFileMapping = {
      r1: 'r1.js', // extensionDist 原版
      r2: 'r2.js', // main.js 原版
      r3: 'r3.js'  // workbench.js 原版
    };
    
    const hashes = {};
    
    for (const [key, filename] of Object.entries(restoreFileMapping)) {
      const filePath = path.join(restoreDir, filename);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        hashes[key] = crypto.createHash('md5').update(content).digest('hex');
      } else {
        console.warn(`⚠️  还原文件不存在，使用占位哈希: ${filename}`);
        hashes[key] = crypto.createHash('md5').update(`placeholder_${key}`).digest('hex');
      }
    }
    
    // 保存计算的哈希值
    if (fs.existsSync(restoreDir)) {
      try {
        fs.writeFileSync(hashPath, JSON.stringify(hashes, null, 2), 'utf8');
        console.log('✅ 已保存还原文件哈希值到 hashes.json');
      } catch (error) {
        console.warn('无法保存还原哈希文件:', error.message);
      }
    }
    
    return hashes;
  }

  /**
   * 获取还原文件内容
   * @param {string} version - 版本号
   * @param {string} fileKey - 文件键 (r1, r2, r3)
   * @returns {string} 文件内容
   */
  async getRestoreFileContent(version, fileKey) {
    const fs = require('fs');
    const path = require('path');
    
    const restoreFileMapping = {
      r1: 'r1.js', // extensionDist 原版
      r2: 'r2.js', // main.js 原版
      r3: 'r3.js'  // workbench.js 原版
    };
    
    const filename = restoreFileMapping[fileKey];
    if (!filename) {
      console.error(`❌ 未知的还原文件键: ${fileKey}`);
      return null;
    }
    
    const filePath = path.join(__dirname, '../../code_files/versions', version, 'restore', filename);
    
    if (!fs.existsSync(filePath)) {
      console.error(`❌ 还原文件不存在: ${filePath}`);
      return null;
    }
    
    const content = fs.readFileSync(filePath, 'utf8');
    console.log(`✅ 读取还原文件 ${fileKey} (${filename}): ${(content.length / 1024 / 1024).toFixed(2)} MB`);
    
    return content;
  }

  /**
   * 记录还原代码获取日志
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {number} filesCount - 文件数量
   */
  async recordRestoreCodeRetrieval(userId, deviceCode, version, filesCount) {
    try {
      const query = `
        INSERT INTO restore_code_retrievals (user_id, device_code, version, files_count, created_at)
        VALUES (?, ?, ?, ?, NOW())
      `;
      
      await this.mysql.execute(query, [
        userId,
        deviceCode,
        version,
        filesCount
      ]);

    } catch (error) {
      // 如果表不存在，创建它
      if (error.code === 'ER_NO_SUCH_TABLE') {
        try {
          const createTableQuery = `
            CREATE TABLE IF NOT EXISTS restore_code_retrievals (
              id INT PRIMARY KEY AUTO_INCREMENT,
              user_id INT NOT NULL,
              device_code VARCHAR(100),
              version VARCHAR(20),
              files_count INT DEFAULT 0,
              created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
              KEY idx_user_id (user_id),
              KEY idx_device_code (device_code),
              KEY idx_created_at (created_at)
            )
          `;
          await this.mysql.execute(createTableQuery);
          console.log('✅ 创建 restore_code_retrievals 表成功');
          
          // 重试插入
          await this.mysql.execute(query, [userId, deviceCode, version, filesCount]);
        } catch (createError) {
          console.error('Failed to create restore_code_retrievals table:', createError);
        }
      } else {
        console.error('Failed to record restore code retrieval:', error);
      }
    }
  }

  /**
   * 记录还原文件验证结果到数据库
   * @param {number} userId - 用户ID
   * @param {string} deviceCode - 设备码
   * @param {string} version - 版本号
   * @param {object} clientRestoreHashes - 客户端还原哈希
   * @param {object} hashComparison - 哈希对比结果
   */
  async recordRestoreFileVerification(userId, deviceCode, version, clientRestoreHashes, hashComparison) {
    try {
      const query = `
        INSERT INTO restore_file_verifications (user_id, device_code, version, client_hashes, hash_comparison, created_at)
        VALUES (?, ?, ?, ?, ?, NOW())
      `;
      
      await this.mysql.execute(query, [
        userId,
        deviceCode,
        version,
        JSON.stringify(clientRestoreHashes || {}),
        JSON.stringify(hashComparison || {})
      ]);

    } catch (error) {
      // 如果表不存在，创建它
      if (error.code === 'ER_NO_SUCH_TABLE') {
        try {
          const createTableQuery = `
            CREATE TABLE IF NOT EXISTS restore_file_verifications (
              id INT PRIMARY KEY AUTO_INCREMENT,
              user_id INT NOT NULL,
              device_code VARCHAR(100),
              version VARCHAR(20),
              client_hashes JSON,
              hash_comparison JSON,
              created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
              KEY idx_user_id (user_id),
              KEY idx_device_code (device_code),
              KEY idx_created_at (created_at)
            )
          `;
          await this.mysql.execute(createTableQuery);
          console.log('✅ 创建 restore_file_verifications 表成功');
          
          // 重试插入
          await this.mysql.execute(query, [userId, deviceCode, version, JSON.stringify(clientRestoreHashes), JSON.stringify(hashComparison)]);
        } catch (createError) {
          console.error('Failed to create restore_file_verifications table:', createError);
        }
      } else {
        console.error('Failed to record restore file verification:', error);
      }
    }
  }

  /**
   * 获取还原代码验证历史
   * @param {number} userId - 用户ID
   * @param {number} limit - 记录数量限制
   * @returns {array} 验证历史
   */
  async getRestoreVerificationHistory(userId, limit = 50) {
    try {
      const query = `
        SELECT device_code, version, client_hashes, hash_comparison, created_at
        FROM restore_file_verifications 
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `;
      
      const [rows] = await this.mysql.execute(query, [userId, limit]);
      
      return rows.map(row => ({
        deviceCode: row.device_code,
        version: row.version,
        clientHashes: JSON.parse(row.client_hashes),
        hashComparison: JSON.parse(row.hash_comparison),
        createdAt: row.created_at
      }));

    } catch (error) {
      throw new Error(`Failed to get restore verification history: ${error.message}`);
    }
  }
}

// 导出文件引擎类
module.exports = FileEngine;

