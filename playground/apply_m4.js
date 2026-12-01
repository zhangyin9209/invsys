// M4 建表脚本：执行 sql/schema_m4.sql + 幂等补两个字段
// 用法：node playground/apply_m4.js
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const root = path.join(__dirname, '..');
const dbFile = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(root, 'data.db');
const db = new Database(dbFile);

const sqlFile = path.join(root, 'sql', 'schema_m4.sql');
const sql = fs.readFileSync(sqlFile, 'utf8');

try {
    db.exec(sql);
    console.log('✅ 新表已创建：t_output / t_output_detail / t_stock_log（含索引）');
} catch (e) {
    console.error('❌ 执行 schema_m4.sql 失败：', e.message);
    process.exit(1);
}

// t_buy_contract 补两个字段（ALTER 只能加列，不能带 IF NOT EXISTS，所以先查再改）
const cols = db.prepare("SELECT name FROM pragma_table_info('t_buy_contract')").all().map(c => c.name);
const addCol = (name, type) => {
    if (cols.includes(name)) {
        console.log(`↩️  t_buy_contract.${name} 已存在，跳过`);
    } else {
        db.exec(`ALTER TABLE t_buy_contract ADD COLUMN ${name} ${type}`);
        console.log(`✅ 已加字段 t_buy_contract.${name} ${type}`);
    }
};
addCol('finished_at', 'TEXT');
addCol('finished_by', 'TEXT');

// 自检：打印结果
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(t => t.name);
console.log('\n当前表清单（' + tables.length + ' 张）：');
console.log('  ' + tables.join(', '));

const seq = db.prepare('SELECT * FROM t_seq ORDER BY biz_type').all();
console.log('\n单号序列：' + seq.map(s => `${s.biz_type}=${s.cur_no}`).join(', '));

const contractCols = db.prepare("SELECT name FROM pragma_table_info('t_buy_contract')").all().map(c => c.name);
console.log('合同表完结字段：' + ['finished_at', 'finished_by'].map(c => contractCols.includes(c) ? c + '✓' : c + '✗').join(' '));

db.close();
