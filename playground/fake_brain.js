// 假大脑规则版 —— 第 1 步：骨架
const path = require('path');
const Database = require('better-sqlite3');

// 脚本在 playground/ 下，数据库在上一级目录
const dbFile = path.join(__dirname,'..','data.db');
const db = new Database(dbFile,{readonly: true});

// 验证：能读到真实物资
const materials = db.prepare(`SELECT id,name,unit FROM t_material WHERE status = 1`).all();
console.log('已加载物资：',materials.map(m => m.name).join('、'));

// 临时：用命令行参数当问句（后面改成交互循环）
const question = process.argv.slice(2).join(' ');
console.log('收到问题：', question || '（还没问）');

//第2步：意图识别——给问句贴标签
function  detectIntent(q){
    if (/单/.test(q)) return 'bill';     //单据查询
    if (/流水|记录|入库了|出库了/.test(q)) return 'log';
    if (/库存|还有多少|剩多少/.test(q)) return 'stock';
    return  'unknown';
}
const intent = detectIntent(question);
console.log('识别意图：',intent);
//第3步，参数提取——从问句里抠出物资名
function extractMaterial(q){
    const norm = (s) => s.replace(/\s/g,'');
    const cleanQ = norm(q);
    for (const m of materials){
        if (cleanQ.includes(norm(m.name))) return m;    //返回整行
    }
    return null;
}
const material = extractMaterial(question);
console.log('识别物资：',material ? `${material.name}(id = ${material.id})`:'未识别');
//第4步，查库+拼答案（先做库存查询这一类）
function answerStock(m){
    if (!m) return '没听懂你的说哪个物资，试试“A4复印纸还有多少库存”';

    const rows = db.prepare(`SELECT w.name AS warehouse,s.qty,s.amount
                FROM t_stock s 
                JOIN t_warehouse w ON w.id = s.warehouse_id
                WHERE s.material_id = ?
    `).all(m.id);
    if (rows.length === 0 ) return `${m.name} 暂时没有库存记录`;
    const parts = rows.map(r =>{
        const yuan = (r.amount / 100).toFixed(2);//分转换为元
        return `${r.warehouse}:${r.qty}${m.unit}(金额¥${yuan})`;
    });
    return `${m.name} 当前库存 →`+ parts.join('；');
}
//根据意图分派
let answer;
if (intent === "stock"){
    answer = answerStock(material);
}else if (intent === 'log'){
    answer = answerLog(material)
}else if (intent === 'bill'){
    answer = answerBill();
}else {
    answer = '没听懂，试试：“A4复印纸库存”、“冷轧钢板入库流水”、“最近入库单”';
}
console.log('假大脑：',answer);
//第5步：流水查询
function answerLog(m){
    const sql = `
        SELECT direction,qty,amount,biz_type,biz_date
        FROM t_stock_log
        ${m ? 'WHERE material_id = ?' : ''}
        ORDER BY biz_date DESC LIMIT 5
    `;
    const rows = m ? db.prepare(sql).all(m.id) : db.prepare(sql).all();
    if (rows.length === 0) return '没有找到相关流水记录';
    const lines = rows.map(r => {
        const action = r.direction === 1 ? '入库' : '出库';
        const yuan = (r.amount / 100).toFixed(2);
        return `  ${r.biz_date} ${action} ${r.qty}（¥${yuan}）`;
    });
    return `${m ? m.name : '全部物资'} 最近 5 笔流水：\n` + lines.join('\n');
}

function  answerBill(){
    const rows = db.prepare(`
    SELECT bill_no,arrival_time,remark
    FROM t_input
    WHERE status = 1
    ORDER BY arrival_time DESC LIMIT 5
    `).all();
    if (rows.length === 0 ) return '没有找到入库单';
    const lines = rows.map(r => `${r.bill_no} 到货 ${r.arrival_time}`);
    return '最近5张入库单：\n'+lines.join('\n');
}
db.close();