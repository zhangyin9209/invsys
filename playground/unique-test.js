const Database = require('better-sqlite3');
const db = new Database(':memory:');

db.exec(`
  CREATE TABLE t_material (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT
  );
  CREATE TABLE t_stock (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    warehouse_id INTEGER,
    material_id  INTEGER,
    qty          REAL,
    UNIQUE (warehouse_id, material_id)
  );
`);

const insMat = db.prepare('INSERT INTO t_material (code, name) VALUES (?, ?)');
const insStock = db.prepare('INSERT INTO t_stock (warehouse_id, material_id, qty) VALUES (?, ?, ?)');

console.log('--- 单列 UNIQUE：物资编码不许重复 ---');
try {
  insMat.run('WZ001', '普通硅酸盐水泥');
  console.log('第 1 次插入 WZ001 水泥   → 成功');
} catch (e) {
  console.log('第 1 次插入失败:', e.message);
}
try {
  insMat.run('WZ001', '螺纹钢');
  console.log('第 2 次插入 WZ001 螺纹钢 → 成功（不该出现）');
} catch (e) {
  console.log('第 2 次插入 WZ001 螺纹钢 → 被数据库拦住');
  console.log('  错误码 :', e.code);
  console.log('  错误信息:', e.message);
}

console.log('');
console.log('--- 联合 UNIQUE：同一仓库 + 同一物资 只能有一行 ---');
const cases = [[1, 5, 10], [1, 5, 3], [2, 5, 7], [1, 8, 2]];
for (const [wh, mat, qty] of [...cases]) {
  try {
    insStock.run(wh, mat, qty);
    console.log(`仓库${wh} + 物资${mat} 数量${qty} → 成功`);
  } catch (e) {
    console.log(`仓库${wh} + 物资${mat} 数量${qty} → 被拦住（${e.code}）`);
  }
}
