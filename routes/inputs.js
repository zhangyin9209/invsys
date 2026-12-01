// routes/inputs.js —— 入库单
const express = require('express');
const router = express.Router();
const { db } = require('../db');
const { auth } = require('../middleware/auth');
const { nextBillNo } = require('../utils/seq');

//入库单列表
router.get('/', auth, (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.page_size) || 20));
    //定义2个变量，wheres用来存sql数组；params用来存值；
    const wheres = [];
    const params = [];
    //定义状态常量，当状态传值为0时，status设置为0'停用/作废'；否则status默认为1'正常'；
    const status = Number(req.query.status);
    if (status ===0){
        wheres.push('ipt.status = 0');
    }else {
        wheres.push('ipt.status = 1');
    }

    if (req.query.bill_no){
        wheres.push('ipt.bill_no LIKE ?');
        params.push(`%${String(req.query.bill_no).trim()}%`);
    }

    if (req.query.contract_no){
        wheres.push('co.contract_no LIKE ?');
        params.push(`%${String(req.query.contract_no).trim()}%`);
    }

    if (req.query.contract_name){
        wheres.push('co.contract_name LIKE ?');
        params.push(`%${String(req.query.contract_name).trim()}%`);
    }

    if (req.query.partner_name){
        wheres.push('p.name LIKE ?');
        params.push(`%${String(req.query.partner_name).trim()}%`);
    }

    if (Number(req.query.org_id)){
        wheres.push('ipt.org_id = ?');
        params.push(Number(req.query.org_id));
    }else {
        wheres.push('ipt.org_id = ?');
        params.push(req.user.org_id);
    }
    //wheres不为空时，组装出sql的查询条件语句，为空则查询条件直接为空，不加where

    const whereSql = wheres.length ? 'WHERE ' + wheres.join(' AND ') : '';

    const total =db.prepare(`
        SELECT COUNT(*) AS c 
        FROM t_input ipt 
        LEFT JOIN t_buy_contract co ON co.id = ipt.contract_id
        LEFT JOIN t_partner p ON p.id = co.partner_id
        ${whereSql}
    `).get(...params).c;

    const rows = db.prepare(`
        SELECT ipt.id,ipt.bill_no,ipt.arrival_time,ipt.deliverer,ipt.receiver,ipt.remark,ipt.status,ipt.created_at,ipt.created_by,
               o.name AS org_name,co.contract_no,co.contract_name,p.name AS partner_name,
            (SELECT COALESCE(SUM(d.num),0) FROM t_input_detail d WHERE d.input_id =ipt.id) AS sum_num
        FROM t_input ipt 
        LEFT JOIN t_buy_contract co ON co.id = ipt.contract_id
        LEFT JOIN t_partner  p ON p.id = co.partner_id
        LEFT JOIN t_org o ON o.id = ipt.org_id
        ${whereSql}
        ORDER BY ipt.created_at DESC,ipt.id DESC
        LIMIT ? OFFSET ?`
    ).all(...params,pageSize,(page-1)*pageSize);
    res.json({list: rows,page,page_size:pageSize,total});
});

//入库单详情
router.get('/:id', auth, (req, res) => {
    const id = req.params.id;
    //第一把SQL;查头，只要一行，用.get()
    const head = db.prepare(`
    SELECT ipt.*, co.contract_no AS contract_no,p.name AS partner_name
    FROM t_input ipt
    LEFT JOIN t_buy_contract co ON co.id = ipt.contract_id
    LEFT JOIN t_partner p ON p.id = co.partner_id
    WHERE ipt.id = ?
    `).get(id);
    if(!head) return res.status(404).json({error:'入库单不存在'});

    /*第二把SQL：查明细，多行，用all（）*/
    const details = db.prepare(`
    SELECT iptd.*, m.code AS material_code,
        m.name AS material_name,
        m.spec AS material_spec,
        m.unit AS material_unit,
        c.name AS category_name,
        w.name AS warehouse_name
    FROM t_input_detail iptd
    LEFT JOIN  t_warehouse w ON w.id = iptd.warehouse_id
    LEFT JOIN  t_material m ON m.id = iptd.material_id
    LEFT JOIN t_category c ON c.id = m.category_id
    WHERE iptd.input_id = ?
    ORDER BY iptd.id
  `).all(id);
    /*拼装：头铺开+明细挂在list字段下，正好是接口出参结构*/
    res.json({...head,list:details});
});

