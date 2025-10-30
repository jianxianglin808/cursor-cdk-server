// 对比 Railway 云端数据库和本地数据库
// 使用方法: node compare-databases.js

const mysql = require('mysql2/promise');

// Railway 云端数据库配置
const railwayConfig = {
  host: 'trolley.proxy.rlwy.net',
  user: 'root',
  password: 'KyTdopbyQBNDZkeyeiudAvsxpybXahdu',
  database: 'railway',
  port: 37996
};

// 本地数据库配置（从环境变量或默认值读取）
const localConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'cursor_user',
  password: process.env.DB_PASSWORD || 'cursor_pass',
  database: process.env.DB_NAME || 'cursor_infinity',
  port: parseInt(process.env.DB_PORT || '3306')
};

console.log('\n🔍 数据库对比工具\n');
console.log('='.repeat(80));

// 获取数据库信息
async function getDatabaseInfo(config, name) {
  let connection;
  try {
    console.log(`\n📡 连接到 ${name}...`);
    connection = await mysql.createConnection(config);
    console.log(`✅ ${name} 连接成功`);
    
    // 获取所有表
    const [tables] = await connection.execute('SHOW TABLES');
    const tableNames = tables.map(t => Object.values(t)[0]).sort();
    
    // 获取每个表的结构
    const tableStructures = {};
    const tableRowCounts = {};
    
    for (const tableName of tableNames) {
      // 获取表结构
      const [columns] = await connection.execute(`DESCRIBE ${tableName}`);
      tableStructures[tableName] = columns;
      
      // 获取行数
      const [countResult] = await connection.execute(`SELECT COUNT(*) as count FROM ${tableName}`);
      tableRowCounts[tableName] = countResult[0].count;
    }
    
    return {
      connected: true,
      version: await getVersion(connection),
      tables: tableNames,
      structures: tableStructures,
      rowCounts: tableRowCounts
    };
    
  } catch (error) {
    console.error(`❌ ${name} 连接失败:`, error.message);
    return {
      connected: false,
      error: error.message
    };
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

async function getVersion(connection) {
  const [rows] = await connection.execute('SELECT VERSION() as version');
  return rows[0].version;
}

async function compareDatabases() {
  console.log('\n📊 数据库配置:\n');
  
  console.log('☁️  Railway 云端数据库:');
  console.log(`   主机: ${railwayConfig.host}`);
  console.log(`   端口: ${railwayConfig.port}`);
  console.log(`   数据库: ${railwayConfig.database}`);
  console.log(`   用户: ${railwayConfig.user}`);
  
  console.log('\n💻 本地数据库:');
  console.log(`   主机: ${localConfig.host}`);
  console.log(`   端口: ${localConfig.port}`);
  console.log(`   数据库: ${localConfig.database}`);
  console.log(`   用户: ${localConfig.user}`);
  
  console.log('\n' + '='.repeat(80));
  
  // 获取两个数据库的信息
  const railway = await getDatabaseInfo(railwayConfig, '☁️  Railway 云端数据库');
  const local = await getDatabaseInfo(localConfig, '💻 本地数据库');
  
  console.log('\n' + '='.repeat(80));
  console.log('\n📋 对比结果:\n');
  
  // 检查连接状态
  console.log('🔌 连接状态:');
  console.log(`   Railway: ${railway.connected ? '✅ 已连接' : '❌ 连接失败'}`);
  console.log(`   本地:    ${local.connected ? '✅ 已连接' : '❌ 连接失败'}`);
  
  if (!railway.connected || !local.connected) {
    console.log('\n⚠️  无法完成对比，因为有数据库连接失败');
    if (!railway.connected) console.log(`   Railway 错误: ${railway.error}`);
    if (!local.connected) console.log(`   本地错误: ${local.error}`);
    return;
  }
  
  // MySQL 版本
  console.log('\n📦 MySQL 版本:');
  console.log(`   Railway: ${railway.version}`);
  console.log(`   本地:    ${local.version}`);
  
  // 表数量对比
  console.log('\n📊 表数量:');
  console.log(`   Railway: ${railway.tables.length} 个表`);
  console.log(`   本地:    ${local.tables.length} 个表`);
  
  // 表列表对比
  console.log('\n📑 表列表对比:\n');
  
  const allTables = new Set([...railway.tables, ...local.tables]);
  const differences = [];
  
  console.log('   ' + '表名'.padEnd(30) + ' Railway  本地    状态');
  console.log('   ' + '-'.repeat(70));
  
  for (const table of Array.from(allTables).sort()) {
    const inRailway = railway.tables.includes(table);
    const inLocal = local.tables.includes(table);
    
    let status = '';
    if (inRailway && inLocal) {
      status = '✅ 两端都有';
    } else if (inRailway && !inLocal) {
      status = '⚠️  仅云端有';
      differences.push(`表 ${table} 仅存在于 Railway`);
    } else if (!inRailway && inLocal) {
      status = '⚠️  仅本地有';
      differences.push(`表 ${table} 仅存在于本地`);
    }
    
    const railwayMark = inRailway ? '  ✓  ' : '  ✗  ';
    const localMark = inLocal ? '  ✓  ' : '  ✗  ';
    
    console.log('   ' + table.padEnd(30) + railwayMark + '   ' + localMark + '   ' + status);
  }
  
  // 数据行数对比（只对比两端都有的表）
  const commonTables = railway.tables.filter(t => local.tables.includes(t));
  
  if (commonTables.length > 0) {
    console.log('\n📊 数据行数对比（共同的表）:\n');
    console.log('   ' + '表名'.padEnd(30) + ' Railway行数  本地行数    差异');
    console.log('   ' + '-'.repeat(70));
    
    for (const table of commonTables) {
      const railwayCount = railway.rowCounts[table];
      const localCount = local.rowCounts[table];
      const diff = Math.abs(railwayCount - localCount);
      
      let status = '';
      if (railwayCount === localCount) {
        status = '✅ 相同';
      } else {
        status = `⚠️  差 ${diff} 行`;
        differences.push(`表 ${table} 行数不同: Railway(${railwayCount}) vs 本地(${localCount})`);
      }
      
      console.log('   ' + 
        table.padEnd(30) + 
        String(railwayCount).padStart(8) + '    ' + 
        String(localCount).padStart(8) + '    ' + 
        status
      );
    }
  }
  
  // 表结构对比（详细）
  console.log('\n🔍 表结构详细对比:\n');
  
  let structureDifferences = 0;
  
  for (const table of commonTables) {
    const railwayStruct = railway.structures[table];
    const localStruct = local.structures[table];
    
    const railwayFields = railwayStruct.map(f => f.Field);
    const localFields = localStruct.map(f => f.Field);
    
    // 检查字段差异
    const onlyInRailway = railwayFields.filter(f => !localFields.includes(f));
    const onlyInLocal = localFields.filter(f => !railwayFields.includes(f));
    
    if (onlyInRailway.length > 0 || onlyInLocal.length > 0) {
      console.log(`   ⚠️  表 ${table} 结构不同:`);
      structureDifferences++;
      
      if (onlyInRailway.length > 0) {
        console.log(`      仅 Railway 有的字段: ${onlyInRailway.join(', ')}`);
        differences.push(`表 ${table}: Railway 多了字段 ${onlyInRailway.join(', ')}`);
      }
      
      if (onlyInLocal.length > 0) {
        console.log(`      仅本地有的字段: ${onlyInLocal.join(', ')}`);
        differences.push(`表 ${table}: 本地多了字段 ${onlyInLocal.join(', ')}`);
      }
      
      console.log();
    }
  }
  
  if (structureDifferences === 0 && commonTables.length > 0) {
    console.log('   ✅ 所有共同表的结构完全一致\n');
  }
  
  // 总结
  console.log('='.repeat(80));
  console.log('\n📋 对比总结:\n');
  
  if (differences.length === 0) {
    console.log('   ✅ 两个数据库完全一致！');
    console.log('   - 表数量相同');
    console.log('   - 表结构相同');
    console.log('   - 数据行数相同');
  } else {
    console.log(`   ⚠️  发现 ${differences.length} 个差异:\n`);
    differences.forEach((diff, index) => {
      console.log(`   ${index + 1}. ${diff}`);
    });
    
    console.log('\n💡 建议:');
    
    if (railway.tables.length === 0) {
      console.log('   - Railway 数据库是空的，运行: node init-railway-db.js');
    } else if (local.tables.length === 0) {
      console.log('   - 本地数据库是空的，运行本地初始化脚本');
    } else {
      console.log('   - 如果需要同步，请根据差异手动调整');
      console.log('   - 可以导出本地数据库并导入到 Railway');
      console.log('   - 或者重新初始化 Railway 数据库');
    }
  }
  
  console.log('\n' + '='.repeat(80) + '\n');
}

// 执行对比
compareDatabases().catch(console.error);

