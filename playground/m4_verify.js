// M4 造数据校验脚本：余额表 vs 流水汇总 对账
// 用法：node playground/m4_verify.js（cmd / Git Bash / PowerShell 通用）
const path = require('path');
const Database = require('better-sqlite3');

const root = path.join(__dirname, '..');
const dbFile = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(root, 'data.db');
const db = new Database(dbFile, { readonly: true });

const stock = db.prepare('SELECT warehouse_id, material_id, qty, amount FROM t_stock').all();
const logSum = db.prepare(`
    SELECT warehouse_id, material_id,
           SUM(direction * qty)    AS qty,
           SUM(direction * amount) AS amount
    FROM t_stock_log GROUP BY warehouse_id, material_id`).all();

const inputs = db.prepare('SELECT COUNT(*) AS c FROM t_input WHERE status = 1').get().c;
const outputs = db.prepare('SELECT COUNT(*) AS c FROM t_output').get().c;

console.log('库存余额表：');
for (const r of stock) {
    console.log(`  仓${r.warehouse_id} 物资${r.material_id}  qty=${r.qty}  amount=${r.amount}分`);
}
console.log('流水汇总：');
for (const r of logSum) {
    console.log(`  仓${r.warehouse_id} 物资${r.material_id}  qty=${r.qty}  amount=${r.amount}分`);
}
console.log(`有效入库单：${inputs} 张；出库单：${outputs} 张`);

// 逐行对账
let ok = true;
const logMap = new Map(logSum.map(r => [`${r.warehouse_id}-${r.material_id}`, r]));
for (const r of stock) {
    const l = logMap.get(`${r.warehouse_id}-${r.material_id}`);
    const same = l && Number(l.qty) === Number(r.qty) && l.amount === r.amount;
    console.log(`  仓${r.warehouse_id}/物资${r.material_id}：${same ? '✅ 一致' : '❌ 不一致！'}`);
    if (!same) ok = false;
}
if (stock.length !== logSum.length) {
    console.log('❌ 有些库存行没有对应流水（或反过来）');
    ok = false;
}

console.log(ok
    ? '\n✅ 对账通过：余额表与流水完全一致'
    : '\n❌ 对账失败：找出差异行，检查是否有单据没写流水');
db.close();
