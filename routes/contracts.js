// routes/contracts.js —— 采购合同
const express = require('express');
const router = express.Router();
const { db } = require('../db');
const { auth } = require('../middleware/auth');

/* ---------------- 合同管理 ---------------- */
//合同列表
router.get('/', auth, (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.page_size) || 20));
    const total = db.prepare('select count(*) AS c FROM t_buy_contract').get().c;
    const rows = db.prepare(`
        SELECT co.*, o.name AS org_name,p.name AS partner_name
        FROM t_buy_contract co
        LEFT JOIN t_org o ON o.id = co.org_id
        LEFT JOIN t_partner p ON p.id = co.partner_id
        ORDER BY co.created_at DESC 
        LIMIT ? OFFSET ?
    `).all(pageSize, (page - 1) * pageSize);

    res.json({ list:rows,page,page_size:pageSize,total });
});

//合同详情
router.get('/:id', auth, (req, res) => {
    const id = req.params.id;
    //第一把SQL;查头，只要一行，用.get()
    const head = db.prepare(`
    SELECT co.*, o.name AS org_name,p.name AS partner_name,(SELECT IFNULL(SUM(d.num),0) FROM t_input_detail d
    JOIN t_input i ON i.id = d.input_id
    WHERE i.contract_id = co.id AND i.status = 1) AS input_num
    FROM t_buy_contract co
    LEFT JOIN t_org o ON o.id = co.org_id
    LEFT JOIN t_partner p ON p.id = co.partner_id
    WHERE co.id = ?
    `).get(id);
    if(!head) return res.status(404).json({error:'合同不存在'});

    /*第二把SQL：查明细，多行，用all（）*/
    const details = db.prepare(`
    SELECT cod.*, m.code AS material_code,
        m.name AS material_name,
        m.spec AS material_spec,
        m.unit AS material_unit,
        c.name AS category_name
    FROM t_buy_contract_detail cod
    LEFT JOIN  t_material m ON m.id = cod.material_id
    LEFT JOIN t_category c ON c.id = m.category_id
    WHERE cod.contract_id = ?
    ORDER BY cod.id
  `).all(id);
    /*拼装：头铺开+明细挂在list字段下，正好是接口出参结构*/
    res.json({...head,list:details});
});

/** 明细不能为空数组，每行 amount = num × price 要算得对*/
//新增
function validateContract(body) {
    if (!Array.isArray (body.details)||body.details.length===0) return '明细不能为空数组';//数组长度≠0
    if (!body.contract_no.trim() || !String(body.contract_no)) return '合同号不能为空';
    if (!body.contract_name.trim() || !String(body.contract_name)) return '合同名称不能为空';
    if (!body.partner_id) return '供应商不能为空';
    for (const d of body.details){
        if(!d.material_id) return '明细行缺少物资';
        if(!(Number(d.num)>0)) return '明细行数量必须大于0';
        if(d.amount !== Math.round(d.num *d.price)) return '金额≠数量*单价'
    }
    return null;
}

