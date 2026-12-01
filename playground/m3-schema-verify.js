/* M3 表结构脚本的自检：在临时库里跑一遍，验证约束真的生效 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const Database = require('better-sqlite3');

const SQL = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema_m3.sql'), 'utf8');
const TMP = path.join(os.tmpdir(), 'm3-schema-verify.db');
for (const f of [TMP, TMP + '-wal', TMP + '-shm']) if (fs.existsSync(f)) fs.unlinkSync(f);

const db = new Database(TMP);
const log = (s) => console.log(s);
const step = (label, fn) => {
  try { fn(); log(`  ${label} → 成功`); }
  catch (e) { log(`  ${label} → 被拦：${e.code}`); }
};

log('===== 1. 执行建表脚本 =====');
db.exec(SQL);
log('  第一次执行：成功');
db.exec(SQL);
log('  第二次执行：成功（幂等，重复跑不报错）');

const tables = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 't_%' ORDER BY name"
).all().map(r => r.name);
log('  库中的表：' + tables.join(', '));

log('');
log('===== 2. 合同编号：作废后可重用（B 方案）=====');
const insC = db.prepare(`INSERT INTO t_buy_contract (contract_no, contract_name, partner_id, party_a)
                         VALUES (?, ?, ?, ?)`);
step('新建 CG20261102-001《水泥采购合同》', () => insC.run('CG20261102-001', '水泥采购合同', 1, '某某建设有限公司'));
step('再建一个同号合同（应被拦）      ', () => insC.run('CG20261102-001', '螺纹钢采购合同', 1, '某某建设有限公司'));
db.prepare('UPDATE t_buy_contract SET status = 0 WHERE id = 1').run();
log('  第 1 号合同作废（status 1 → 0，数据行保留）');
step('作废后重新录入同号合同          ', () => insC.run('CG20261102-001', '水泥采购合同（重录）', 1, '某某建设有限公司'));
step('再建第三个有效同号（应被拦）    ', () => insC.run('CG20261102-001', '第三个', 1, '某某建设有限公司'));

log('');
log('===== 3. 审批状态与合同状态：CHECK 约束 =====');
const insApproving = db.prepare(`INSERT INTO t_buy_contract
  (contract_no, contract_name, partner_id, approval_status, contract_status) VALUES (?,?,?,?,?)`);
step('新建一张「审批中 + 未生效」的合同 ', () => insApproving.run('CG-DRAFT-001', '草稿合同', 1, 2, 0));
step('把它直接改成「履约中」（应被拦）  ', () =>
  db.prepare("UPDATE t_buy_contract SET contract_status = 1 WHERE contract_no = 'CG-DRAFT-001'").run());

log('');
log('===== 4. 入库单号唯一 =====');
const insI = db.prepare(`INSERT INTO t_input (bill_no, contract_id, arrival_time, receiver)
                         VALUES (?, ?, ?, ?)`);
const contractId = db.prepare("SELECT id FROM t_buy_contract WHERE status = 1 LIMIT 1").get().id;
step('新建入库单 RK20261102-0001        ', () => insI.run('RK20261102-0001', contractId, '2026-11-02 10:00', '张仓管'));
step('再建一个同号入库单（应被拦）      ', () => insI.run('RK20261102-0001', contractId, '2026-11-02 15:00', '李仓管'));

log('');
log('===== 5. 库存：同仓库 + 同物资 只能一行 =====');
const insS = db.prepare('INSERT INTO t_stock (warehouse_id, material_id, qty) VALUES (?,?,?)');
step('仓库1 + 物资5 首次入库            ', () => insS.run(1, 5, 100));
step('仓库1 + 物资5 再插一行（应被拦）  ', () => insS.run(1, 5, 50));
step('仓库2 + 物资5（不同仓库，应成功） ', () => insS.run(2, 5, 80));

log('');
log('===== 6. 金额字段非法值 =====');
step('合同明细插入负数金额（应被拦）    ', () =>
  db.prepare('INSERT INTO t_buy_contract_detail (contract_id, material_id, num, price, amount) VALUES (?,?,?,?,?)')
    .run(contractId, 5, 10, 1250.5, -1));

log('');
log('===== 7. 最终数据 =====');
for (const r of db.prepare('SELECT id, contract_no, contract_status, approval_status, status FROM t_buy_contract ORDER BY id').all()) {
  log(`  合同 id=${r.id} ${r.contract_no}  status=${r.status} 业务状态=${r.contract_status} 审批=${r.approval_status}`);
}

db.close();
for (const f of [TMP, TMP + '-wal', TMP + '-shm']) if (fs.existsSync(f)) fs.unlinkSync(f);
log('');
log('临时库已清理，你的 data.db 未被改动。');
