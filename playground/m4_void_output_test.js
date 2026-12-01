/**
 * M4 接口 2 · 作废出库单 · 自测脚本
 *
 * 用法：
 *   1) 另一个窗口启动服务：node server.js
 *   2) 本项目目录下跑：node playground/m4_void_output_test.js
 *   端口不是 3000 时：BASE=http://localhost:3019 node playground/m4_void_output_test.js
 *
 * 设计思路（和 m4_stock_test.js 一致）：
 *   - 不写死期望值，先读 data.db 拿"作废前的账面"，再让它自己变回去
 *   - 自己造一张出库单 → 作废 → 对账，全程走 HTTP 接口，不绕过业务
 *   - 跑完会在库里留下一张"已作废"的单据，这是审计痕迹，不要删
 */

const path = require('path');
const Database = require('better-sqlite3');

const BASE = process.env.BASE || 'http://localhost:3000';
const db = new Database(path.join(__dirname, '..', 'data.db'), { readonly: true });

// 测试用的物资/仓库/客户（A4 复印纸 / 总仓 / 北京恒信 type=2）
const MAT = 1;
const WH = 1;
const PARTNER = 3;
const NUM = 2;       // 出库数量（小一点，别把测试库存搅乱）
const PRICE = 1500;  // 售价 15 元 = 1500 分

let pass = 0;
let fail = 0;

function check(name, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name}`);
    if (detail !== undefined) {
      console.log(`     ↳ ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
    }
  }
}

