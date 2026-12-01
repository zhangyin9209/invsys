// routes/misc.js —— 库存 / 报表 / 看板（纯查询聚合）
const express = require('express');
const router = express.Router();
const { db } = require('../db');
const { auth } = require('../middleware/auth');

//库存查询
router.get('/stocks',auth,(req,res)=>{
    const page = Math.max(1,Number(req.query.page)||1);
    const pageSize = Math.min(100,Math.max(1,Number(req.query.page_size)||20));
    //定义两个变量，wheres用来存SQL数组，params用来存值；
    const wheres = [];
    const params = [];
    if (req.query.warehouse_name){
        wheres.push('w.name LIKE ?');
        params.push(`%${String(req.query.warehouse_name).trim()}%`);
    }
    if (req.query.category_name){
        wheres.push('ca.name LIKE ?');
        params.push(`%${String(req.query.category_name).trim()}%`);
    }
    if (req.query.material_code){
        wheres.push('m.code LIKE ?');
        params.push(`%${String(req.query.material_code).trim()}%`);
    }
    if (req.query.material_name){
        wheres.push('m.name LIKE ?');
        params.push(`%${String(req.query.material_name).trim()}%`);
    }
    if (req.query.material_spec){
        wheres.push('m.spec LIKE ?');
        params.push(`%${String(req.query.material_spec).trim()}%`);
    }
    if (req.query.material_unit){
        wheres.push('m.unit LIKE ?');
        params.push(`%${String(req.query.material_unit).trim()}%`);
    }
    //wheres不为空时，组装出sql的查询条件语句，为空则查询条件直接为空，不加where
    const whereSql = wheres.length ? 'WHERE ' + wheres.join(' AND ') : '';

    const stat = db.prepare(`
        SELECT COUNT(*) AS c ,IFNULL(SUM(st.amount),0) as v
        FROM t_stock st
        LEFT JOIN t_warehouse w ON w.id =st.warehouse_id
        LEFT JOIN t_material m ON m.id = st.material_id
        LEFT JOIN t_category ca ON ca.id = m.category_id
        ${whereSql}
    `).get(...params);
    const total = stat.c;
    const totalValue = stat.v;

    const rows = db.prepare(`  
    SELECT st.id,st.warehouse_id,st.material_id,st.qty,st.amount,CASE WHEN st.qty > 0 THEN ROUND(st.amount * 1.0 / st.qty) ELSE NULL END AS avg_price,
           st.updated_at AS updated_at,w.name AS warehouse_name,m.code AS material_code,m.name AS material_name,m.spec AS material_spec,m.unit AS material_unit,
           ca.name AS category_name
    FROM t_stock st
    LEFT JOIN t_warehouse w  ON w.id = st.warehouse_id  
    LEFT JOIN t_material  m ON m.id = st.material_id  
    left join t_category ca ON ca.id = m.category_id
    ${whereSql}  
    ORDER BY st.warehouse_id DESC,m.code DESC 
    LIMIT ? OFFSET ?`).all(...params,pageSize,(page-1)*pageSize);
    res.json({list: rows,page,page_size:pageSize,total,total_value:totalValue});
});

/* ---------------- 报表 ---------------- */
router.get('/reports/monthly',auth,(req,res)=>{
    //默认本月时间范围及校验：
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const monthStart = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m + 1, 0).getDate();//下月第0天= 本月最后一天；
    const monthEnd = `${y}-${String(m + 1).padStart(2, '0')}-${lastDay}`;
    const startDate = String(req.query.start_date || monthStart).trim();
    const endDate = String(req.query.end_date || monthEnd).trim();
    if (endDate < startDate) return res.status(400).json({error: '结束日期不能早于开始日期'});
    try {
        //汇总SQL
        const bbCount = db.prepare(`SELECT count(DISTINCT opt.id)  AS bill_count,
                                           count(optd.id)  AS optd_count,
                                           IFNULL(SUM(optd.num), 0)   AS qty,
                                           IFNULL(SUM(optd.amount), 0)   AS revenue,
                                           IFNULL(SUM(optd.cost_amount), 0) AS cost
                                    FROM t_output opt
                                    JOIN t_output_detail optd ON optd.output_id = opt.id
                                    WHERE opt.status = 1
                                    AND opt.org_id = ?
                                    AND opt.out_date BETWEEN ? AND ?`);
        //按物资展开
        const wzlist = db.prepare(`SELECT m.code  AS material_code,
                                          m.name  AS material_name,
                                          m.unit,
                                          IFNULL(SUM(optd.num), 0)  AS qty,
                                          IFNULL(SUM(optd.amount), 0)   AS revenue,
                                          IFNULL(SUM(optd.cost_amount), 0) AS cost,
                                          SUM(optd.amount)-SUM(optd.cost_amount) AS profit_detail
                                   FROM t_output opt
                                   JOIN t_output_detail optd ON optd.output_id = opt.id
                                   JOIN t_material m ON m.id = optd.material_id
                                   WHERE opt.status = 1
                                   AND opt.org_id = ?
                                   AND opt.out_date BETWEEN ? AND ?
                                   GROUP BY m.id
                                   ORDER BY revenue DESC`);
        //组装出参
        const sum = bbCount.get(req.user.org_id,startDate,endDate);
        const rows = wzlist.all(req.user.org_id,startDate,endDate);
        const revenue = sum.revenue;
        const cost = sum.cost;
        const profit = revenue - cost;
        const profit_rate = revenue > 0 ? Number((profit / revenue * 100).toFixed(2)) : 0;
        res.json({
            start_date:startDate,
            end_date:endDate,
            summary: {...sum,profit,profit_rate},
            list: rows});
    }catch (e){
        console.error('[查询失败]',e.message);
        res.status(500).json({error:'服务器内部错误'});
    }
});

/* ---------------- 首页看板数据 ---------------- */
router.get('/dashboard', auth, (req, res) => {
    const one = (sql) => db.prepare(sql).get().n;
    res.json({
        orgs: one('SELECT COUNT(*) n FROM t_org'),
        users: one('SELECT COUNT(*) n FROM t_user'),
        roles: one('SELECT COUNT(*) n FROM t_role'),
        categories: one('SELECT COUNT(*) n FROM t_category'),
        materials: one('SELECT COUNT(*) n FROM t_material'),
        partners: one('SELECT COUNT(*) n FROM t_partner'),
        warehouses: one('SELECT COUNT(*) n FROM t_warehouse'),
    });
});



module.exports = router;