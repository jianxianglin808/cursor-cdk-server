// src/engines/codePatchEngine.js - 代码补丁引擎实现
// 严格按照架构文件.md和api_get_max_config端点拦截数据标准实现

class CodePatchEngine {
  constructor(permissionEngine) {
    this.permissionEngine = permissionEngine;
    
    // 代码修改指令（严格匹配架构文件.md）
    this.patchConfig = {
      maxModeModification: {
        original: "d?.modelOverride&&(w.modelName=d.modelOverride),d?.maxModeOverride!==void 0&&(w.maxMode=d.maxModeOverride);",
        modified: "if(w.maxMode===true){w.maxMode=false};d?.modelOverride&&(w.modelName=d.modelOverride),d?.maxModeOverride!==void 0&&(w.maxMode=d.maxModeOverride);",
        purpose: [
          "强制关闭Cursor原生Max模式",
          "应用插件自己的Max逻辑", 
          "实现绕过官方Max限制"
        ],
        description: "Max模式代码修改指令"
      }
    };
    
    // 响应格式配置
    this.responseFormats = {
      success: {
        config: {
          modifications: []
        }
      },
      permissionDenied: {
        code: 403,
        message: "🤖MAX模型 | 仅对【月/季/年卡】用户开放",
        success: false
      }
    };
    
    // 允许使用Max功能的CDK类型
    this.maxEnabledCDKTypes = ['MONTHPRO', 'QUARTERPRO', 'MONTH', 'QUARTER'];
  }

  /**
   * 检查CursorMax权限
   * @param {string} cdk - CDK字符串
   * @returns {object} 权限检查结果
   */
  async checkMaxPermission(cdk) {
    try {
      const permissionResult = await this.permissionEngine.checkPermission(cdk, 'cursor_max');
      return permissionResult;
    } catch (error) {
      return {
        allowed: false,
        error: error.message
      };
    }
  }

  /**
   * 生成Max配置响应（匹配api_get_max_config端点）
   * @param {string} cdk - CDK字符串
   * @param {string} version - 客户端版本
   * @param {string} deviceCode - 设备码
   * @returns {object} Max配置响应
   */
  async generateMaxConfigResponse(cdk, version, deviceCode) {
    try {
      // 检查CursorMax权限
      const permission = await this.checkMaxPermission(cdk);
      
      if (!permission.allowed) {
        // 权限不足响应（严格匹配架构文件.md格式）
        return {
          success: false,
          code: this.responseFormats.permissionDenied.code,
          message: this.responseFormats.permissionDenied.message,
          data: this.responseFormats.permissionDenied,
          permission: {
            allowed: false,
            cdkType: permission.cdkType,
            requiredTypes: this.maxEnabledCDKTypes,
            errorMessage: permission.errorMessage
          },
          metadata: {
            cdk,
            version,
            deviceCode,
            timestamp: Date.now()
          }
        };
      }

      // 权限充足，生成代码修改指令
      const modification = this.patchConfig.maxModeModification;
      
      const successResponse = {
        config: {
          modifications: [{
            originalCode: modification.original,
            modifiedCode: modification.modified
          }]
        }
      };

      return {
        success: true,
        code: 200,
        message: "Max配置获取成功",
        data: successResponse,
        permission: {
          allowed: true,
          cdkType: permission.cdkType,
          level: permission.level
        },
        metadata: {
          cdk,
          version,
          deviceCode,
          timestamp: Date.now(),
          modificationsCount: 1
        }
      };

    } catch (error) {
      return {
        success: false,
        code: 500,
        message: "Internal server error",
        error: error.message,
        cdk,
        version,
        deviceCode
      };
    }
  }