async function login() {
  const res = await fetch(`${BASE}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: '123456' }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) throw new Error(`登录失败：${res.status} ${JSON.stringify(body)}`);
  const raw = res.headers.getSetCookie?.() || [];
  const cookie = raw.map((c) => c.split(';')[0]).join('; ');
  if (!cookie) throw new Error('登录成功但没拿到 sid cookie');
  return cookie;
}

async function call(method, url, cookie, body) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { __raw: text.replace(/\s+/g, ' ').slice(0, 160) };
  }
  return { status: res.status, body: parsed };
}

/** 某仓某物资的当前账面 */
function stockOf(matId = MAT, whId = WH) {
  const r = db.prepare('SELECT qty, amount FROM t_stock WHERE material_id = ? AND warehouse_id = ?').get(matId, whId);
  return r || { qty: 0, amount: 0 };
}

/** 某张出库单的明细（含成本快照） */
function detailsOf(outputId) {
  return db.prepare('SELECT * FROM t_output_detail WHERE output_id = ? ORDER BY id').all(outputId);
}

/** 某张出库单的流水 */
function logsOf(outputId) {
  return db.prepare("SELECT * FROM t_stock_log WHERE biz_type = 'output' AND biz_id = ? ORDER BY id").all(outputId);
}

/** 全库对账：余额表 vs 流水汇总，返回不一致清单（空数组 = 全平） */
function reconAll() {
  const stocks = db.prepare('SELECT warehouse_id, material_id, qty, amount FROM t_stock').all();
  const bad = [];
  for (const s of stocks) {
    const sum = db.prepare(`
      SELECT IFNULL(SUM(direction * qty), 0) AS q, IFNULL(SUM(direction * amount), 0) AS a
      FROM t_stock_log WHERE warehouse_id = ? AND material_id = ?`).get(s.warehouse_id, s.material_id);
    if (Math.abs(sum.q - s.qty) > 1e-9 || sum.a !== s.amount) {
      bad.push({ 仓: s.warehouse_id, 物资: s.material_id, 余额: `${s.qty}/${s.amount}`, 流水: `${sum.q}/${sum.a}` });
    }
  }
  return bad;
}

(async () => {
  const cookie = await login();
  console.log('[0] 环境与路由');

  // 用不存在的 id 先探一下路由是否注册（避免后面报错看不出原因）
  const probe = await call('PUT', '/api/outputs/999999', cookie);
  const routeMissing = probe.body && probe.body.__raw && /Cannot PUT/i.test(probe.body.__raw);
  check('PUT /api/outputs/:id 路由已注册', !routeMissing,
    'Express 返回了默认 404 页（Cannot PUT）→ 检查 app.put 的路径是否写成了 /api/outputs/:id');
  if (routeMissing) return finish();

  console.log('[1] 造一张出库单');
  const before = stockOf();
  const create = await call('POST', '/api/outputs', cookie, {
    partner_id: PARTNER,
    out_date: new Date().toISOString().slice(0, 10),
    deliverer: '脚本发货',
    receiver: '脚本收货',
    remark: '作废测试单（脚本自动生成）',
    details: [{ material_id: MAT, warehouse_id: WH, num: NUM, price: PRICE }],
  });
  check('新增出库单返回 200', create.status === 200, create);
  const outputId = create.body && create.body.id;
  check('返回了单据 id', Number.isInteger(outputId), create.body);
  if (!outputId) return finish();

  const details = detailsOf(outputId);
  check('明细已落库（1 行）', details.length === 1, details);
  const snap = details[0] || {};
  const afterCreate = stockOf();
  const expectedQty = before.qty - NUM;
  const expectedAmt = before.amount - (snap.cost_amount || 0);
  check('出库后库存数量正确', Math.abs(afterCreate.qty - expectedQty) < 1e-9,
    `期望 ${expectedQty}，实际 ${afterCreate.qty}`);
  check('出库后库存金额正确（扣快照成本）', afterCreate.amount === expectedAmt,
    `期望 ${expectedAmt}，实际 ${afterCreate.amount}`);

  console.log('[2] 作废这张单');
  const void1 = await call('PUT', `/api/outputs/${outputId}`, cookie);
  check('作废返回 200', void1.status === 200, void1);
  check('返回 { ok: true }', void1.body && (void1.body.ok === true || void1.body.id !== undefined), void1.body);

  console.log('[3] 对账（核心）');
  const head = db.prepare('SELECT * FROM t_output WHERE id = ?').get(outputId);
  check('单据 status 已置 0', head && head.status === 0, head);

  const afterVoid = stockOf();
  check('库存数量退回作废前', Math.abs(afterVoid.qty - before.qty) < 1e-9,
    `期望 ${before.qty}，实际 ${afterVoid.qty}`);
  check('库存金额退回作废前（按快照，不按现均价）', afterVoid.amount === before.amount,
    `期望 ${before.amount}，实际 ${afterVoid.amount}`);

  const detailsAfter = detailsOf(outputId);
  check('明细行仍在（冲销不删凭证）', detailsAfter.length === 1, detailsAfter);

  const logs = logsOf(outputId);
  check('流水共 2 条：出库 -1 + 作废冲销 +1', logs.length === 2, logs.map((l) => `${l.direction}×${l.qty}/${l.amount}`));
  const neg = logs.filter((l) => l.direction === -1);
  const pos = logs.filter((l) => l.direction === 1);
  check('有 1 条 direction=-1', neg.length === 1, logs.length);
  check('有 1 条 direction=+1', pos.length === 1, logs.length);
  if (pos.length === 1 && neg.length === 1) {
    check('冲销流水金额 = 明细成本快照', pos[0].amount === neg[0].amount && pos[0].amount === snap.cost_amount,
      `冲销 ${pos[0].amount} / 出库 ${neg[0].amount} / 快照 ${snap.cost_amount}`);
    check('冲销流水数量 = 出库数量', pos[0].qty === neg[0].qty, `${pos[0].qty} vs ${neg[0].qty}`);
    check('冲销流水 biz_detail_id 指向明细行', pos[0].biz_detail_id === snap.id,
      `流水 ${pos[0].biz_detail_id} / 明细 ${snap.id}`);
    check('冲销流水 biz_date = 单据 out_date', pos[0].biz_date === head.out_date,
      `流水 ${pos[0].biz_date} / 单据 ${head.out_date}`);
  }
  const net = db.prepare(`
    SELECT IFNULL(SUM(direction * qty), 0) AS q, IFNULL(SUM(direction * amount), 0) AS a
    FROM t_stock_log WHERE biz_type = 'output' AND biz_id = ?`).get(outputId);
  check('该单流水净额归零（数量与金额）', Math.abs(net.q) < 1e-9 && net.a === 0, net);

  console.log('[4] 幂等与边界');
  const void2 = await call('PUT', `/api/outputs/${outputId}`, cookie);
  check('重复作废返回 400', void2.status === 400, void2);
  const void404 = await call('PUT', '/api/outputs/999999', cookie);
  check('不存在的单返回 404', void404.status === 404, void404);

  console.log('[5] 全库对账');
  const bad = reconAll();
  check('余额表与流水汇总完全一致', bad.length === 0, bad);

  finish();
})().catch((e) => {
  console.error('\n💥 脚本中断：', e.message);
  process.exitCode = 1;
});

function finish() {
  console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
  if (fail > 0) console.log('有失败项时，优先看服务窗口打印的 [新增作废失败] 报错原文。');
  process.exitCode = fail > 0 ? 1 : 0;
}
