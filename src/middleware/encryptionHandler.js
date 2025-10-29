// src/middleware/encryptionHandler.js - AES加密处理器
// 严格按照架构文件.md和各个端点拦截数据标准实现

const crypto = require('crypto');

class EncryptionHandler {
  constructor(aesKey, hmacKey) {
    // AES-256-CBC密钥 - 测试明文代码中新发现的密钥
    this.aesKey = aesKey || 'zj2F9#aU3$vE5nX3@qR7tY4wF2*hA1cR';
    
    // HMAC密钥（用于响应签名 - 使用验证正确的明文代码密钥）
    this.hmacKey = hmacKey || 'Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1';
    
    // 加密配置（严格匹配端点拦截数据）
    this.encryptionConfig = {
      algorithm: 'aes-256-cbc',
      keyLength: 64,        // 64字符（256位）
      ivLength: 16,         // 16字节IV
      nonceLength: 32,      // 32位十六进制nonce
      encoding: 'utf8',     // 输入编码
      outputFormat: 'base64', // 输出格式
      autoPadding: true     // 自动PKCS7填充
    };
    
    // 支持AES加密的端点（严格匹配架构文件.md）
    this.encryptedEndpoints = [
      'activate', 
      'get_auth', 
      'get_points', 
      'get_settings', 
      'refresh_auth',
      'get_max_config'  // ✅ 添加：权限充足时返回加密响应
    ];
    
    // 明文JSON响应的端点
    this.plaintextEndpoints = [
      'get_code',
      'get_restore_code',       // ✅ 还原代码获取端点返回明文JSON
      'toggle_magic_free_mode', // ✅ 修复：免魔法切换端点返回明文JSON
      'unbind_device'           // ✅ 修复：设备解绑端点返回明文JSON
      // 注意：get_max_config权限不足时直接返回403明文JSON，不经过加密中间件
    ];
  }

  /**
   * 获取端点特定的响应格式
   * @param {string} endpoint - 端点名称
   * @returns {string} 响应格式类型
   */
    getEndpointResponseFormat(endpoint) {
      // 根据原服务器拦截数据确定每个端点的响应格式
      // 注意：明文端点（unbind_device, toggle_magic_free_mode等）不需要在这里定义
      const formatMap = {
        'activate': 'status_data_message',           // {data, message, status} - 没有code
        'get_settings': 'status_data',               // {status, data} - 最简格式
        'get_auth': 'status_data',                   // {status, data}
        'get_points': 'code_status_message_data',    // {code, status, message, data}
        'refresh_auth': 'status_message_data',       // {status, message, data} - 没有code
        'toggle_magic_free_mode': 'code_status_message_data',
        'get_max_config': 'code_data_message_status' // {code, data, message, status} - 特殊顺序
      };
      return formatMap[endpoint] || 'status_data'; // 默认最简格式
    }

