// src/middleware/signatureValidator.js - HMAC签名验证器
// 严格按照架构文件.md和各个端点拦截数据标准实现

const crypto = require('crypto');

class SignatureValidator {
  constructor(hmacKey) {
    // HMAC签名密钥（使用验证正确的明文代码密钥）
    this.hmacKey = hmacKey || 'Kj8#mN5$pL9&vX3@qR4tY7wZ2*hC6bM1';
    
    // 签名算法配置
    this.algorithm = 'sha256';
    this.encoding = 'utf8';
    this.outputFormat = 'hex';
    
    // 端点参数配置（严格匹配架构文件.md）
    this.endpointParams = {
      // 3参数签名
      'get_auth': {
        paramCount: 3,
        params: ['cdk', 'timestamp'],
        sortMethod: 'alphabetical'
      },
      
      // 4参数签名
      'get_points': {
        paramCount: 4,
        params: ['cdk', 'device_code', 'timestamp'],
        sortMethod: 'timestamp_only', // 🔥 只使用 timestamp 字符串
        signatureParams: ['timestamp'] // 实际参与签名的参数
      },
      'refresh_auth': {
        paramCount: 5,  // cdk + device_code + version + forced + timestamp
        params: ['cdk', 'device_code', 'version', 'forced', 'timestamp'],
        sortMethod: 'direct_concat'  // 直接拼接，不排序
      },
      'get_settings': {
        paramCount: 4,
        params: ['author_id', 'device_code', 'timestamp'],
        sortMethod: 'alphabetical'
      },
      'unbind_device': {
        paramCount: 4,
        params: ['cdk', 'device_code', 'timestamp'],
        sortMethod: 'alphabetical'
      },
      'toggle_magic_free_mode': {
        paramCount: 4,
        params: ['cdk', 'device_code', 'enabled', 'timestamp'],
        sortMethod: 'direct_concat', // 🔥 直接拼接：cdk + device_code + enabled + timestamp
        signatureParams: ['cdk', 'device_code', 'enabled', 'timestamp']
      },
      
      // 5参数签名
      'get_max_config': {
        paramCount: 5,
        params: ['cdk', 'device_code', 'timestamp', 'version'],
        sortMethod: 'fixed_order' // 固定顺序：cdk → device_code → timestamp → version
      },
      
      // 6参数签名
      'activate': {
        paramCount: 6,
        params: ['author_id', 'cdk', 'device_code', 'timestamp', 'version'],
        sortMethod: 'direct_concat', // 🔥 直接拼接：cdk + version + timestamp + author_id (device_code不参与)
        signatureParams: ['cdk', 'version', 'timestamp', 'author_id'] // 实际参与签名的参数
      },
      'get_code': {
        paramCount: 'dynamic', // 🔥 动态：5参数（模式1）或 6参数（模式2）
        params: {
          mode1: ['cdk', 'device_code', 'timestamp', 'version', 'max_status'],  // 5参数：获取完整代码
          mode2: ['cdk', 'client_hashes', 'device_code', 'timestamp', 'version']  // 6参数：文件验证
        },
        sortMethod: 'dynamic', // 动态判断：模式1直接拼接，模式2复杂签名
        description: '根据是否有 client_hashes 参数自动判断模式'
      },
      'get_restore_code': {
        paramCount: 'dynamic', // 🔥 动态：5参数（模式1）或 6参数（模式2）
        params: {
          mode1: ['cdk', 'device_code', 'timestamp', 'version'],  // 5参数：获取完整还原代码
          mode2: ['cdk', 'client_restore_hashes', 'device_code', 'timestamp', 'version']  // 6参数：文件验证
        },
        sortMethod: 'dynamic', // 动态判断：模式1直接拼接，模式2复杂签名
        description: '根据是否有 client_restore_hashes 参数自动判断模式'
      }
    };
  }

  /**
   * 3参数签名验证（get_auth端点）
   * @param {object} params - 参数对象
   * @returns {string} 生成的签名
   */
  validate3Params(params) {
    // get_auth: 使用URLSearchParams格式（键排序：cdk, timestamp）
    const sortedParams = { 
      cdk: params.cdk, 
      timestamp: params.timestamp 
    };
    
    const urlParams = new (require('url').URLSearchParams)(sortedParams);
    const signatureString = urlParams.toString();
    return crypto.createHmac('sha256', this.hmacKey).update(signatureString, 'utf8').digest('hex');
  }

