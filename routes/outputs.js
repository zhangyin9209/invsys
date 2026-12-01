// routes/outputs.js —— 出库单
const express = require('express');
const router = express.Router();
const { db } = require('../db');
const { auth } = require('../middleware/auth');
const { nextBillNo } = require('../utils/seq');

//新增出库单
//块1：语句全部定义在事务外面（一次 prepare，反复用）
//插入出库单头
const insOutput = db.prepare(`INSERT INTO t_output(bill_no,partner_id,org_id,out_date,deliverer,receiver,remark,created_by)
                                    VALUES (?,?,?,?,?,?,?,?)`);
//插入出库单明细
const insDetail = db.prepare(`INSERT INTO t_output_detail (output_id,material_id,warehouse_id,num,price,amount,cost_amount,cost_source,remark)
                                    VALUES (?,?,?,?,?,?,?,?,?)`);
//写入库存日志
const insLog = db.prepare(`INSERT INTO t_stock_log (warehouse_id,material_id,direction,qty,amount,biz_type,biz_id,biz_detail_id,biz_date,created_by)
                                    VALUES (?,?,?,?,?,?,?,?,?,?)`);
//查询库存表
const getStock = db.prepare(`SELECT * FROM t_stock WHERE material_id = ? AND warehouse_id = ?`);
//查询材料表
const getMat = db.prepare(`SELECT * FROM t_material WHERE id = ?`);
//查询客商表
const getPar = db.prepare(`SELECT * FROM t_partner WHERE id = ?`);
//查询仓库表
const getWar = db.prepare(`SELECT * FROM t_warehouse WHERE id = ?`);
//更新库存表
const upStock = db.prepare(`UPDATE t_stock set qty =qty- ?,amount = amount -? WHERE material_id = ? AND warehouse_id = ?`);
//插入库存表
const insStock = db.prepare(`INSERT INTO t_stock (material_id,warehouse_id,qty,amount,updated_at)VALUES (?,?,?,?,datetime('now','localtime'))`);
//更新出库单是否负出库状态
const upAbn = db.prepare(`UPDATE t_output SET is_abnormal = 1 where id = ?`);
//单行成本计算
function calcCost(stockRow,mat,num){
    //stockRow 可能是undefined(负库存)；mat是t_material行
    if (stockRow && stockRow.qty > 0 ){
        const remain = stockRow.qty - num;
        if (remain = 0) return { cost: stockRow.amount,source: 1}; //尾差吸收
        if (remain > 0) return  {cost:Math.round(num*stockRow.amount/stockRow.qty),source:1};//库存大于出库，正常按平均价计算

        const est = Math.round(num-stockRow.qty)*mat.cost_price*100;//超出部分按材料表单价估算
        return  {cost:stockRow.amount+est,source: 3};//库存行剩余金额+估算金额
    }
    return  {cost:Math.round(num*mat.cost_price*100),source :3};    //暂估
}
//事务 取号、查成本、插入头、循环插入明细、库存快照，更新库存表数量及金额
const createOutputTx = db.transaction((head,orgId,createdBy)=>{
    //第一步，取号
    const billNo = nextBillNo('output');
    //插入出库头
    const o =insOutput.run(billNo,head.partner_id,orgId,head.out_date,head.deliverer||'',head.receiver||'',head.remark || '',createdBy);
    const outputId = o.lastInsertRowid;
    let abnormal = 0;
    for (const d of head.details) {
        //带材料id和仓库id查询库存表
        const stockRow = getStock.get(d.material_id,d.warehouse_id);
        //带材料id查询材料表
        const mat = getMat.get(d.material_id);
        //执行成本判定方法
        const c = calcCost(stockRow,mat,d.num);
        //负库存判定标记
        if (!stockRow||stockRow.qty < d.num) abnormal = 1;
        //写出库明细表
        const r = insDetail.run(outputId,d.material_id,d.warehouse_id,d.num,d.price,Math.round(d.num*d.price),c.cost,c.source,d.remark ||'');
        //写库存日志
        insLog.run(d.warehouse_id,d.material_id,-1,d.num,c.cost,'output',outputId,r.lastInsertRowid,head.out_date,createdBy);
        //更新库存
        if(upStock.run(d.num,c.cost,d.material_id,d.warehouse_id).changes === 0){//changes 是指update操作影响了多少行
            insStock.run(d.material_id,d.warehouse_id,-d.num,-c.cost); // 无行→插负行（中性笔的情况）
        }
    }
    if (abnormal) upAbn.run(outputId);      //  单据级异常标记
    return {id :outputId,bill_no:billNo};
});

