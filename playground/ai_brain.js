// ai_brain.js —— 阶段 6.1 真大脑（function calling）
// 第 1 步：地基（三个查询函数改成返回结构化数据）
const path = require('path');
const Database = require('better-sqlite3');

const dbFile = path.join(__dirname, '..', 'data.db');
const db = new Database(dbFile, { readonly: true });

// 物资清单：查库用，也给模型当参考
const materials = db.prepare(
  'SELECT id, name, unit FROM t_material WHERE status = 1'
).all();
console.log('已加载物资：', materials.map(m => m.name).join('、'));

// 按名字找物资（双向模糊匹配：模型可能填"A4纸"而非"A4复印纸"）
function findMaterial(name) {
  if (!name) return null;
  const clean = s => s.replace(/\s/g, '');
  return materials.find(m => clean(name).includes(clean(m.name)))
      || materials.find(m => clean(m.name).includes(clean(name))) || null;
}

// 工具 1：查库存
function getStock(materialName) {
  const m = findMaterial(materialName);
  if (!m) return { error: `没找到物资「${materialName}」` };
  const rows = db.prepare(`
    SELECT w.name AS warehouse, s.qty, s.amount
    FROM t_stock s JOIN t_warehouse w ON w.id = s.warehouse_id
    WHERE s.material_id = ?
  `).all(m.id);
  return {
    material: m.name, unit: m.unit,
    stocks: rows.map(r => ({
      warehouse: r.warehouse, qty: r.qty,
      amountYuan: Number((r.amount / 100).toFixed(2))   // 分转元
    }))
  };
}

// 工具 2：查流水（不指定物资则查全部）
function getLog(materialName) {
  const m = findMaterial(materialName);
  const sql = `SELECT direction, qty, amount, biz_type, biz_date
               FROM t_stock_log ${m ? 'WHERE material_id = ?' : ''}
               ORDER BY biz_date DESC LIMIT 5`;
  const rows = m ? db.prepare(sql).all(m.id) : db.prepare(sql).all();
  return {
    material: m ? m.name : '全部物资',
    logs: rows.map(r => ({
      date: r.biz_date, action: r.direction === 1 ? '入库' : '出库',
      qty: r.qty, amountYuan: Number((r.amount / 100).toFixed(2))
    }))
  };
}

// 工具 3：查入库单
function getBill() {
  const rows = db.prepare(`
    SELECT bill_no, arrival_time, remark FROM t_input
    WHERE status = 1 ORDER BY arrival_time DESC LIMIT 5
  `).all();
  return { bills: rows.map(r => ({
    billNo: r.bill_no, arrival: r.arrival_time, remark: r.remark
  })) };
}

// 自测：直接调三个函数（用库里第一个物资名，避免写死）
const testName = materials[0] && materials[0].name;
console.log('测库存：', JSON.stringify(getStock(testName), null, 2));
console.log('测流水：', JSON.stringify(getLog(), null, 2));
console.log('测单据：', JSON.stringify(getBill(), null, 2));

// 第 2 步：工具清单（说明书）
const tools = [
  {
    type: 'function',
    function: {
      name: 'getStock',
      description: '查询某物资当前库存数量、所在仓库和金额。用户问"XX还有多少库存/剩多少/库存多少"时调用。',
      parameters: {
        type: 'object',
        properties: {
          materialName: { type: 'string', description: '物资名称，从问题中提炼，如"A4复印纸"' }
        },
        required: ['materialName']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'getLog',
      description: '查询最近5笔出入库流水。用户问"流水/出入库记录/最近入库了什么"时调用；未指明物资则查全部。',
      parameters: {
        type: 'object',
        properties: {
          materialName: { type: 'string', description: '物资名称；用户没指明时可留空字符串' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'getBill',
      description: '查询最近5张入库单。用户问"最近的入库单/有哪些单据"时调用，无需参数。',
      parameters: { type: 'object', properties: {}, required: [] }
    }
  }
];
console.log('工具清单：', JSON.stringify(tools, null, 2));

// ===== 第 3 步：两轮调用（function calling 核心） =====

// 3.1 读 .env 里的 Key（极简版，不装额外依赖）
const fs = require('fs');
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*(\w+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  });
}
const API_KEY = process.env.DEEPSEEK_API_KEY;
if (!API_KEY) {
  console.error('缺少 DEEPSEEK_API_KEY：请在项目根目录建 .env 文件，写入 DEEPSEEK_API_KEY=你的key');
  process.exit(1);
}

const API_URL = 'https://api.deepseek.com/chat/completions';
const MODEL = 'deepseek-chat';   // 你第9天实测可用的兼容别名

// 3.2 工具名 → 真实函数 的映射（模型报名字，代码据此找到函数执行）
const toolMap = { getStock, getLog, getBill };

// 3.3 封装一次 API 调用
async function callDeepSeek(messages) {
  const resp = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      tools,
      thinking: { type: 'disabled' }   // 关掉思考模式，tool call 更稳
    })
  });
  if (!resp.ok) {
    throw new Error(`API 返回 ${resp.status}: ${await resp.text()}`);
  }
  const data = await resp.json();
  return data.choices[0].message;
}

// 3.4 主流程：两轮调用
async function ask(question) {
  const messages = [{ role: 'user', content: question }];

  // 第 1 轮：问题 + 工具清单 → 模型判断调哪个函数
  const first = await callDeepSeek(messages);
  console.log('第1轮·模型决定：',
    first.tool_calls ? JSON.stringify(first.tool_calls) : first.content);

  // 没触发工具 → 模型直接回答（如打招呼），不用查库
  if (!first.tool_calls || first.tool_calls.length === 0) {
    return first.content;
  }

  // 把模型第 1 轮的回复原样放进对话历史
  messages.push(first);

  // 执行工具，结果以 role:tool 回喂
  for (const tc of first.tool_calls) {
    const fnName = tc.function.name;
    const args = JSON.parse(tc.function.arguments || '{}');  // arguments 是 JSON 字符串！
    const fn = toolMap[fnName];
    const result = fn ? fn(args.materialName) : { error: `没有这个工具：${fnName}` };
    console.log(`执行 ${fnName}(${JSON.stringify(args)}) →`, JSON.stringify(result));
    messages.push({
      role: 'tool',
      tool_call_id: tc.id,              // 必须带 id，否则第二轮报错
      content: JSON.stringify(result)
    });
  }

  // 第 2 轮：把结果回喂，让模型说人话
  const second = await callDeepSeek(messages);
  return second.content;
}

// ===== 命令行交互 =====
const readline = require('readline');
const preset = process.argv.slice(2).join(' ');

if (preset) {
  // 命令行直接给了问题：跑一次就退出
  ask(preset).then(a => console.log('\n回答：', a))
             .catch(e => console.error('出错：', e.message))
             .finally(() => db.close());
} else {
  // 没给问题：进交互模式
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('库存助手已启动。输入问题，输入 quit 退出。');
  rl.on('line', async line => {
    const q = line.trim();
    if (q === 'quit') { rl.close(); db.close(); return; }
    if (!q) return;
    try { console.log('\n回答：', await ask(q)); }
    catch (e) { console.error('出错：', e.message); }
  });
}