  /**
   * 4参数签名验证（多个端点）
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {string} 生成的签名
   */
  validate4Params(params, endpoint = 'get_points') {
    if (endpoint === 'get_settings') {
      // get_settings特殊算法：device_code + timestamp + author_id (直接拼接)
      const signatureString = params.device_code + params.timestamp + params.author_id;
      return crypto.createHmac('sha256', this.hmacKey).update(signatureString, 'utf8').digest('hex');
    } else if (endpoint === 'get_points') {
      // get_points特殊算法：只使用 timestamp 字符串
      // 🔥 插件端只用 timestamp.toString() 生成签名
      const signatureString = String(params.timestamp);
      console.log(`🔑 [get_points签名] 签名字符串: "${signatureString}"`);
      return crypto.createHmac('sha256', this.hmacKey).update(signatureString, 'utf8').digest('hex');
    } else if (endpoint === 'toggle_magic_free_mode') {
      // toggle_magic_free_mode特殊算法：cdk + device_code + enabled + timestamp (直接拼接)
      // 🔥 enabled 是 0 或 1
      const signatureString = params.cdk + params.device_code + params.enabled + params.timestamp;
      console.log(`🔑 [toggle_magic_free_mode签名] 签名字符串: "${signatureString.substring(0, 80)}..."`);
      return crypto.createHmac('sha256', this.hmacKey).update(signatureString, 'utf8').digest('hex');
    } else {
      // 其他4参数端点：使用URLSearchParams格式（键排序）
      const keys = Object.keys(params).filter(k => k !== 'sign').sort();
      const sortedParams = {};
      keys.forEach(key => sortedParams[key] = params[key]);
      
      const urlParams = new (require('url').URLSearchParams)(sortedParams);
      const signatureString = urlParams.toString();
      return crypto.createHmac('sha256', this.hmacKey).update(signatureString, 'utf8').digest('hex');
    }
  }

  /**
   * 5参数签名验证（get_max_config 和 refresh_auth 端点）
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {string} 生成的签名
   */
  validate5Params(params, endpoint = 'get_max_config') {
    if (endpoint === 'refresh_auth') {
      // refresh_auth: cdk + device_code + version + forced + timestamp (直接拼接)
      // 🔥 forced 是 0 或 1
      const forcedFlag = params.forced ? 1 : 0;
      const signatureString = params.cdk + params.device_code + params.version + forcedFlag + params.timestamp;
      console.log(`🔑 [refresh_auth签名] 详细调试:`);
      console.log(`   cdk: ${params.cdk} (长度: ${params.cdk.length})`);
      console.log(`   device_code: ${params.device_code} (长度: ${params.device_code.length})`);
      console.log(`   version: ${params.version} (长度: ${params.version.length})`);
      console.log(`   forced: ${params.forced} (类型: ${typeof params.forced}, flag: ${forcedFlag})`);
      console.log(`   timestamp: ${params.timestamp} (长度: ${String(params.timestamp).length})`);
      console.log(`   签名字符串: "${signatureString}" (长度: ${signatureString.length})`);
      return this.generateSignatureFromString(signatureString);
    } else {
      // get_max_config: cdk + version + timestamp (直接拼接)
      // 🔥 注意：device_code 不参与签名！
      const signatureString = params.cdk + params.version + params.timestamp;
      console.log(`🔑 [get_max_config签名] 签名字符串: "${signatureString}"`);
      return this.generateSignatureFromString(signatureString);
    }
  }

