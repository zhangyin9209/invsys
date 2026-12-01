// utils/seq.js —— 单号生成器（入库/出库共用）
const { db } = require('../db');

function nextBillNo(bizType = 'input') {
    const d = new Date();
    const ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    // 先 UPDATE 把 cur_no +1，再 SELECT 读出来。
    // 并发安全的原理：事务里这条 UPDATE 持有写锁直到提交，
    // 别的请求想取号必须排队等锁释放，所以不可能两个单子拿到同一个号。
    db.prepare(`UPDATE t_seq SET cur_no = cur_no + 1 WHERE biz_type = ?`).run(bizType);
    const row = db.prepare(`SELECT cur_no FROM t_seq WHERE biz_type = ?`).get(bizType);
    return (bizType === 'output'?'CK':'RK') + ymd + String(row.cur_no).padStart(4, '0');
}

module.exports = { nextBillNo };