  /**
   * AES加密数据（严格匹配端点拦截数据格式）
   * @param {object} data - 要加密的数据对象
   * @param {string} endpoint - 端点名称（可选）
   * @returns {object} 加密结果
   */
  encrypt(data, endpoint = '') {
    try {
      // 1. 生成随机IV（16字节）
      const iv = crypto.randomBytes(this.encryptionConfig.ivLength);
      
      // 2. 生成随机nonce（32位十六进制）
      const nonce = crypto.randomBytes(this.encryptionConfig.nonceLength / 2).toString('hex');
      
      // 3. 生成时间戳
      const timestamp = Date.now();
      
      // 4. 将nonce和timestamp添加到数据中（关键：外层和内层使用相同的nonce和timestamp）
      // 这样设计的原因：
      // - 外层的nonce/timestamp用于签名验证（encrypted + iv + nonce + timestamp）
      // - 内层的nonce/timestamp是业务数据的一部分，解密后客户端也能访问
      // - 它们必须相同，以保证数据一致性
      const dataWithMeta = {
        ...data,
        nonce: nonce,
        timestamp: timestamp
      };
      
      // 5. JSON序列化（包含nonce和timestamp）
      const plaintext = JSON.stringify(dataWithMeta);
      
      // 7. 创建AES-CBC加密器（使用createCipheriv替代deprecated的createCipher）
      // 修复：直接使用UTF-8字符串作为密钥，不是十六进制
      const cipher = crypto.createCipheriv(this.encryptionConfig.algorithm, Buffer.from(this.aesKey, 'utf8'), iv);
      cipher.setAutoPadding(this.encryptionConfig.autoPadding);
      
      // 8. 执行加密
      let encrypted = cipher.update(plaintext, this.encryptionConfig.encoding, this.encryptionConfig.outputFormat);
      encrypted += cipher.final(this.encryptionConfig.outputFormat);
      
      // 9. 准备响应数据（加密后的格式）
      const ivBase64 = iv.toString(this.encryptionConfig.outputFormat);
      
      // 10. 生成响应签名（使用客户端期望的格式：encrypted + iv + nonce + timestamp）
      const responseSign = this.generateResponseSignature(encrypted, ivBase64, nonce, timestamp);
      
      // 11. 根据端点返回对应的响应格式（严格匹配原服务器）
      const format = this.getEndpointResponseFormat(endpoint);
      const dataField = {
        encrypted: encrypted,
        iv: ivBase64,
        nonce: nonce,
        sign: responseSign,
        timestamp: timestamp
      };

      // 根据不同端点返回不同格式
      switch (format) {
        case 'status_data_message':
          // activate端点: {data, message, status}
          // message从业务数据中提取（路由层已设置）
          return {
            data: dataField,
            message: data.message || "激活成功",  // 优先使用业务数据中的 message
            status: "success"
          };
        
        case 'status_message_data':
          // refresh_auth端点: {status, message, data}
          // message从原始数据中提取（路由层设置）
          return {
            status: "success",
            message: data.message || "操作成功",
            data: dataField
          };
        
        case 'status_data':
          // get_settings, get_auth等: {status, data}
          return {
            status: "success",
            data: dataField
          };
        
        case 'code_status_message_data':
          // get_points, unbind_device等: {code, status, message, data}
          return {
            code: 200,
            status: "success",
            message: "获取成功",
            data: dataField
          };
        
        case 'code_data_message_status':
          // get_max_config端点: {code, data, message, status} - 特殊顺序
          return {
            code: 200,
            data: dataField,
            message: "获取成功",
            status: "success"
          };
        
        default:
          // 默认格式: {status, data}
          return {
            status: "success",
            data: dataField
          };
      }

    } catch (error) {
      return {
        success: false,
        error: error.message,
        endpoint
      };
    }
  }

  /**
   * 生成响应签名（HMAC-SHA256）
   * 严格按照客户端验证逻辑：使用 encrypted + iv + nonce + timestamp
   * @param {string} encrypted - 加密后的数据（base64）
   * @param {string} iv - 初始化向量（base64）
   * @param {string} nonce - 随机nonce
   * @param {number} timestamp - 时间戳
   * @returns {string} 响应签名
   */
  generateResponseSignature(encrypted, iv, nonce, timestamp) {
    // 构造签名对象（完全匹配客户端验证逻辑）
    const signatureData = {
      encrypted: encrypted,
      iv: iv,
      nonce: nonce,
      timestamp: timestamp
    };
    
    // 按字母顺序排序并生成URL参数格式（完全匹配客户端）
    const sortedKeys = Object.keys(signatureData).sort();
    const sortedData = {};
    sortedKeys.forEach(key => {
      sortedData[key] = signatureData[key];
    });
    
    // 使用URLSearchParams生成签名字符串（完全匹配客户端）
    const signString = new (require('url').URLSearchParams)(sortedData).toString();
    
    console.log('🔐 响应签名计算:', {
      signString: signString.substring(0, 200) + '...',
      keys: sortedKeys
    });
    
    // 生成HMAC-SHA256签名
    return crypto.createHmac('sha256', this.hmacKey)
                 .update(signString, 'utf8')
                 .digest('hex');
  }