  /**
   * 5或6参数签名验证（支持动态参数）
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {string} 生成的签名
   */
  validate6Params(params, endpoint = 'activate') {
    if (endpoint === 'get_code') {
      // get_code: 动态判断模式
      return this.validateGetCodeParams(params);
    } else if (endpoint === 'activate') {
      // activate: 直接拼接 cdk + version + timestamp + author_id
      // 🔥 注意：device_code 不参与签名！
      const signString = params.cdk + params.version + params.timestamp + params.author_id;
      
      console.log(`🔑 [activate签名] 拼接字符串: cdk(${params.cdk}) + version(${params.version}) + timestamp(${params.timestamp}) + author_id(${params.author_id})`);
      console.log(`🔑 [activate签名] 完整字符串: "${signString}"`);
      
      return this.generateSignatureFromString(signString);
    } else {
      // 其他端点: 标准字母序排序
      const keys = Object.keys(params).filter(k => k !== 'sign').sort();
      const sortedParams = {};
      keys.forEach(key => sortedParams[key] = params[key]);
      
      return this.generateSignature(sortedParams);
    }
  }
  
  /**
   * 5参数签名验证（兼容 get_code 模式1）
   * @param {object} params - 参数对象
   * @returns {string} 生成的签名
   */
  validate5ParamsGetCode(params) {
    // get_code 模式1: 直接拼接 cdk + version + timestamp
    const signString = params.cdk + params.version + params.timestamp;
    return this.generateSignatureFromString(signString);
  }

  /**
   * get_code端点特殊签名验证
   * 🔥 插件端统一使用简单签名：cdk + version + timestamp
   * ⚠️  无论是否有 client_hashes，签名算法都相同！
   * 
   * @param {object} params - 参数对象
   * @returns {string} 生成的签名
   */
  validateGetCodeParams(params) {
    // ✅ 插件端的实际签名算法：直接拼接 cdk + version + timestamp
    // 即使有 client_hashes，签名中也不包含它！
    const signString = params.cdk + params.version + params.timestamp;
    
    const mode = params.client_hashes ? '文件验证' : '获取完整代码';
    console.log(`🔑 [get_code-${mode}] 签名字符串: "${signString}"`);
    console.log(`   CDK: "${params.cdk}"`);
    console.log(`   VERSION: "${params.version}"`);
    console.log(`   TIMESTAMP: "${params.timestamp}"`);
    if (params.client_hashes) {
      console.log(`   ⚠️  虽有 client_hashes，但不参与签名计算`);
    }
    
    const signature = this.generateSignatureFromString(signString);
    console.log(`   生成的签名: ${signature}`);
    
    return signature;
  }

  /**
   * get_restore_code端点特殊签名验证
   * 🔥 与 get_code 端点完全相同的签名算法
   * ⚠️  无论是否有 client_restore_hashes，签名算法都相同！
   * 
   * @param {object} params - 参数对象
   * @returns {string} 生成的签名
   */
  validateGetRestoreCodeParams(params) {
    // ✅ 插件端的实际签名算法：直接拼接 cdk + version + timestamp
    // 即使有 client_restore_hashes，签名中也不包含它！
    const signString = params.cdk + params.version + params.timestamp;
    
    const mode = params.client_restore_hashes ? '文件验证' : '获取完整还原代码';
    console.log(`🔑 [get_restore_code-${mode}] 签名字符串: "${signString}"`);
    console.log(`   CDK: "${params.cdk}"`);
    console.log(`   VERSION: "${params.version}"`);
    console.log(`   TIMESTAMP: "${params.timestamp}"`);
    if (params.client_restore_hashes) {
      console.log(`   ⚠️  虽有 client_restore_hashes，但不参与签名计算`);
    }
    
    const signature = this.generateSignatureFromString(signString);
    console.log(`   生成的签名: ${signature}`);
    
    return signature;
  }

  /**
   * 通用签名验证（根据端点自动选择）
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {object} 验证结果
   */
  validateSignature(params, endpoint) {
    try {
      if (!params || !params.sign) {
        throw new Error('Missing signature parameter');
      }

      const expectedSignature = this.generateSignatureForEndpoint(params, endpoint);
      const providedSignature = params.sign;
      
      const isValid = expectedSignature === providedSignature;
      
      return {
        valid: isValid,
        endpoint,
        providedSignature,
        expectedSignature: isValid ? expectedSignature : '[REDACTED]',
        algorithm: `HMAC-${this.algorithm.toUpperCase()}`,
        paramCount: this.getParamCount(params, endpoint),
        message: isValid ? 'Signature valid' : 'Signature mismatch'
      };

    } catch (error) {
      return {
        valid: false,
        endpoint,
        error: error.message
      };
    }
  }