  /**
   * 生成代码补丁详细信息
   * @param {string} patchType - 补丁类型
   * @returns {object} 补丁详细信息
   */
  getPatchDetails(patchType = 'maxModeModification') {
    const patch = this.patchConfig[patchType];
    
    if (!patch) {
      return {
        error: `Unknown patch type: ${patchType}`,
        availableTypes: Object.keys(this.patchConfig)
      };
    }

    return {
      patchType,
      original: patch.original,
      modified: patch.modified,
      purpose: patch.purpose,
      description: patch.description,
      analysis: {
        originalLength: patch.original.length,
        modifiedLength: patch.modified.length,
        lengthDifference: patch.modified.length - patch.original.length,
        addedCode: "if(w.maxMode===true){w.maxMode=false};",
        modification: "在原代码前添加Max模式强制关闭逻辑"
      },
      compatibility: {
        targetFunction: "Cursor Max模式控制函数",
        effect: "强制禁用原生Max，启用插件Max逻辑",
        riskLevel: "低风险（仅修改Max模式行为）"
      }
    };
  }

  /**
   * 验证代码补丁格式
   * @param {object} modification - 修改对象
   * @returns {object} 验证结果
   */
  validateModification(modification) {
    const result = {
      valid: true,
      errors: []
    };

    // 检查必需字段
    if (!modification.originalCode) {
      result.valid = false;
      result.errors.push('Missing originalCode field');
    }

    if (!modification.modifiedCode) {
      result.valid = false;
      result.errors.push('Missing modifiedCode field');
    }

    // 检查代码格式
    if (modification.originalCode && typeof modification.originalCode !== 'string') {
      result.valid = false;
      result.errors.push('originalCode must be a string');
    }

    if (modification.modifiedCode && typeof modification.modifiedCode !== 'string') {
      result.valid = false;
      result.errors.push('modifiedCode must be a string');
    }

    // 检查代码长度
    if (modification.originalCode && modification.originalCode.length === 0) {
      result.valid = false;
      result.errors.push('originalCode cannot be empty');
    }

    if (modification.modifiedCode && modification.modifiedCode.length === 0) {
      result.valid = false;
      result.errors.push('modifiedCode cannot be empty');
    }

    // 检查是否为有效的JavaScript代码格式
    if (modification.originalCode && modification.modifiedCode) {
      if (!modification.originalCode.includes('d?.modelOverride') || 
          !modification.modifiedCode.includes('d?.modelOverride')) {
        result.errors.push('Code modification should contain expected patterns');
      }
    }

    return result;
  }

  /**
   * 获取支持的补丁类型
   * @returns {object} 支持的补丁类型信息
   */
  getSupportedPatchTypes() {
    const types = {};
    
    for (const [key, config] of Object.entries(this.patchConfig)) {
      types[key] = {
        description: config.description,
        purpose: config.purpose,
        hasOriginalCode: Boolean(config.original),
        hasModifiedCode: Boolean(config.modified),
        originalCodeLength: config.original ? config.original.length : 0,
        modifiedCodeLength: config.modified ? config.modified.length : 0
      };
    }

    return {
      supportedTypes: types,
      totalTypes: Object.keys(types).length,
      defaultType: 'maxModeModification'
    };
  }

  /**
   * 生成补丁应用指南
   * @param {string} patchType - 补丁类型
   * @returns {object} 应用指南
   */
  generatePatchGuide(patchType = 'maxModeModification') {
    const patch = this.patchConfig[patchType];
    
    if (!patch) {
      return {
        error: `Unknown patch type: ${patchType}`
      };
    }

    return {
      patchType,
      title: "Cursor Max模式代码补丁应用指南",
      steps: [
        {
          step: 1,
          action: "定位目标代码",
          description: "在Cursor客户端代码中找到以下原始代码片段",
          code: patch.original,
          location: "Max模式控制相关文件"
        },
        {
          step: 2,
          action: "备份原始代码",
          description: "在修改前备份原始代码文件",
          warning: "务必保留原始文件备份"
        },
        {
          step: 3,
          action: "应用代码修改",
          description: "将原始代码替换为修改后的代码",
          originalCode: patch.original,
          modifiedCode: patch.modified,
          changes: "在原代码前添加强制关闭Max模式的逻辑"
        },
        {
          step: 4,
          action: "验证修改效果",
          description: "重启Cursor客户端并验证Max功能是否按预期工作",
          expected: "Max模式应使用插件逻辑而非官方逻辑"
        }
      ],
      technicalDetails: {
        purpose: patch.purpose,
        riskLevel: "低",
        reversible: "是",
        compatibility: "适用于支持Max功能的Cursor版本"
      },
      warnings: [
        "请确保具有Max功能权限（月卡/季卡用户）",
        "修改前务必备份原始文件",
        "仅在理解代码修改影响的情况下进行操作"
      ]
    };
  }