  /**
   * 生成标准的成功响应（严格匹配端点拦截数据格式）
   * @param {object} data - 业务数据
   * @param {string} endpoint - 端点名称
   * @param {string} message - 响应消息
   * @returns {object} 标准响应格式
   */
  generateSuccessResponse(data, endpoint, message = '获取成功') {
    try {
      const encryptionResult = this.encrypt(data, endpoint);
      
      // 检查是否有错误（encrypt失败时返回{success: false, error: ...}）
      if (encryptionResult.success === false) {
        throw new Error(encryptionResult.error);
      }

      // encrypt函数已经根据端点返回了正确的格式，直接返回即可
      return encryptionResult;

    } catch (error) {
      // 加密失败，返回错误响应
      return {
        status: 'error',
        message: 'Response encryption failed',
        error: error.message,
        endpoint
      };
    }
  }

  /**
   * 生成明文JSON响应（用于get_code端点）
   * @param {object} data - 业务数据
   * @param {string} endpoint - 端点名称
   * @param {number} code - 响应代码
   * @param {string} message - 响应消息
   * @param {boolean} success - 成功标识
   * @returns {object} 明文JSON响应
   */
  generatePlaintextResponse(data, endpoint, code = 200, message = '获取成功', success = true) {
    return {
      code: code,
      data: data || {},
      message: message,
      success: success,
      timestamp: Date.now(),
      endpoint: endpoint
    };
  }

  /**
   * 根据端点类型生成响应
   * @param {object} data - 业务数据
   * @param {string} endpoint - 端点名称
   * @param {string} message - 响应消息
   * @returns {object} 响应结果
   */
  generateResponse(data, endpoint, message = null) {
    // 检查端点是否需要AES加密
    if (this.encryptedEndpoints.includes(endpoint)) {
      return this.generateSuccessResponse(data, endpoint, message || '获取成功');
    } else if (this.plaintextEndpoints.includes(endpoint)) {
      return this.generatePlaintextResponse(data, endpoint, 200, message || '获取成功', true);
    } else {
      // 未知端点，默认使用加密
      console.warn(`Unknown endpoint: ${endpoint}, defaulting to encrypted response`);
      return this.generateSuccessResponse(data, endpoint, message || '获取成功');
    }
  }

  /**
   * 生成错误响应
   * @param {string} error - 错误信息
   * @param {string} endpoint - 端点名称
   * @param {number} code - 错误代码
   * @returns {object} 错误响应
   */
  generateErrorResponse(error, endpoint, code = 400) {
    // 错误响应通常不加密，直接返回JSON
    return {
      status: 'error',
      code: code,
      message: error,
      success: false,
      endpoint: endpoint,
      timestamp: Date.now()
    };
  }

  /**
   * 验证AES密钥有效性
   * @returns {object} 密钥验证结果
   */
  validateAESKey() {
    // 修复：AES密钥是32字节UTF-8字符串，不是64字符十六进制
    const expectedLength = 32; // 32字符 UTF-8 (256位)
    
    return {
      valid: this.aesKey.length === expectedLength,
      keyLength: this.aesKey.length,
      expectedLength,
      isUtf8Format: true,
      algorithm: this.encryptionConfig.algorithm.toUpperCase(),
      keyStrength: this.aesKey.length >= 32 ? '256位强加密' : '密钥长度不足'
    };
  }