  /**
   * 根据端点生成签名
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {string} 生成的签名
   */
  generateSignatureForEndpoint(params, endpoint) {
    const config = this.endpointParams[endpoint];
    
    if (!config) {
      // 自动检测参数数量
      const paramCount = this.getParamCount(params, endpoint);
      return this.generateSignatureByParamCount(params, paramCount, endpoint);
    }

    // 🔥 特殊处理：get_code 端点的动态参数
    if (config.paramCount === 'dynamic' && endpoint === 'get_code') {
      return this.validateGetCodeParams(params);
    }

    // 🔥 特殊处理：get_restore_code 端点的动态参数
    if (config.paramCount === 'dynamic' && endpoint === 'get_restore_code') {
      return this.validateGetRestoreCodeParams(params);
    }

    switch (config.paramCount) {
      case 3:
        return this.validate3Params(params);
      case 4:
        return this.validate4Params(params, endpoint);
      case 5:
        return this.validate5Params(params, endpoint);
      case 6:
        return this.validate6Params(params, endpoint);
      default:
        throw new Error(`Unsupported param count: ${config.paramCount}`);
    }
  }

  /**
   * 根据参数数量生成签名
   * @param {object} params - 参数对象
   * @param {number} paramCount - 参数数量
   * @param {string} endpoint - 端点名称
   * @returns {string} 生成的签名
   */
  generateSignatureByParamCount(params, paramCount, endpoint = '') {
    switch (paramCount) {
      case 3:
        return this.validate3Params(params);
      case 4:
        return this.validate4Params(params, endpoint);
      case 5:
        // 🔥 特殊处理：如果是 get_code 且没有 client_hashes，使用特殊签名
        if (endpoint === 'get_code' && !params.client_hashes) {
          return this.validate5ParamsGetCode(params);
        }
        return this.validate5Params(params, endpoint);
      case 6:
        return this.validate6Params(params, endpoint);
      default:
        throw new Error(`Unsupported param count: ${paramCount}`);
    }
  }

  /**
   * 获取参数数量（排除sign）
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {number} 参数数量
   */
  getParamCount(params, endpoint) {
    // 排除sign参数后的数量
    const keys = Object.keys(params).filter(k => k !== 'sign');
    return keys.length;
  }

  /**
   * 标准签名生成（字母序排序）
   * @param {object} sortedParams - 已排序的参数对象
   * @returns {string} 签名
   */
  generateSignature(sortedParams) {
    const signString = Object.keys(sortedParams)
      .sort()
      .map(key => `${key}=${sortedParams[key]}`)
      .join('&');
    
    return this.generateSignatureFromString(signString);
  }

  /**
   * 固定顺序签名生成（用于get_max_config）
   * @param {object} orderedParams - 固定顺序的参数对象
   * @returns {string} 签名
   */
  generateSignatureFixedOrder(orderedParams) {
    const signString = Object.keys(orderedParams)
      .map(key => `${key}=${orderedParams[key]}`)
      .join('&');
    
    return this.generateSignatureFromString(signString);
  }

  /**
   * 从签名字符串生成HMAC签名
   * @param {string} signString - 签名字符串
   * @returns {string} HMAC签名
   */
  generateSignatureFromString(signString) {
    return crypto.createHmac(this.algorithm, this.hmacKey)
                 .update(signString, this.encoding)
                 .digest(this.outputFormat);
  }

  /**
   * 批量验证签名
   * @param {array} requestList - 请求列表 [{params, endpoint}, ...]
   * @returns {object} 批量验证结果
   */
  batchValidateSignatures(requestList) {
    const results = [];
    let validCount = 0;
    let invalidCount = 0;

    for (const request of requestList) {
      const result = this.validateSignature(request.params, request.endpoint);
      results.push({
        endpoint: request.endpoint,
        ...result
      });
      
      if (result.valid) {
        validCount++;
      } else {
        invalidCount++;
      }
    }

    return {
      results,
      summary: {
        total: requestList.length,
        valid: validCount,
        invalid: invalidCount,
        successRate: `${(validCount / requestList.length * 100).toFixed(2)}%`
      },
      timestamp: Date.now()
    };
  }