router.post('/',auth,(req,res)=>{
    const b = req.body || {};
    const par = getPar.get(b.partner_id);
    if (!par || (par.type !==2 && par.type !== 3)){
        return res.status(400).json({ error: '客户为空或类型错误' })
    }
    if (!Array.isArray(b.details) || b.details.length === 0) return res.status(400).json( { error: '明细不能为空' });
    for (const d of b.details) {
        const num = Number(d.num);
        if (!d.material_id||!d.warehouse_id) return res.status(400).json ({error: '每行 material_id/warehouse_id 存在'});
        if (!(num > 0)) return res.status(400).json({ error: '明细行数量必须大于0' })
        if (!getMat.get(d.material_id)) return res.status(400).json({ error: `物资 ${d.material_id} 不存在` });
        if (!getWar.get(d.warehouse_id)) return res.status(400).json({ error: `仓库 ${d.warehouse_id} 不存在` });
    }
    try{
        const r = createOutputTx(b,req.user.org_id,req.user.name);
        res.json(r);
    }catch (e){
        console.error('[新增出库失败]',e.message);
        res.status(500).json({error:'服务器内部错误'});
    }
});

//作废出库单事务
const upBackStock = db.prepare(`UPDATE t_stock set qty =qty+?,amount = amount +? WHERE material_id = ? AND warehouse_id = ?`);

const voidOutputTx = db.transaction((outputId,head,rows)=>{
    db.prepare(`UPDATE t_output SET status = 0 WHERE id = ?`).run(outputId);
    for (const d of rows){
        upBackStock.run(d.num,d.cost_amount,d.material_id,d.warehouse_id);
        insLog.run(d.warehouse_id,d.material_id,+1,d.num,d.cost_amount,'output',outputId,d.id,head.out_date,head.created_by);
    }
    return { ok: true }
});
//作废出库单
router.put('/:id',auth,(req, res)=>{
    const outputId = Number(req.params.id);
    const head = db.prepare(`SELECT * FROM t_output WHERE id = ?`).get(outputId);
    if (!head) return res.status(404).json({error:'出库单不存在'});
    if (head.status === 0) return res.status(400).json({error:'出库单已作废，请勿重复操作'});
    const rows = db.prepare(`SELECT * FROM t_output_detail WHERE output_id = ?`).all(outputId);
    try{
        const r = voidOutputTx(outputId,head,rows);
        res.json(r);
    }catch (e){
        console.error('[新增作废失败]',e.message);
        res.status(500).json({error:'服务器内部错误'});
    }
});
//出库单列表