  /**
   * 检查CDK是否支持Max功能
   * @param {string} cdkType - CDK类型
   * @returns {boolean} 是否支持
   */
  isCDKMaxEnabled(cdkType) {
    return this.maxEnabledCDKTypes.includes(cdkType);
  }

  /**
   * 获取Max功能权限要求
   * @returns {object} 权限要求信息
   */
  getMaxPermissionRequirements() {
    return {
      allowedCDKTypes: this.maxEnabledCDKTypes,
      deniedCDKTypes: ['DAYPRO', 'WEEKPRO', 'DAY', 'WEEK'],
      requirements: {
        'MONTHPRO': '月卡Pro版用户',
        'QUARTERPRO': '季卡Pro版用户',
        'MONTH': '月卡普通版用户',
        'QUARTER': '季卡普通版用户'
      },
      errorMessage: this.responseFormats.permissionDenied.message,
      permissionLevel: 'MAX_ENABLED'
    };
  }

  /**
   * 生成补丁统计信息
   * @returns {object} 统计信息
   */
  getPatchStatistics() {
    const maxPatch = this.patchConfig.maxModeModification;
    
    return {
      totalPatches: Object.keys(this.patchConfig).length,
      maxModeModification: {
        originalCodeLength: maxPatch.original.length,
        modifiedCodeLength: maxPatch.modified.length,
        addedCodeLength: maxPatch.modified.length - maxPatch.original.length,
        purposeCount: maxPatch.purpose.length
      },
      supportedCDKTypes: this.maxEnabledCDKTypes.length,
      responseFormats: Object.keys(this.responseFormats).length,
      permissionEngine: Boolean(this.permissionEngine),
      isOperational: true
    };
  }

  /**
   * 创建自定义代码补丁
   * @param {string} name - 补丁名称
   * @param {string} original - 原始代码
   * @param {string} modified - 修改后代码
   * @param {string[]} purpose - 修改目的
   * @param {string} description - 描述
   * @returns {object} 创建结果
   */
  createCustomPatch(name, original, modified, purpose, description) {
    try {
      // 验证输入
      if (!name || !original || !modified) {
        throw new Error('Missing required parameters: name, original, modified');
      }

      if (this.patchConfig[name]) {
        throw new Error(`Patch ${name} already exists`);
      }

      // 创建补丁配置
      this.patchConfig[name] = {
        original,
        modified,
        purpose: Array.isArray(purpose) ? purpose : [purpose],
        description: description || `Custom patch: ${name}`
      };

      return {
        success: true,
        name,
        patch: this.patchConfig[name],
        totalPatches: Object.keys(this.patchConfig).length
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        name
      };
    }
  }

  /**
   * 获取代码补丁引擎配置信息
   * @returns {object} 配置信息
   */
  getCodePatchEngineInfo() {
    return {
      engineName: 'CodePatchEngine',
      version: '1.0.0',
      patchTypes: Object.keys(this.patchConfig),
      maxEnabledCDKTypes: this.maxEnabledCDKTypes,
      responseFormats: Object.keys(this.responseFormats),
      features: [
        'Max模式代码修改',
        '权限检查集成',
        '自定义补丁支持',
        '补丁验证和统计'
      ],
      dependencies: {
        permissionEngine: Boolean(this.permissionEngine)
      }
    };
  }
}

// 导出代码补丁引擎类
module.exports = CodePatchEngine;