/** 合同存在且 status = 1（审批状态按你契约的定稿拦）
 list 是非空数组
 每行的 contract_detail_id 必须属于这个合同——查库验证，别信前端
 num > 0
 amount = Math.round(num × 合同明细的 price)——单价从合同明细抄，前端传来的价格一律无视（快照思想）
 超收拦截：该合同行的已收合计（t_input_detail JOIN t_input 滤 status = 1）+ 本次 num > 合同明细数量 → 409 拒收 要算得对*/
//新增
// 校验入库单函数：入库单必传内容 —— 合同id、送货时间、入库单明细表
function validateInput(body) {
    const out = { error: null, head: null, rows: [] };
    if (!Number(body.contract_id)) return { error: '缺少合同id' };
    if (!body.arrival_time) return { error: '缺少送货时间' };
    if (!Array.isArray(body.details) || body.details.length === 0) return { error: '明细不能为空' };
    // 核实合同头：id、status、approval_status 状态
    const head = db.prepare(`SELECT * FROM t_buy_contract WHERE id = ?`).get(Number(body.contract_id));
    if (!head) return { error: '合同不存在' };
    if (head.status !== 1) return { error: '合同已作废，不允许入库' };
    if (head.approval_status !== 4) return { error: '合同未完成审批，不允许入库' };
    // 查询实际已收数量的 SQL 提前 prepare 好，循环里只 get
    const getReceived = db.prepare(`
        SELECT COALESCE(SUM(ipd.num), 0) AS n
        FROM t_input_detail ipd
        JOIN t_input ip ON ip.id = ipd.input_id
        WHERE ip.status = 1 AND ipd.contract_detail_id = ?`);

    for (const d of body.details) {
        const num = Number(d.num);
        if (!(num > 0)) return { error: '明细行数量必须大于0' };
        // 校验入库明细行合同明细ID与头表合同ID是否同属一个合同
        const cid = db.prepare(`
            SELECT * FROM t_buy_contract_detail WHERE id = ? AND contract_id = ?`).get(d.contract_detail_id, head.id);
        if (!cid) return { error: `明细行${d.contract_detail_id}不属于合同${head.id}` };
        // 校验入库明细行仓库是否存在
        const wh = db.prepare(`SELECT * FROM t_warehouse WHERE id = ?`).get(d.warehouse_id);
        if (!wh) return { error: `仓库${d.warehouse_id}不存在` };
        // 浮动比例百分点，+1e-9 浮点容差
        const already = getReceived.get(cid.id).n;
        const limit = cid.num * (1 + head.float_rate / 100);
        if (already + num > limit + 1e-9) {
            return { error: `超收：合同量 ${cid.num}，已收 ${already}，本次 ${num}，上限 ${limit}` };
        }
        out.rows.push({ d, cid, num });
    }
    out.head = head;
    return out;
}

// 五步一个事务，任何一步 throw 全部回滚 —— 挂在中间不会留半张单
// db.transaction(函数) 返回一个“包了事务的新函数”，调用它才真正开事务
const insLog = db.prepare(`INSERT INTO t_stock_log
  (warehouse_id,material_id,direction,qty,amount,biz_type,biz_id,biz_detail_id,biz_date,created_by)
  VALUES (?,?,?,?,?,?,?,?,?,?)`);