router.get('/',auth,(req,res)=>{
    const page = Math.max(1,Number(req.query.page) || 1);
    const pageSize = Math.min(100,Math.max(1,Number(req.query.page_size) || 20 ));
    //定义2个变量，wheres用来存sql数组，params用来存值；
    const wheres = [];
    const params = [];
    //定义状态常量，当状态传值为0是，status设置为0：‘停用/作废’；否则默认1，正常
    const status = Number(req.query.status);
    if (status === 0){
        wheres.push('opt.status = 0');
    }else{
        wheres.push('opt.status = 1');
    }
    //查询条件：单据号、客户名称、部门、业务时间范围、发货人、收货人、是否负库存
    if (req.query.bill_no){
        wheres.push('opt.bill_no LIKE ?');
        params.push(`%${String(req.query.bill_no).trim()}%`);
    }

    if (req.query.partner_name){
        wheres.push('p.name LIKE ?');
        params.push(`%${String(req.query.partner_name).trim()}%`);
    }

    if (Number(req.query.org_id)){
        wheres.push('opt.org_id = ?');
        params.push(Number(req.query.org_id));
    }else{
        wheres.push('opt.org_id = ?');
        params.push(Number(req.user.org_id));
    }
    const startDate = String(req.query.start_date || '').trim();
    const endDate = String(req.query.end_date || '').trim();

    if (startDate && endDate){
        wheres.push('opt.out_date BETWEEN ? AND ?');
        params.push(startDate,endDate);
    }else if (startDate){
        wheres.push('opt.out_date >= ?');
        params.push(startDate);
    } else if (endDate){
        wheres.push('opt.out_date <= ?');
        params.push(endDate);
    }

    if (req.query.deliverer){
        wheres.push('opt.deliverer LIKE ?');
        params.push(`%${String(req.query.deliverer).trim()}%`);
    }

    if (req.query.receiver){
        wheres.push('opt.receiver LIKE ?');
        params.push(`%${String(req.query.receiver).trim()}%`);
    }

    if (Number(req.query.is_abnormal)){
        wheres.push('opt.is_abnormal = ?');
        params.push(Number(req.query.is_abnormal));
    }
    //wheres不为空时，组装出sql的查询条件语句，为空则查询条件直接为空，不加where
    const whereSql = wheres.length ? ' WHERE ' + wheres.join(' AND '):'';
    //查表头表条数
    const total = db.prepare(`
        SELECT COUNT(*) AS c FROM t_output opt
        LEFT JOIN t_partner p ON p.id = opt.partner_id
        ${whereSql}
    `).get(...params).c;
    //查头表行
    const rows = db.prepare(`
          SELECT opt.id,opt.bill_no,opt.partner_id,opt.deliverer,opt.receiver,opt.is_abnormal,opt.created_at,opt.created_by,opt.out_date,
              o.name AS org_name,p.name as partner_name,(SELECT COALESCE(SUM(d.num),0) FROM t_output_detail d WHERE d.output_id = opt.id) AS sum_num
          FROM t_output opt
          LEFT JOIN t_partner p ON p.id =opt.partner_id
          LEFT JOIN t_org o ON o.id = opt.org_id
          ${whereSql}
          ORDER BY opt.created_at DESC,opt.id DESC
          LIMIT ? OFFSET ?`).all(...params,pageSize,(page-1)*pageSize);
    res.json({list:rows,page,page_size:pageSize,total});
});
//出库单详情
router.get('/:id',auth,(req,res)=>{
    const optId = req.params.id;
    //第一把SQL：查头，只要一行，用get（）
    try{
        const head = db.prepare(`SELECT opt.*,p.name AS partner_name,o.name AS org_name,
       (SELECT COALESCE(SUM(d.num),0) FROM t_output_detail d WHERE d.output_id = opt.id) AS sum_num
    FROM t_output opt
    LEFT JOIN t_partner p ON p.id = opt.partner_id
    LEFT JOIN  t_org o ON o.id = opt.org_id
    where opt.id = ?`).get(optId);

        if (!head) return res.status(404).json({error:'出库单不存在'});
        //查第二把SQL：查明细表，多行用all（）
        const details = db.prepare(`
        SELECT optd.*,w.name AS warehouse_name,m.name AS material_name,m.spec AS material_spec,m.unit AS material_unit,m.code AS material_code
        FROM t_output_detail optd
        LEFT JOIN t_warehouse w ON w.id = optd.warehouse_id
        LEFT JOIN t_material m ON m.id = optd.material_id
        WHERE optd.output_id = ?
        ORDER BY optd.id`).all(optId);
        //拼装：头铺开+明细挂在list字段下，正好是接口出参结构
        res.json({...head,list:details});
    }catch (e){
        console.error('[详情查询失败]',e.message);
        res.status(500).json({error:'服务器内部错误'});
    }
});
module.exports = router;