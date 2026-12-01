/**
 * M4 接口 5 · 库存查询 · 自测脚本
 *
 * 用法：
 *   1) 先启动服务（另一个窗口）：node server.js
 *   2) 再跑本脚本：node playground/m4_stock_test.js
 *
 * 特点：期望值不写死，全部从 data.db 现场读出来做参照
 *       （数据变了脚本照样有效，这才是能长期用的对账工具）
 */

const path = require('path');
const Database = require('better-sqlite3');

const BASE = process.env.BASE || 'http://localhost:3000';
const db = new Database(path.join(__dirname, '..', 'data.db'), { readonly: true });

let pass = 0;
let fail = 0;

function check(name, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name}`);
    if (detail !== undefined) console.log(`     ↳ ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
  }
}

/** 登录，返回 cookie 串 */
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

async function get(qs, cookie) {
  const res = await fetch(`${BASE}${qs}`, { headers: { Cookie: cookie } });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { __raw: text.slice(0, 200) };
  }
  return { status: res.status, body };
}

/** 期望值：直接从库里算出来，作为参照 */
function expectedAll() {
  const rows = db.prepare(`
    SELECT st.warehouse_id, st.material_id, st.qty, st.amount
    FROM t_stock st
    LEFT JOIN t_warehouse w ON w.id = st.warehouse_id
    LEFT JOIN t_material  m ON m.id = st.material_id
  `).all();
  const count = rows.length;
  const value = rows.reduce((s, r) => s + r.amount, 0);
  return { count, value, rows };
}

async function main() {
  console.log(`\n目标服务：${BASE}\n`);

  const cookie = await login();
  console.log('登录成功\n');

  // ---------- 0. 探测路由到底叫 /api/stock 还是 /api/stocks ----------
  let api = null;
  for (const p of ['/api/stock', '/api/stocks']) {
    const r = await get(p, cookie);
    if (r.status === 200 && Array.isArray(r.body.list)) { api = p; break; }
    if (r.status !== 404) {
      console.log(`⚠️  ${p} 返回 ${r.status}：${JSON.stringify(r.body).slice(0, 200)}`);
    }
  }
  if (!api) {
    console.log('❌ /api/stock 和 /api/stocks 都没返回正常列表，先修接口再测');
    process.exit(1);
  }
  console.log(`命中路由：${api}\n`);

  const exp = expectedAll();

  // ---------- 1. 无参：条数、总值、字段 ----------
  console.log('[1] 无参查询');
  const r1 = await get(api, cookie);
  check('状态码 200', r1.status === 200, r1.body);
  check(`total = ${exp.count}`, r1.body.total === exp.count, `实际 ${r1.body.total}`);
  check(`total_value = ${exp.value}`, r1.body.total_value === exp.value, `实际 ${r1.body.total_value}`);
  check('返回列表是数组', Array.isArray(r1.body.list));

  const row = r1.body.list?.[0] || {};
  const expAvg = row.qty > 0 ? Math.round(row.amount / row.qty) : null;
  check(`avg_price 正确（qty=${row.qty} → ${expAvg}）`, row.avg_price === expAvg, `实际 ${row.avg_price}`);
  check('有 warehouse_name', !!row.warehouse_name, row);
  check('有 material_name', !!row.material_name, row);
  check('有 material_code', !!row.material_code, '契约要求按编码排序，说明字段应存在');
  check('有 category_name', !!row.category_name);
  check('没有 update_at 这种野字段', !('update_at' in row) && !('at.update_at' in row), Object.keys(row).join(','));

  // ---------- 2. 分页：total_value 不能跟着页变 ----------
  console.log('\n[2] 分页（page_size=1）');
  const p1 = await get(`${api}?page=1&page_size=1`, cookie);
  const p2 = await get(`${api}?page=2&page_size=1`, cookie);
  check('第 1 页返回 1 行', p1.body.list?.length === 1, p1.body.list?.length);
  check(`第 1 页 total = ${exp.count}`, p1.body.total === exp.count);
  check(`第 1 页 total_value = ${exp.value}`, p1.body.total_value === exp.value, `实际 ${p1.body.total_value}`);
  check(`第 2 页 total_value = ${exp.value}（翻页不变）`, p2.body.total_value === exp.value, `实际 ${p2.body.total_value}`);

  // ---------- 3. 空结果：total_value 必须是 0，不是 null ----------
  console.log('\n[3] 筛不到数据时');
  const r3 = await get(`${api}?material_name=${encodeURIComponent('__不存在的物资__')}`, cookie);
  check('total = 0', r3.body.total === 0, r3.body.total);
  check('total_value = 0（不是 null）', r3.body.total_value === 0, `实际 ${r3.body.total_value}（${typeof r3.body.total_value}）`);
  check('list 是空数组', Array.isArray(r3.body.list) && r3.body.list.length === 0);

  // ---------- 4. 各筛选条件 ----------
  console.log('\n[4] 筛选条件');
  const filters = [
    ['warehouse_name', '总仓', 'w.name'],
    ['material_name', 'A4', 'm.name'],
    ['material_code', 'WZ', 'm.code'],
    ['material_spec', '70g', 'm.spec'],
    ['material_unit', '包', 'm.unit'],
    ['category_name', '纸品耗材', 'ca.name'],
  ];
  for (const [key, val, col] of filters) {
    const r = await get(`${api}?${key}=${encodeURIComponent(val)}`, cookie);
    check(`${key}=${val}（SQL 里是 ${col}）返回 200 且有数据`, r.status === 200 && r.body.total > 0,
      r.status !== 200 ? r.body : `total=${r.body.total}`);
  }

  // ---------- 汇总 ----------
  console.log(`\n${'='.repeat(40)}`);
  console.log(`通过 ${pass} 项，失败 ${fail} 项`);
  console.log(`${'='.repeat(40)}\n`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('\n❌ 脚本中断：', e.message);
  console.error('   常见原因：服务没启动（node server.js）、端口不是 3000（用 BASE=http://localhost:3019 node ...）\n');
  process.exit(1);
});
