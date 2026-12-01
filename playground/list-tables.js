/**
 * list-tables.js —— 小工具：列出 data.db 里所有的表
 *
 * 用法（在 invsys 目录下，新开一个终端）：
 *   node playground/list-tables.js
 *
 * 为什么要写成文件：命令行里直接 node -e "..." 在 PowerShell / cmd 里
 * 引号规则各不相同，很容易被转义搞崩；写成文件就一句命令，最稳。
 */
const path = require('path');
const Database = require('better-sqlite3');

const dbFile = path.join(__dirname, '..', 'data.db');
const db = new Database(dbFile, { readonly: true });

const rows = db.prepare(
  "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
).all();

const names = rows.map((r) => r.name);
console.log(`数据库：${dbFile}`);
console.log(`共 ${names.length} 张表：`);
names.forEach((n, i) => console.log(`  ${String(i + 1).padStart(2, ' ')}. ${n}`));

const m3Tables = ['t_buy_contract', 't_buy_contract_detail', 't_input', 't_input_detail', 't_stock', 't_files'];
const missing = m3Tables.filter((t) => !names.includes(t));
console.log('');
if (missing.length === 0) {
  console.log('M3 六张表：全部就位 ✓');
} else {
  console.log(`M3 缺少：${missing.join(', ')}`);
  console.log('→ 说明 initSchema() 里那三行还没生效，检查 db.js 是否保存、是否重启过服务');
}

db.close();
