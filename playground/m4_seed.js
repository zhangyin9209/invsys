// M4 造数据脚本：清空 M3 测试业务数据，生成一套"教科书级"成本测试数据
// 用法：node playground/m4_seed.js
// 安全：执行前自动备份 data.db
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const root = path.join(__dirname, '..');
const dbFile = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(root, 'data.db');

// ---------- 0. 备份 ----------
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const bak = path.join(root, `${path.basename(dbFile)}.bak-m4seed-${stamp}`);
fs.copyFileSync(dbFile, bak);
console.log('✅ 已备份数据库 →', path.basename(bak));

const db = new Database(dbFile);

// ---------- 1. 清空业务数据（保留组织/用户/物资/客商/仓库/合同主数据） ----------
db.transaction(() => {
    db.exec(`
        DELETE FROM t_stock_log;
        DELETE FROM t_output_detail;
        DELETE FROM t_output;
        DELETE FROM t_input_detail;
        DELETE FROM t_input;
        DELETE FROM t_stock;
        UPDATE t_buy_contract_detail SET received_num = 0;
        DELETE FROM sqlite_sequence
          WHERE name IN ('t_stock_log','t_output_detail','t_output','t_input_detail','t_input','t_stock');
    `);
})();
console.log('✅ 已清空 M3 测试业务数据（入库单/库存/流水）');

// ---------- 2. 造数据（一个事务，任何一步失败全回滚） ----------
const result = db.transaction(() => {
    // 2.1 合同头：审批通过 + 履约中 + 无浮动（方便算超收）
    const contractId = db.prepare(`
        INSERT INTO t_buy_contract
        (org_id, contract_no, contract_name, partner_id, float_rate, sign_date,
         status, contract_status, approval_status, remark, created_by)
        VALUES (1, 'HT-M4-0001', 'M4 成本测试合同', 1, 0, '2026-11-18',
                1, 1, 4, 'M4 教学用：同一物资三种价格', 'admin')`).run().lastInsertRowid;

    // 2.2 合同明细：A4 三种价（8/12/13 元）+ 中性笔一种价（1.5 元，留给负库存测试）
    const insDetail = db.prepare(`
        INSERT INTO t_buy_contract_detail
        (contract_id, material_id, num, received_num, price, amount, remark)
        VALUES (?,?,?,0,?,?,'')`);
    const d1 = insDetail.run(contractId, 1, 100, 800, 80000).lastInsertRowid;
    const d2 = insDetail.run(contractId, 1, 100, 1200, 120000).lastInsertRowid;
    const d3 = insDetail.run(contractId, 1, 100, 1300, 130000).lastInsertRowid;
    const d4 = insDetail.run(contractId, 2, 100, 150, 15000).lastInsertRowid;

    // 2.3 三张入库单（全部入总仓 1），三笔不同单价 → 造出除不尽的均价
    const insInput = db.prepare(`
        INSERT INTO t_input (bill_no, contract_id, org_id, arrival_time,
                             deliverer, receiver, remark, created_by)
        VALUES (?,?,1,?,?,?,'M4 期初数据','admin')`);
    const insInputDetail = db.prepare(`
        INSERT INTO t_input_detail (input_id, contract_detail_id, material_id,
                                    warehouse_id, num, price, amount, remark)
        VALUES (?,?,?,?,?,?,?,'')`);
    const addReceived = db.prepare(
        'UPDATE t_buy_contract_detail SET received_num = received_num + ? WHERE id = ?');
    const insLog = db.prepare(`
        INSERT INTO t_stock_log (warehouse_id, material_id, direction, qty, amount,
                                 biz_type, biz_id, biz_detail_id, biz_date, created_by)
        VALUES (?,?,1,?,?,'input',?,?,?,'admin')`);

    const batches = [
        { no: 'RK202611180001', detail: d1, num: 10, price: 800,  date: '2026-11-18' },
        { no: 'RK202611180002', detail: d2, num: 10, price: 1200, date: '2026-11-18' },
        { no: 'RK202611180003', detail: d3, num: 1,  price: 1300, date: '2026-11-18' },
    ];
    for (const b of batches) {
        const amount = Math.round(b.num * b.price);
        const hid = insInput.run(b.no, contractId, b.date + ' 09:00', '王送货', '周仓管').lastInsertRowid;
        const did = insInputDetail.run(hid, b.detail, 1, 1, b.num, b.price, amount).lastInsertRowid;
        addReceived.run(b.num, b.detail);
        insLog.run(1, 1, b.num, amount, hid, did, b.date);
    }

    // 2.4 库存余额 = 三笔入库汇总（21 件 / 21300 分）
    db.prepare('INSERT INTO t_stock (warehouse_id, material_id, qty, amount) VALUES (1,1,21,21300)').run();

    // 2.5 单号序列归位
    db.prepare("UPDATE t_seq SET cur_no = 3 WHERE biz_type = 'input'").run();
    db.prepare("UPDATE t_seq SET cur_no = 0 WHERE biz_type = 'output'").run();

    return { contractId, d1, d2, d3, d4 };
})();

// ---------- 3. 打印期初状态 + 预期推演 ----------
const stock = db.prepare("SELECT qty, amount FROM t_stock WHERE warehouse_id=1 AND material_id=1").get();
const fmt = n => (n / 100).toFixed(2);

console.log('\n=========== 期初状态 ===========');
console.log(`合同：HT-M4-0001（id=${result.contractId}）`);
console.log(`明细：d1=A4@${fmt(800)}元  d2=A4@${fmt(1200)}元  d3=A4@${fmt(1300)}元  d4=中性笔@${fmt(150)}元`);
console.log(`入库：3 张（RK202611180001/2/3）共 21 件，金额 ${fmt(stock.amount)} 元`);
console.log(`总仓 A4：qty=${stock.qty}  amount=${stock.amount}分  均价=${(stock.amount / stock.qty).toFixed(4)}分`);
console.log('中性笔：qty=0（故意没入库，用于负库存测试）');

// 与实现完全相同的公式，预先算出预期结果
function simulate(qty, amount, outNum) {
    const cost = (qty - outNum === 0) ? amount : Math.round(outNum * amount / qty);
    return { qty: qty - outNum, amount: amount - cost, cost };
}
const steps = [];
let cur = { qty: stock.qty, amount: stock.amount };
for (const n of [5, 15, 1]) {
    const r = simulate(cur.qty, cur.amount, n);
    steps.push({ 出库数量: n, 应记成本: r.cost, 出库后qty: r.qty, 出库后amount: r.amount });
    cur = { qty: r.qty, amount: r.amount };
}
console.log('\n=========== 预期推演（写出库接口时对照这张表） ===========');
console.table(steps);
console.log(`尾差演示：最后一次出库 1 件，成本记 ${steps[2].应记成本} 分（而非均价 ${(21300 / 21).toFixed(2)}），清仓后 amount 必须=0`);
console.log('负库存演示：出库中性笔 5 件 → is_abnormal=1，暂估单价取 t_material.cost_price=120分，成本应=600分');

db.close();
console.log('\n✅ 造数据完成。启动服务 → 登录 → 开始测出库接口。');