router.post('/', auth, (req, res) => {
    const b = req.body || {};
    const err = validateContract(b);
    if (err) return res.status(400).json({ error: err });
    try {
        //第一笔 ：头
        const r = db.prepare(`INSERT INTO t_buy_contract
            (org_id,partner_id,contract_no,contract_name,tax_rate,float_rate,sign_date,a_handler,a_tel,b_handler,b_tel,remark,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
            b.org_id || null, b.partner_id, String(b.contract_no).trim(),String(b.contract_name).trim(),
            Number(b.tax_rate) || 0,Number(b.float_rate) || 0,b.sign_date || '',b.a_handler || '',b.a_tel || '',
            b.b_handler || '',b.b_tel || '',b.remark || '',req.user.username
        );
        const contractID = r.lastInsertRowid;
        const insdetail = db.prepare(`INSERT INTO t_buy_contract_detail(contract_id,material_id,num,price,amount,remark) VALUES (?,?,?,?,?,?) `);
        for(const d of b.details){
            insdetail.run(contractID,d.material_id,Number(d.num) || 0,Number(d.price) || 0, Math.round(d.num*d.price),d.remark || '');
        }
        res.json({id : contractID});
    } catch (e) {
        if (String(e.message).includes('UNIQUE')){
            return res.status(400).json({error:'合同编号已存在'});
        }
        res.status(500).json({ error: '服务器内部错误' });
    }
});


//编辑
router.put('/:id', auth, (req, res) => {
    const b = req.body || {};
    const err = validateContract(b);
    if (err) return res.status(400).json({ error: err });
    try {
        const doUpdate = db.transaction((id,b) =>{
            db.prepare(`UPDATE t_buy_contract SET
        org_id = ?,partner_id = ?,contract_no = ?,contract_name = ?,tax_rate = ?,float_rate = ?,sign_date = ?,a_handler = ?,a_tel = ?,
        b_handler = ?,b_tel = ?,remark = ? WHERE id = ?
        `).run(b.org_id || null, b.partner_id, String(b.contract_no).trim(),String(b.contract_name).trim(),
                Number(b.tax_rate) || 0,Number(b.float_rate) || 0,b.sign_date || '',b.a_handler || '',b.a_tel || '',
                b.b_handler || '',b.b_tel || '',b.remark || '',id);
            db.prepare(`DELETE FROM t_buy_contract_detail WHERE contract_id = ? `).run(req.params.id);
            const insdetail = db.prepare(`INSERT INTO t_buy_contract_detail(contract_id,material_id,num,price,amount,remark) VALUES (?,?,?,?,?,?) `);
            for(const d of b.details){
                insdetail.run(id,d.material_id,Number(d.num) || 0,Number(d.price) || 0, Math.round(d.num*d.price),d.remark || '');
            }
        });
        doUpdate(Number(req.params.id),b);
        res.json({ ok: true });
    } catch (e) {
        console.error('[编辑合同失败]', e.message);   // 开发期把真凶打到控制台
        res.status(500).json({ error: '服务器内部错误' });
    }
});
//标记删除
router.delete('/:id', auth, (req, res) => {
    const id = Number(req.params.id);
    const head = db.prepare(`
SELECT * FROM t_buy_contract WHERE id = ?`).get(id);
    if (!head) return res.status(404).json({error:'合同不存在'});
    if (head.routerroval_status === 2 || head.routerroval_status === 4)
        return res.status(400).json({error:'审批中或已通过，不允许删除'});
    const received = db.prepare(`SELECT COUNT(*) n FROM t_buy_contract_detail WHERE contract_id = ? AND received_num > 0`).get(id).n
    if (received > 0) return res.status(400).json({error:'已收货，不允许删除'});
    db.prepare(`UPDATE t_buy_contract SET status = 0 WHERE id = ?`).run(id);
    res.json({ok:true});
});
/* ---------------- 合同完结与恢复 ---------------- */
//合同状态完结
router.put('/:id/finish',auth,(req,res)=>{
    //按合同执行数量汇总
    const contractId = Number(req.params.id);
    try{
        const co = db.prepare(`SELECT * FROM t_buy_contract WHERE id = ?`).get(contractId);
        if (!co) return res.status(404).json({error:'合同不存在'});
        if(co.contract_status !== 1) return res.status(400).json({error:'合同不在履行中，请勿操作完结'});
        const sumInput = db.prepare(`SELECT IFNULL(SUM(iptd.num),0) AS n FROM t_input ipt
                            LEFT JOIN t_input_detail iptd ON  iptd.input_id = ipt.id
                            WHERE ipt.contract_id = ? AND ipt.status = 1`).get(contractId).n;
        const sumContract = db.prepare(`SELECT IFNULL(SUM(cod.num),0) AS n FROM t_buy_contract co  
                            LEFT JOIN t_buy_contract_detail cod ON cod.contract_id = co.id
                            WHERE co.id = ?`).get(contractId).n;
        if (sumContract === 0) return res.status(400).json({error:'合同明细数量为0'});
        const ratio = Number((sumInput/sumContract*100).toFixed(2));
        db.prepare(`UPDATE t_buy_contract SET contract_status = 2, finished_at = datetime('now','localtime'),finished_by = ? WHERE id = ?`).run(req.user.name,contractId);
        res.json({ok:true,contract_status:2,finish_ratio:ratio});
    }catch (e){
        console.error('[完结失败]',e.message);
        res.status(500).json({error:'服务器内部错误'});
    }
});
//合同状态恢复
router.put('/:id/resume',auth,(req,res)=>{

    const contractId = Number(req.params.id);
    try{
        const co = db.prepare(`SELECT * FROM t_buy_contract WHERE id = ?`).get(contractId);
        if (!co) return res.status(404).json({error:'合同不存在'});
        if(co.contract_status !== 2) return res.status(400).json({error:'合同未完结，请勿执行恢复操作'});
        db.prepare(`UPDATE t_buy_contract SET contract_status = 1 WHERE id = ?`).run(contractId);
        res.json({ok:true,contract_status:1});
    }catch (e){
        console.error('[恢复失败]',e.message);
        res.status(500).json({error:'服务器内部错误'});
    }
});
module.exports = router;