  /**
   * 生成测试签名数据
   * @param {string} endpoint - 端点名称
   * @returns {object} 测试数据
   */
  generateTestSignatureData(endpoint) {
    const timestamp = Date.now();
    const baseParams = {
      cdk: 'WEEKPRO-6555-A841-C530',
      timestamp: timestamp,
      device_code: 'CI_4a032391a347ab6057b98c5babdac918623dc0e4d14d99b6022811bb3d750b8c',
      version: '1.6.35',
      author_id: '446556815'
    };

    let testParams = {};
    let expectedParams = [];

    switch (endpoint) {
      case 'get_auth':
        testParams = {
          cdk: baseParams.cdk,
          timestamp: baseParams.timestamp
        };
        expectedParams = ['cdk', 'timestamp'];
        break;

      case 'get_points':
      case 'refresh_auth':
      case 'unbind_device':
      case 'toggle_magic_free_mode':
        testParams = {
          cdk: baseParams.cdk,
          device_code: baseParams.device_code,
          timestamp: baseParams.timestamp
        };
        expectedParams = ['cdk', 'device_code', 'timestamp'];
        break;

      case 'get_settings':
        testParams = {
          author_id: baseParams.author_id,
          device_code: baseParams.device_code,
          timestamp: baseParams.timestamp
        };
        expectedParams = ['author_id', 'device_code', 'timestamp'];
        break;

      case 'get_max_config':
        testParams = {
          cdk: baseParams.cdk,
          device_code: baseParams.device_code,
          timestamp: baseParams.timestamp,
          version: baseParams.version
        };
        expectedParams = ['cdk', 'device_code', 'timestamp', 'version'];
        break;

      case 'activate':
        testParams = {
          author_id: baseParams.author_id,
          cdk: baseParams.cdk,
          device_code: baseParams.device_code,
          timestamp: baseParams.timestamp,
          version: baseParams.version
        };
        expectedParams = ['author_id', 'cdk', 'device_code', 'timestamp', 'version'];
        break;

      case 'get_code':
        testParams = {
          cdk: baseParams.cdk,
          client_hashes: {
            f1: 'a1b2c3d4e5f6789012345678901234ab',
            f2: 'b2c3d4e5f6789012345678901234abc1',
            f3: 'c3d4e5f6789012345678901234abc12d',
            f4: 'd4e5f6789012345678901234abc123ef'
          },
          device_code: baseParams.device_code,
          timestamp: baseParams.timestamp,
          version: baseParams.version
        };
        expectedParams = ['cdk', 'client_hashes', 'device_code', 'timestamp', 'version'];
        break;

      default:
        throw new Error(`Unknown endpoint: ${endpoint}`);
    }

    // 生成签名
    const signature = this.generateSignatureForEndpoint(testParams, endpoint);
    testParams.sign = signature;

    return {
      endpoint,
      params: testParams,
      expectedParams,
      signature,
      paramCount: expectedParams.length,
      timestamp
    };
  }

  /**
   * 获取签名验证器配置信息
   * @returns {object} 配置信息
   */
  getValidatorConfig() {
    return {
      algorithm: `HMAC-${this.algorithm.toUpperCase()}`,
      keyLength: this.hmacKey.length,
      encoding: this.encoding,
      outputFormat: this.outputFormat,
      supportedEndpoints: Object.keys(this.endpointParams),
      paramCountDistribution: {
        '3params': Object.values(this.endpointParams).filter(e => e.paramCount === 3).length,
        '4params': Object.values(this.endpointParams).filter(e => e.paramCount === 4).length,
        '5params': Object.values(this.endpointParams).filter(e => e.paramCount === 5).length,
        '6params': Object.values(this.endpointParams).filter(e => e.paramCount === 6).length
      },
      specialHandling: {
        'get_max_config': '5参数固定顺序',
        'get_code': 'client_hashes需要JSON.stringify + encodeURIComponent'
      }
    };
  }

