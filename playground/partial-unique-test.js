const Database = require('better-sqlite3');

function line(s) { console.log(s); }

/* ============ 方案 A：错写法 UNIQUE(contract_no, status) ============ */
line('===== 方案 A：表级 UNIQUE(contract_no, status) —— 看似能用，实则埋雷 =====');
{
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE t_a (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_no TEXT NOT NULL,
      status      INTEGER NOT NULL DEFAULT 1,
      UNIQUE (contract_no, status)
    );
  `);
  const ins = db.prepare('INSERT INTO t_a (contract_no, status) VALUES (?, ?)');
  const tryRun = (no, st, note) => {
    try { ins.run(no, st); line(`  插入 ${no} status=${st}（${note}）→ 成功`); }
    catch (e) { line(`  插入 ${no} status=${st}（${note}）→ 被拦：${e.code}`); }
  };
  tryRun('CG001', 1, '第一张有效');
  tryRun('CG001', 1, '第二张有效，应被拦');
  tryRun('CG001', 0, '第一张作废件');
  tryRun('CG001', 0, '第二张作废件，应允许但被拦');
  line('  ↑ 结论：同一个编号只能作废一次，第二次作废就冲突了。');
}

/* ============ 方案 B：正解 部分唯一索引 WHERE status = 1 ============ */
line('');
line('===== 方案 B：CREATE UNIQUE INDEX ... WHERE status = 1（部分唯一索引）=====');
{
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE t_buy_contract (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_no TEXT    NOT NULL,
      title       TEXT,
      status      INTEGER NOT NULL DEFAULT 1
    );
    CREATE UNIQUE INDEX ux_contract_no_active
      ON t_buy_contract (contract_no)
      WHERE status = 1;
  `);
  const ins = db.prepare('INSERT INTO t_buy_contract (contract_no, title) VALUES (?, ?)');
  const voidIt = db.prepare('UPDATE t_buy_contract SET status = 0 WHERE id = ?');
  const show = () => db.prepare('SELECT id, contract_no, title, status FROM t_buy_contract ORDER BY id').all();

  const step = (label, fn) => {
    try { fn(); line(`  ${label} → 成功`); }
    catch (e) { line(`  ${label} → 被拦：${e.code}  ${e.message}`); }
  };

  step('插入 CG001《水泥采购合同》', () => ins.run('CG001', '水泥采购合同'));
  step('再插 CG001《螺纹钢合同》  ', () => ins.run('CG001', '螺纹钢合同'));
  line('  --- 把第一张作废（status 1 → 0），注意数据行还在 ---');
  voidIt.run(1);
  step('作废后重新录入 CG001      ', () => ins.run('CG001', '水泥采购合同（重录）'));
  step('再插一张有效 CG001        ', () => ins.run('CG001', '第三张'));
  line('  --- 全部数据（作废的不删，永远留着）---');
  for (const r of show()) {
    line(`  id=${r.id}  ${r.contract_no}  ${r.title}  status=${r.status}${r.status === 0 ? '（作废）' : ''}`);
  }
}

/* ============ 额外验证：部分索引是否真的只索引有效行 ============ */
line('');
line('===== 验证：索引里只有有效行 =====');
{
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT, no TEXT, status INTEGER DEFAULT 1);
    CREATE UNIQUE INDEX ux_no_active ON t (no) WHERE status = 1;
    INSERT INTO t (no, status) VALUES ('A', 0), ('A', 0), ('A', 0), ('A', 1);
  `);
  line(`  3 条作废 + 1 条有效，共存 → 成功，共 ${db.prepare('SELECT COUNT(*) n FROM t').get().n} 行`);
  line('  执行计划（看查询是否用上了这个索引）：');
  const plan = db.prepare("EXPLAIN QUERY PLAN SELECT * FROM t WHERE no = 'A' AND status = 1").all();
  for (const p of plan) line('    ' + p.detail);
}