  /**
   * 批量加密多个响应
   * @param {array} dataList - 数据列表 [{data, endpoint, message}, ...]
   * @returns {object} 批量加密结果
   */
  batchEncrypt(dataList) {
    const results = [];
    let successCount = 0;
    let errorCount = 0;

    for (const item of dataList) {
      try {
        const result = this.generateResponse(item.data, item.endpoint, item.message);
        results.push({
          endpoint: item.endpoint,
          success: true,
          response: result
        });
        successCount++;
      } catch (error) {
        results.push({
          endpoint: item.endpoint,
          success: false,
          error: error.message
        });
        errorCount++;
      }
    }

    return {
      results,
      summary: {
        total: dataList.length,
        success: successCount,
        error: errorCount,
        successRate: `${(successCount / dataList.length * 100).toFixed(2)}%`
      },
      timestamp: Date.now()
    };
  }

  /**
   * 模拟客户端解密（用于测试验证）
   * @param {string} encryptedData - Base64加密数据
   * @param {string} ivBase64 - Base64 IV
   * @returns {object} 解密结果
   */
  simulateClientDecrypt(encryptedData, ivBase64) {
    try {
      // 注意：这是模拟客户端解密，实际客户端使用Web Crypto API
      // 服务器端通常不需要解密自己加密的数据
      
      const iv = Buffer.from(ivBase64, 'base64');
      const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(this.aesKey, 'utf8'), iv);
      decipher.setAutoPadding(true);
      
      let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
      decrypted += decipher.final('utf8');
      
      const data = JSON.parse(decrypted);
      
      return {
        success: true,
        data: data,
        originalLength: encryptedData.length,
        decryptedLength: decrypted.length
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 生成加密测试数据
   * @param {string} endpoint - 端点名称
   * @returns {object} 测试数据
   */
  generateTestData(endpoint) {
    const testDataSets = {
      activate: {
        activatedAt: '2025-10-03 02:21:50',
        boundDevices: 1,
        cdk: 'WEEKPRO-6555-A841-C530',
        email: 'test123@augmenml.icu',
        expiresAt: '2025-10-10 02:21:50',
        isExisting: false,
        magicFreeEnabled: true,
        message: '激活成功',
        points: 3500
      },
      get_auth: {
        checksum: 'c-test_checksum_hash',
        forwarded: crypto.randomUUID(),
        token: 'test.jwt.token',
        user: 'user_01K5C47SES5688X970MC2WNDHM',
        uuid: crypto.randomUUID()
      },
      get_points: {
        points: 800,
        message: '获取成功'
      },
      get_settings: {
        magicFreeEnabled: true,
        serverStatus: 'active',
        version: '1.6.35',
        maintenanceMode: false
      },
      refresh_auth: {
        newEmail: 'newemail@augmenml.icu',
        pointsDeducted: 100,
        switchCount: 1,
        message: '换号成功'
      },
      toggle_magic_free_mode: {
        magicFreeEnabled: false,
        previousState: true,
        message: '免魔法模式已切换'
      },
      unbind_device: {
        deviceCode: 'CI_4a032391a347ab6057b98c5babdac918623dc0e4d14d99b6022811bb3d750b8c',
        remainingDevices: 1,
        message: '设备解绑成功'
      }
    };

    return testDataSets[endpoint] || { message: '测试数据', timestamp: Date.now() };
  }

  /**
   * 检查端点是否需要加密
   * @param {string} endpoint - 端点名称
   * @returns {boolean} 是否需要加密
   */
  shouldEncrypt(endpoint, data = null) {
    // 标准加密端点
    if (this.encryptedEndpoints.includes(endpoint)) {
      return true;
    }
    
    // get_max_config特殊处理：权限充足时加密，权限不足时明文
    if (endpoint === 'get_max_config') {
      // 如果有config字段，说明权限充足，需要加密
      // 如果有code: 403，说明权限不足，返回明文
      return data && data.config && !data.code;
    }
    
    return false;
  }

  /**
   * 检查端点是否使用明文响应
   * @param {string} endpoint - 端点名称
   * @returns {boolean} 是否使用明文
   */
  shouldUsePlaintext(endpoint) {
    return this.plaintextEndpoints.includes(endpoint);
  }

  /**
   * 生成随机nonce
   * @param {number} length - nonce长度（十六进制字符数）
   * @returns {string} 十六进制nonce
   */
  generateNonce(length = this.encryptionConfig.nonceLength) {
    const byteLength = Math.ceil(length / 2);
    return crypto.randomBytes(byteLength).toString('hex').substring(0, length);
  }

  /**
   * 验证响应签名
   * @param {object} responseData - 响应数据（包含encrypted, iv, nonce, timestamp）
   * @param {string} providedSign - 提供的签名
   * @returns {object} 验证结果
   */
  verifyResponseSignature(responseData, providedSign) {
    try {
      const expectedSign = this.generateResponseSignature(
        responseData.encrypted, 
        responseData.iv,
        responseData.nonce, 
        responseData.timestamp
      );
      
      const isValid = expectedSign === providedSign;
      
      return {
        valid: isValid,
        providedSign,
        expectedSign: isValid ? expectedSign : '[REDACTED]',
        algorithm: 'HMAC-SHA256'
      };

    } catch (error) {
      return {
        valid: false,
        error: error.message
      };
    }
  }

  /**
   * 获取加密处理器配置信息
   * @returns {object} 配置信息
   */
  getEncryptionConfig() {
    return {
      algorithm: this.encryptionConfig.algorithm.toUpperCase(),
      keyLength: this.aesKey.length,
      ivLength: this.encryptionConfig.ivLength,
      nonceLength: this.encryptionConfig.nonceLength,
      outputFormat: this.encryptionConfig.outputFormat,
      autoPadding: this.encryptionConfig.autoPadding,
      encryptedEndpoints: [...this.encryptedEndpoints],
      plaintextEndpoints: [...this.plaintextEndpoints],
      totalEndpoints: this.encryptedEndpoints.length + this.plaintextEndpoints.length,
      encryptionRatio: `${this.encryptedEndpoints.length}/${this.encryptedEndpoints.length + this.plaintextEndpoints.length}`,
      hmacKeyLength: this.hmacKey.length
    };
  }

  /**
   * 创建加密中间件
   * @returns {function} Express中间件函数
   */
  createEncryptionMiddleware() {
    return (req, res, next) => {
      // 保存原始的res.json方法
      const originalJson = res.json.bind(res);
      
      // 覆盖res.json方法，自动处理加密
      res.json = (data) => {
        try {
          // 修复端点路径解析逻辑（与signatureValidator保持一致）
          let fullPath = req.originalUrl || req.path;
          let endpoint = '';
          
          if (fullPath.includes('/api/')) {
            endpoint = fullPath.replace('/api/', '').replace(/[?#].*$/, ''); // 移除查询参数
          } else if (req.baseUrl && req.baseUrl.includes('/api/')) {
            endpoint = req.baseUrl.replace('/api/', '');
          } else {
            // 从路径中推断端点名称
            endpoint = req.path.replace(/^\//, '').replace(/\/$/, '');
            if (endpoint.includes('get_settings')) endpoint = 'get_settings';
            if (endpoint.includes('get_points')) endpoint = 'get_points';
            if (endpoint.includes('get_auth')) endpoint = 'get_auth';
            if (endpoint.includes('activate')) endpoint = 'activate';
            if (endpoint.includes('refresh_auth')) endpoint = 'refresh_auth';
            if (endpoint.includes('unbind_device')) endpoint = 'unbind_device';
            if (endpoint.includes('toggle_magic_free')) endpoint = 'toggle_magic_free_mode';
            if (endpoint.includes('get_max_config')) endpoint = 'get_max_config';
            if (endpoint.includes('get_code')) endpoint = 'get_code';
          }
          
          // 根据端点类型决定响应格式
          if (this.encryptedEndpoints.includes(endpoint)) {
            // 对需要加密的端点进行AES加密
            try {
              console.log(`🔐 加密端点响应: ${endpoint}`);
              
              // 检查数据中是否已经有 status 和 message（路由已经构造好格式）
              if (data.status && data.message && data.data) {
                // 路由已构造好外层格式，只需加密 data 字段
                const originalMessage = data.message;
                const originalData = data.data;
                const deviceUnbound = originalData.deviceUnbound;
                
                // 提取需要加密的数据（不包含 deviceUnbound）
                const dataToEncrypt = { ...originalData };
                delete dataToEncrypt.deviceUnbound;
                
                // 加密数据
                const encryptionResult = this.encrypt(dataToEncrypt, endpoint);
                
                if (encryptionResult && encryptionResult.status === "success") {
                  console.log(`✅ 加密成功，返回加密响应`);
                  // 构造响应格式（按正确顺序：status, message, data）
                  const response = {
                    status: data.status
                  };
                  
                  // 某些端点需要包含 message 字段（如 refresh_auth）
                  // 必须在 data 之前添加，以保持正确的字段顺序
                  if (originalMessage) {
                    response.message = originalMessage;
                  }
                  
                  // 添加 data 字段
                  response.data = {
                    deviceUnbound: deviceUnbound !== undefined ? deviceUnbound : false,
                    encrypted: encryptionResult.data.encrypted,
                    iv: encryptionResult.data.iv,
                    nonce: encryptionResult.data.nonce,
                    sign: encryptionResult.data.sign,
                    timestamp: encryptionResult.data.timestamp
                  };
                  
                  return originalJson(response);
                } else {
                  console.error(`❌ 加密失败:`, encryptionResult);
                  throw new Error(encryptionResult?.error || 'Encryption failed');
                }
              } else {
                // 旧格式，直接加密整个 data 对象
                const encryptionResult = this.encrypt(data, endpoint);
                
                if (encryptionResult && encryptionResult.status === "success") {
                  console.log(`✅ 加密成功，返回加密响应`);
                  return originalJson(encryptionResult);
                } else {
                  console.error(`❌ 加密失败:`, encryptionResult);
                  throw new Error(encryptionResult?.error || 'Encryption failed');
                }
              }
              
            } catch (encryptError) {
              console.error(`❌ 加密端点 ${endpoint} 错误:`, encryptError.message);
              return originalJson({
                status: 'error',
                message: 'Response encryption failed',
                error: encryptError.message,
                endpoint: endpoint
              });
            }
          } else {
            // 明文端点直接返回
            console.log(`📝 明文端点响应: ${endpoint}`);
            return originalJson(data);
          }
          
        } catch (error) {
          // 加密失败，返回错误响应
          const errorResponse = this.generateErrorResponse(error.message, endpoint, 500);
          return originalJson(errorResponse);
        }
      };
      
      next();
    };
  }

  /**
   * 加密性能测试
   * @param {number} iterations - 测试迭代次数
   * @returns {object} 性能测试结果
   */
  performanceTest(iterations = 1000) {
    const testData = { message: 'Performance test data', value: 12345 };
    const results = {
      iterations,
      totalTime: 0,
      averageTime: 0,
      minTime: Infinity,
      maxTime: 0,
      successCount: 0,
      errorCount: 0
    };

    console.log(`开始AES加密性能测试，迭代次数: ${iterations}`);

    for (let i = 0; i < iterations; i++) {
      const startTime = Date.now();
      
      try {
        const result = this.encrypt(testData);
        const endTime = Date.now();
        const duration = endTime - startTime;
        
        if (result.success) {
          results.successCount++;
          results.totalTime += duration;
          results.minTime = Math.min(results.minTime, duration);
          results.maxTime = Math.max(results.maxTime, duration);
        } else {
          results.errorCount++;
        }
        
      } catch (error) {
        results.errorCount++;
      }
    }

    results.averageTime = results.totalTime / results.successCount;
    results.successRate = `${(results.successCount / iterations * 100).toFixed(2)}%`;

    return results;
  }

  /**
   * 生成加密统计信息
   * @returns {object} 统计信息
   */
  getEncryptionStatistics() {
    const keyValidation = this.validateAESKey();
    
    return {
      configuration: this.getEncryptionConfig(),
      keyValidation: keyValidation,
      endpointDistribution: {
        encrypted: this.encryptedEndpoints.length,
        plaintext: this.plaintextEndpoints.length,
        total: this.encryptedEndpoints.length + this.plaintextEndpoints.length
      },
      supportedOperations: [
        'encrypt',
        'generateSuccessResponse',
        'generatePlaintextResponse',
        'generateResponse',
        'generateErrorResponse',
        'verifyResponseSignature',
        'performanceTest'
      ],
      securityFeatures: {
        randomIV: true,
        randomNonce: true,
        responseSignature: true,
        timestampProtection: true,
        autoPadding: true
      },
      isOperational: keyValidation.valid
    };
  }

  /**
   * 创建端点响应模板
   * @param {string} endpoint - 端点名称
   * @returns {object} 响应模板
   */
  createResponseTemplate(endpoint) {
    const testData = this.generateTestData(endpoint);
    
    if (this.shouldEncrypt(endpoint, testData)) {
      const template = this.generateSuccessResponse(testData, endpoint);
      return {
        endpoint,
        type: 'encrypted',
        template,
        structure: {
          code: 200,
          status: 'success',
          message: 'string',
          data: {
            encrypted: 'base64_string',
            iv: 'base64_string',
            nonce: 'hex32_string',
            sign: 'hex64_string',
            timestamp: 'number'
          }
        }
      };
    } else {
      const template = this.generatePlaintextResponse(testData, endpoint);
      return {
        endpoint,
        type: 'plaintext',
        template,
        structure: {
          code: 'number',
          data: 'object',
          message: 'string', 
          success: 'boolean',
          timestamp: 'number',
          endpoint: 'string'
        }
      };
    }
  }

  /**
   * 获取所有端点的响应模板
   * @returns {object} 所有端点模板
   */
  getAllResponseTemplates() {
    const allEndpoints = [...this.encryptedEndpoints, ...this.plaintextEndpoints];
    const templates = {};

    for (const endpoint of allEndpoints) {
      templates[endpoint] = this.createResponseTemplate(endpoint);
    }

    return {
      templates,
      totalEndpoints: allEndpoints.length,
      encryptedCount: this.encryptedEndpoints.length,
      plaintextCount: this.plaintextEndpoints.length
    };
  }

  /**
   * 测试加密兼容性（与Web Crypto API解密兼容性）
   * @returns {object} 兼容性测试结果
   */
  testWebCryptoCompatibility() {
    const testData = { test: 'compatibility', timestamp: Date.now() };
    
    try {
      const encryptResult = this.encrypt(testData);
      
      if (!encryptResult.success) {
        throw new Error(encryptResult.error);
      }

      // 模拟客户端解密测试
      const decryptResult = this.simulateClientDecrypt(encryptResult.encrypted, encryptResult.iv);
      
      return {
        compatible: decryptResult.success,
        encryption: {
          inputData: testData,
          encrypted: encryptResult.encrypted.substring(0, 50) + '...',
          iv: encryptResult.iv,
          nonce: encryptResult.nonce,
          dataLength: encryptResult.metadata.dataLength,
          encryptedLength: encryptResult.metadata.encryptedLength
        },
        decryption: decryptResult,
        roundTrip: decryptResult.success && 
                   JSON.stringify(decryptResult.data.test) === JSON.stringify(testData.test)
      };

    } catch (error) {
      return {
        compatible: false,
        error: error.message
      };
    }
  }
}

// 导出AES加密处理器类
module.exports = EncryptionHandler;