  /**
   * 验证签名并返回详细信息
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {object} 详细验证结果
   */
  validateSignatureDetailed(params, endpoint) {
    const startTime = Date.now();
    
    try {
      // 基础验证
      const basicResult = this.validateSignature(params, endpoint);
      
      // 生成详细信息
      const config = this.endpointParams[endpoint];
      const signString = this.generateSignStringForEndpoint(params, endpoint);
      
      const result = {
        ...basicResult,
        details: {
          endpoint,
          signatureString: signString,
          parameterCount: this.getParamCount(params, endpoint),
          expectedParameters: config ? config.params : Object.keys(params).filter(k => k !== 'sign'),
          sortMethod: config ? config.sortMethod : 'auto_detected',
          hmacKeyLength: this.hmacKey.length,
          algorithm: `HMAC-${this.algorithm.toUpperCase()}`,
          processingTime: Date.now() - startTime
        }
      };

      return result;

    } catch (error) {
      return {
        valid: false,
        error: error.message,
        endpoint,
        processingTime: Date.now() - startTime
      };
    }
  }

  /**
   * 生成端点的签名字符串（用于调试）
   * @param {object} params - 参数对象
   * @param {string} endpoint - 端点名称
   * @returns {string} 签名字符串
   */
  generateSignStringForEndpoint(params, endpoint) {
    switch (endpoint) {
      case 'get_auth':
        return `cdk=${params.cdk}&timestamp=${params.timestamp}`;

      case 'get_max_config':
        return `cdk=${params.cdk}&device_code=${params.device_code}&timestamp=${params.timestamp}&version=${params.version}`;

      case 'get_code':
        return `cdk=${params.cdk}&client_hashes=${encodeURIComponent(JSON.stringify(params.client_hashes))}&device_code=${params.device_code}&timestamp=${params.timestamp}&version=${params.version}`;

      default:
        // 标准字母序排序
        const keys = Object.keys(params).filter(k => k !== 'sign').sort();
        return keys.map(key => `${key}=${params[key]}`).join('&');
    }
  }

  /**
   * 检查HMAC密钥有效性
   * @returns {object} 密钥检查结果
   */
  checkHMACKey() {
    const expectedLength = 64; // 64字符 (256位)
    const expectedPattern = /^[a-f0-9]+$/i;

    return {
      valid: this.hmacKey.length === expectedLength && expectedPattern.test(this.hmacKey),
      keyLength: this.hmacKey.length,
      expectedLength,
      isHexFormat: expectedPattern.test(this.hmacKey),
      strength: this.hmacKey.length >= 64 ? '强' : '弱',
      algorithm: `HMAC-${this.algorithm.toUpperCase()}`
    };
  }

  /**
   * 生成签名验证中间件
   * @returns {function} Express中间件函数
   */
  createValidationMiddleware() {
    return (req, res, next) => {
      try {
        // 从原始URL或baseUrl+path获取完整路径
        let fullPath = req.originalUrl || req.path;
        let endpoint = '';
        
        // 尝试多种路径解析方式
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
          if (endpoint.includes('get_restore_code')) endpoint = 'get_restore_code';  // ⚠️ 必须在 get_code 之前
          if (endpoint.includes('get_code')) endpoint = 'get_code';
        }
        
        const validation = this.validateSignature(req.body, endpoint);
        
        if (!validation.valid) {
          console.log(`❌ 签名验证失败: ${endpoint}`);
          console.log(`   提供的签名: ${validation.providedSignature}`);
          console.log(`   期望的签名: ${validation.expectedSignature || '[计算失败]'}`);
          console.log(`   错误信息: ${validation.message || validation.error || '签名不匹配'}`);
          console.log(`   请求参数:`, JSON.stringify(req.body, null, 2));
          
          // 🔥 严格模式：拒绝无效签名（但不终止服务器）
          return res.status(401).json({
            success: false,
            code: 401,
            error: 'Invalid signature', 
            message: validation.message || validation.error || 'Signature verification failed',
            endpoint,
          });
        } else {
          console.log(`✅ 签名验证成功: ${endpoint}`);
        }
        
        // 将验证结果添加到请求对象
        req.signatureValidation = validation;
        next();
        
      } catch (error) {
        console.error('签名验证中间件错误:', error);
        res.status(500).json({
          success: false,
          error: 'Signature validation error',
          message: error.message
        });
      }
    };
  }
}

// 导出签名验证器类
module.exports = SignatureValidator;