const createInputTx = db.transaction((body, head, rows, username) => {
    // 第一步：取号
    const billNo = nextBillNo();
    // 第二步：写头（org_id 从合同快照抄，合同日后换部门旧单不改）
    const r = db.prepare(`
        INSERT INTO t_input (bill_no, contract_id, org_id, arrival_time, deliverer, receiver, remark, created_by)
        VALUES (?,?,?,?,?,?,?,?)`).run(
        billNo, head.id, head.org_id, String(body.arrival_time),
        body.deliverer || '', body.receiver || '', body.remark || '', username);
    const inputId = r.lastInsertRowid;
    // 三条 SQL 提前 prepare 好，循环里只 run —— 别把 prepare 放循环里
    const insDetail = db.prepare(`
        INSERT INTO t_input_detail
        (input_id, contract_detail_id, material_id, warehouse_id, num, price, amount, remark)
        VALUES (?,?,?,?,?,?,?,?)`);
    // 落库存有则加无则建（upsert）
    const upsertStock = db.prepare(`
        INSERT INTO t_stock (warehouse_id, material_id, qty, amount)
        VALUES (?,?,?,?)
        ON CONFLICT (warehouse_id, material_id)
        DO UPDATE SET qty = qty + excluded.qty, amount = amount + excluded.amount,
            updated_at = datetime('now','localtime')`);
    // 回写合同明细的已收数量
    const addReceived = db.prepare(`
        UPDATE t_buy_contract_detail SET received_num = received_num + ? WHERE id = ?`);
    for (const { d, cid, num } of rows) {
        // 单价从合同明细抄，amount 服务端算
        const price = cid.price;
        const amount = Math.round(num * price);
        const r = insDetail.run(inputId, cid.id, cid.material_id, d.warehouse_id, num, price, amount, d.remark || '');
        insLog.run(d.warehouse_id, cid.material_id, +1, num, amount, 'input', inputId, r.lastInsertRowid, body.arrival_time, username);
        upsertStock.run(d.warehouse_id, cid.material_id, num, amount);
        addReceived.run(num, cid.id);
    }
    return { id: inputId, billNo };
});

router.post('/', auth, (req, res) => {
    const b = req.body || {};
    const v = validateInput(b);
    if (v.error) return res.status(400).json({ error: v.error });
    try {
        const r = createInputTx(b, v.head, v.rows, req.user.username);
        res.json({ id: r.id, bill_no: r.billNo });
    } catch (e) {
        console.error('[新增入库失败]', e.message);
        res.status(500).json({ error: '服务器内部错误' });
    }
});

const voidInputTx = db.transaction((inputId,head,rows)=>{
    db.prepare(`UPDATE t_input SET status = 0 WHERE id = ?`).run(inputId);
    const backReceived = db.prepare(`UPDATE t_buy_contract_detail SET received_num = received_num - ? WHERE id = ?`);
    const backInputStock = db.prepare(`UPDATE t_stock SET qty = qty - ? , amount = amount - ? WHERE warehouse_id = ? AND material_id = ?`);
    for (const r of rows){
        backReceived.run(r.num,r.contract_detail_id);
        backInputStock.run(r.num,r.num*r.price,r.warehouse_id,r.material_id);
        insLog.run(r.warehouse_id, r.material_id, -1, r.num, r.amount, 'input', inputId, r.id, head.arrival_time, head.created_by);
    }
});

router.put('/:id', auth,(req,res)=>{
    const id = Number(req.params.id);
    const head = db.prepare(`SELECT * FROM t_input WHERE id = ?`).get(id);
    if (!head) return res.status(404).json({error:'入库单不存在'});
    if (head.status === 0) return res.status(400).json({error : '入库单已作废，请勿重复操作'});
    // TODO（M4） ：已出库的判断

    const rows = db.prepare(`SELECT * FROM t_input_detail WHERE input_id = ? `).all(id);
    try{
        voidInputTx(id,head,rows);
        res.json({ok:true});
    }catch (e){
        console.error('[入库单作废失败]', e.message);
        res.status(500).json({ error: '服务器内部错误' });
    }
});

module.exports = router;