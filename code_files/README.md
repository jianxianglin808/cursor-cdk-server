# 📦 代码文件存储目录

## 📂 目录结构

```
code_files/
  ├─ versions/
  │   ├─ 1.6.35/
  │   │   ├─ f1_extensionDist.js
  │   │   ├─ f2_main.js
  │   │   ├─ f3_workbench.js
  │   │   ├─ f4_extensionHost.js
  │   │   ├─ hashes.json
  │   │   └─ restore/
  │   │       ├─ r1.js (f1 原版)
  │   │       ├─ r2.js (f3 原版)
  │   │       ├─ r3.js (f4 原版)
  │   │       └─ hashes.json
  │   ├─ 1.7.12/
  │   │   ├─ f1_extensionDist.js
  │   │   ├─ f2_main.js
  │   │   ├─ f3_workbench.js
  │   │   ├─ f4_extensionHost.js
  │   │   ├─ hashes.json
  │   │   └─ restore/
  │   │       ├─ r1.js
  │   │       ├─ r2.js
  │   │       ├─ r3.js
  │   │       └─ hashes.json
  │   └─ ...
  └─ README.md (本文件)
```

## 📝 说明

### 文件来源
这些文件是从真实服务器下载的完整代码文件，用于本地服务器返回。

### 使用方式
1. 从 `获取的完整代码/` 目录复制文件到对应版本目录
2. 服务器根据客户端请求的 `version` 参数读取对应版本的文件
3. 返回给客户端用于替换 Cursor 的原始文件

### 添加新版本
1. 使用 `保存完整代码.js` 获取新版本的代码
2. 在 `versions/` 下创建新版本目录（如 `1.7.13/`）
3. 复制文件到新目录
4. 服务器自动支持新版本

## 🔧 自动化脚本

可以使用 `scripts/sync_code_files.js` 自动同步代码文件。

