/* ============================================================
   app.js —— 前端逻辑
   浏览器里跑的这一层只管三件事：
   1) 画界面（把数据变成 HTML）
   2) 收集用户输入
   3) 调后端接口（fetch）
   ============================================================ */

let me = null;
const state = { orgs: [], roles: [], users: [] };

/* ---------- 工具 ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) { location.href = '/login.html'; throw new Error('未登录'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}

function toast(msg) {
  const el = document.createElement('div');
  el.textContent = msg;
  el.style.cssText = 'position:fixed;top:18px;left:50%;transform:translateX(-50%);background:#1f2329;color:#fff;padding:8px 16px;border-radius:8px;font-size:13px;z-index:99';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

/** 通用弹窗表单：fields = [{name,label,type,options,value}] */
function formModal({ title, fields, onSubmit }) {
  const root = $('#modalRoot');
  root.innerHTML = `
    <div class="mask">
      <form class="modal">
        <h3>${esc(title)}</h3>
        ${fields.map((f) => `
          <div class="field">
            <label>${esc(f.label)}</label>
            ${f.type === 'select'
              ? `<select name="${f.name}">${f.options.map((o) =>
                  `<option value="${esc(o.value)}" ${String(o.value) === String(f.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`
              : `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" ${f.disabled ? 'disabled' : ''}>`}
          </div>`).join('')}
        <div class="err" id="modalErr"></div>
        <div class="foot">
          <button type="button" class="btn" data-close>取消</button>
          <button type="submit" class="btn btn-primary">保存</button>
        </div>
      </form>
    </div>`;
  const close = () => { root.innerHTML = ''; };
  root.querySelector('[data-close]').onclick = close;
  root.querySelector('.mask').onclick = (e) => { if (e.target.classList.contains('mask')) close(); };
  root.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd.entries());
    try { await onSubmit(data); close(); }
    catch (err) { $('#modalErr').textContent = err.message; }
  };
}

/* ---------- 视图：管理看板 ---------- */
async function viewDashboard() {
  const d = await api('/api/dashboard');
  const cards = [
    { k: '部门', v: d.orgs }, { k: '用户', v: d.users }, { k: '角色', v: d.roles },
    { k: '物资分类', v: d.categories }, { k: '物资', v: d.materials },
    { k: '客商', v: d.partners }, { k: '仓库', v: d.warehouses },
    { k: '业务单据', v: 0 },
  ];
  $('#view').innerHTML = `
    <div class="stats">${cards.map((c) => `
      <div class="stat"><div class="k">${c.k}</div><div class="v">${c.v}</div></div>`).join('')}</div>
    <div class="card">
      <div class="card-head"><h2>当前进度</h2></div>
      <p class="muted" style="margin:0 0 8px">
        已完成：登录鉴权、组织/角色/用户、物资分类/物资明细/客商/仓库。<br>
        下一步：采购合同与入库 —— 从这里开始，系统要记"钱和货的流动"了。
      </p>
      <p class="muted" style="margin:0">
        目前所有数据都真实存在 <code>data.db</code> 里；关掉浏览器再打开，数据还在，这就是"系统"和"网页"的区别。
      </p>
    </div>`;
}

/* ---------- 视图：组织管理 ---------- */
async function viewOrg() {
  state.orgs = await api('/api/orgs');
  const children = (pid) => state.orgs.filter((o) => o.parent_id === pid);

  const renderTree = (pid, level) => children(pid).map((o) => `
    <tr>
      <td><span class="tree-indent"></span>${'　'.repeat(level)}${level > 0 ? '└ ' : ''}<strong>${esc(o.name)}</strong></td>
      <td class="muted">${o.id}</td>
      <td class="muted">${o.sort}</td>
      <td><span class="tag ${o.status ? 'ok' : 'off'}">${o.status ? '启用' : '停用'}</span></td>
      <td style="text-align:right">
        <button class="btn-link" data-add="${o.id}">+ 子部门</button>
        <button class="btn-link" data-edit="${o.id}">编辑</button>
        <button class="btn-link danger" data-del="${o.id}">删除</button>
      </td>
    </tr>
    ${renderTree(o.id, level + 1)}`).join('');

  $('#view').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>组织架构</h2>
        <button class="btn btn-primary btn-sm" id="addRoot">+ 新增一级部门</button>
      </div>
      <table>
        <thead><tr><th>部门名称</th><th>ID</th><th>排序</th><th>状态</th><th></th></tr></thead>
        <tbody>${renderTree(0, 0) || '<tr><td colspan="5" class="empty">暂无部门</td></tr>'}</tbody>
      </table>
    </div>`;

  const find = (id) => state.orgs.find((o) => o.id === Number(id));

  $('#addRoot').onclick = () => formModal({
    title: '新增一级部门',
    fields: [{ name: 'name', label: '部门名称' }, { name: 'sort', label: '排序（数字小的在前）', value: 0 }],
    onSubmit: async (d) => { await api('/api/orgs', 'POST', { parent_id: 0, ...d }); await viewOrg(); toast('已新增'); },
  });

  $('#view').onclick = (e) => {
    const t = e.target;
    if (t.dataset.add) {
      const o = find(t.dataset.add);
      formModal({
        title: `在「${o.name}」下新增子部门`,
        fields: [{ name: 'name', label: '部门名称' }, { name: 'sort', label: '排序', value: 0 }],
        onSubmit: async (d) => { await api('/api/orgs', 'POST', { parent_id: o.id, ...d }); await viewOrg(); toast('已新增'); },
      });
    }
    if (t.dataset.edit) {
      const o = find(t.dataset.edit);
      formModal({
        title: '编辑部门',
        fields: [
          { name: 'name', label: '部门名称', value: o.name },
          { name: 'sort', label: '排序', value: o.sort },
          { name: 'status', label: '状态', type: 'select', value: o.status,
            options: [{ value: 1, label: '启用' }, { value: 0, label: '停用' }] },
        ],
        onSubmit: async (d) => { await api(`/api/orgs/${o.id}`, 'PUT', d); await viewOrg(); toast('已保存'); },
      });
    }
    if (t.dataset.del) {
      if (!confirm('确定删除该部门？')) return;
      api(`/api/orgs/${t.dataset.del}`, 'DELETE')
        .then(() => { viewOrg(); toast('已删除'); })
        .catch((err) => alert(err.message));
    }
  };
}

/* ---------- 视图：用户管理 ---------- */
async function viewUser() {
  [state.users, state.orgs, state.roles] = await Promise.all([
    api('/api/users'), api('/api/orgs'), api('/api/roles'),
  ]);

  const orgOptions = [{ value: '', label: '（不指定）' },
    ...state.orgs.map((o) => ({ value: o.id, label: o.name }))];
  const roleOptions = [{ value: '', label: '（不指定）' },
    ...state.roles.map((r) => ({ value: r.id, label: r.name }))];

  $('#view').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>用户列表</h2>
        <button class="btn btn-primary btn-sm" id="addUser">+ 新增用户</button>
      </div>
      <table>
        <thead><tr><th>登录账号</th><th>姓名</th><th>所属部门</th><th>角色</th><th>状态</th><th>创建时间</th><th></th></tr></thead>
        <tbody>${state.users.map((u) => `
          <tr>
            <td>${esc(u.username)}</td>
            <td>${esc(u.name)}</td>
            <td>${esc(u.org_name || '-')}</td>
            <td>${esc(u.role_name || '-')}</td>
            <td><span class="tag ${u.status ? 'ok' : 'off'}">${u.status ? '启用' : '停用'}</span></td>
            <td class="muted">${esc(u.created_at)}</td>
            <td style="text-align:right">
              <button class="btn-link" data-edit="${u.id}">编辑</button>
              <button class="btn-link danger" data-del="${u.id}">删除</button>
            </td>
          </tr>`).join('') || '<tr><td colspan="7" class="empty">暂无用户</td></tr>'}
        </tbody>
      </table>
    </div>`;

  const find = (id) => state.users.find((u) => u.id === Number(id));

  $('#addUser').onclick = () => formModal({
    title: '新增用户',
    fields: [
      { name: 'username', label: '登录账号' },
      { name: 'name', label: '姓名' },
      { name: 'password', label: '初始密码', type: 'password', value: '123456' },
      { name: 'org_id', label: '所属部门', type: 'select', options: orgOptions },
      { name: 'role_id', label: '角色', type: 'select', options: roleOptions },
    ],
    onSubmit: async (d) => {
      await api('/api/users', 'POST', { ...d, org_id: d.org_id || null, role_id: d.role_id || null });
      await viewUser(); toast('已新增');
    },
  });

  $('#view').onclick = (e) => {
    const t = e.target;
    if (t.dataset.edit) {
      const u = find(t.dataset.edit);
      formModal({
        title: `编辑用户：${u.username}`,
        fields: [
          { name: 'name', label: '姓名', value: u.name },
          { name: 'org_id', label: '所属部门', type: 'select', value: u.org_id || '', options: orgOptions },
          { name: 'role_id', label: '角色', type: 'select', value: u.role_id || '', options: roleOptions },
          { name: 'status', label: '状态', type: 'select', value: u.status,
            options: [{ value: 1, label: '启用' }, { value: 0, label: '停用' }] },
          { name: 'password', label: '重置密码（留空则不修改）', type: 'password' },
        ],
        onSubmit: async (d) => {
          await api(`/api/users/${u.id}`, 'PUT', { ...d, org_id: d.org_id || null, role_id: d.role_id || null });
          await viewUser(); toast('已保存');
        },
      });
    }
    if (t.dataset.del) {
      if (!confirm('确定删除该用户？')) return;
      api(`/api/users/${t.dataset.del}`, 'DELETE')
        .then(() => { viewUser(); toast('已删除'); })
        .catch((err) => alert(err.message));
    }
  };
}

/* ---------- 视图：角色管理 ---------- */
async function viewRole() {
  state.roles = await api('/api/roles');
  $('#view').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>角色列表</h2>
        <button class="btn btn-primary btn-sm" id="addRole">+ 新增角色</button>
      </div>
      <table>
        <thead><tr><th>角色编码</th><th>角色名称</th><th>说明</th><th>状态</th><th></th></tr></thead>
        <tbody>${state.roles.map((r) => `
          <tr>
            <td><code>${esc(r.code)}</code></td>
            <td>${esc(r.name)}</td>
            <td class="muted">${esc(r.remark || '-')}</td>
            <td><span class="tag ${r.status ? 'ok' : 'off'}">${r.status ? '启用' : '停用'}</span></td>
            <td style="text-align:right">
              <button class="btn-link" data-edit="${r.id}">编辑</button>
              <button class="btn-link danger" data-del="${r.id}">删除</button>
            </td>
          </tr>`).join('') || '<tr><td colspan="5" class="empty">暂无角色</td></tr>'}
        </tbody>
      </table>
      <p class="muted" style="margin:14px 0 0">说明：角色现在只是"标签"。下一步会加上「角色—菜单权限」关联表，让不同角色登录后看到不同的菜单。</p>
    </div>`;

  const find = (id) => state.roles.find((r) => r.id === Number(id));

  $('#addRole').onclick = () => formModal({
    title: '新增角色',
    fields: [
      { name: 'code', label: '角色编码（英文，如 buyer）' },
      { name: 'name', label: '角色名称' },
      { name: 'remark', label: '说明' },
    ],
    onSubmit: async (d) => { await api('/api/roles', 'POST', d); await viewRole(); toast('已新增'); },
  });

  $('#view').onclick = (e) => {
    const t = e.target;
    if (t.dataset.edit) {
      const r = find(t.dataset.edit);
      formModal({
        title: `编辑角色：${r.name}`,
        fields: [
          { name: 'name', label: '角色名称', value: r.name },
          { name: 'remark', label: '说明', value: r.remark || '' },
          { name: 'status', label: '状态', type: 'select', value: r.status,
            options: [{ value: 1, label: '启用' }, { value: 0, label: '停用' }] },
        ],
        onSubmit: async (d) => { await api(`/api/roles/${r.id}`, 'PUT', d); await viewRole(); toast('已保存'); },
      });
    }
    if (t.dataset.del) {
      if (!confirm('确定删除该角色？')) return;
      api(`/api/roles/${t.dataset.del}`, 'DELETE')
        .then(() => { viewRole(); toast('已删除'); })
        .catch((err) => alert(err.message));
    }
  };
}

/* ---------- 视图：物资分类（树形，和部门同理） ---------- */
async function viewCategory() {
  const rows = await api('/api/categories');
  const children = (pid) => rows.filter((o) => o.parent_id === pid);
  const find = (id) => rows.find((o) => o.id === Number(id));

  const renderTree = (pid, level) => children(pid).map((o) => `
    <tr>
      <td>${'　'.repeat(level)}${level > 0 ? '└ ' : ''}<strong>${esc(o.name)}</strong></td>
      <td class="muted">${o.sort}</td>
      <td><span class="tag ${o.status ? 'ok' : 'off'}">${o.status ? '启用' : '停用'}</span></td>
      <td style="text-align:right">
        <button class="btn-link" data-add="${o.id}">+ 子分类</button>
        <button class="btn-link" data-edit="${o.id}">编辑</button>
        <button class="btn-link danger" data-del="${o.id}">删除</button>
      </td>
    </tr>${renderTree(o.id, level + 1)}`).join('');

  $('#view').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>物资分类</h2>
        <button class="btn btn-primary btn-sm" id="addRoot">+ 新增一级分类</button>
      </div>
      <table>
        <thead><tr><th>分类名称</th><th>排序</th><th>状态</th><th></th></tr></thead>
        <tbody>${renderTree(0, 0) || '<tr><td colspan="4" class="empty">暂无分类</td></tr>'}</tbody>
      </table>
      <p class="muted" style="margin:14px 0 0">已被物资使用的分类删不掉 —— 试试删除「办公用品」，因为下面还有子分类。</p>
    </div>`;

  $('#addRoot').onclick = () => formModal({
    title: '新增一级分类',
    fields: [{ name: 'name', label: '分类名称' }, { name: 'sort', label: '排序', value: 0 }],
    onSubmit: async (d) => { await api('/api/categories', 'POST', { parent_id: 0, ...d }); await viewCategory(); toast('已新增'); },
  });

  $('#view').onclick = (e) => {
    const t = e.target;
    if (t.dataset.add) {
      const o = find(t.dataset.add);
      formModal({
        title: `在「${o.name}」下新增子分类`,
        fields: [{ name: 'name', label: '分类名称' }, { name: 'sort', label: '排序', value: 0 }],
        onSubmit: async (d) => { await api('/api/categories', 'POST', { parent_id: o.id, ...d }); await viewCategory(); toast('已新增'); },
      });
    }
    if (t.dataset.edit) {
      const o = find(t.dataset.edit);
      formModal({
        title: '编辑分类',
        fields: [
          { name: 'name', label: '分类名称', value: o.name },
          { name: 'sort', label: '排序', value: o.sort },
          { name: 'status', label: '状态', type: 'select', value: o.status,
            options: [{ value: 1, label: '启用' }, { value: 0, label: '停用' }] },
        ],
        onSubmit: async (d) => { await api(`/api/categories/${o.id}`, 'PUT', d); await viewCategory(); toast('已保存'); },
      });
    }
    if (t.dataset.del) {
      if (!confirm('确定删除该分类？')) return;
      api(`/api/categories/${t.dataset.del}`, 'DELETE')
        .then(() => { viewCategory(); toast('已删除'); })
        .catch((err) => alert(err.message));
    }
  };
}

/* ============================================================
   通用列表页
   物资 / 客商 / 仓库 三个页面的结构完全一样：表格 + 弹窗表单 + 增删改。
   与其把同样的代码抄三遍，不如写一份"配置"来描述它们，由下面的函数统一渲染。
   这就是程序员最常做的一件事：把重复的东西抽出来。
   ============================================================ */
const money = (v) => '¥' + Number(v || 0).toFixed(2);
const statusTag = (v) => `<span class="tag ${v ? 'ok' : 'off'}">${v ? '启用' : '停用'}</span>`;
const pick = (list, labelKey = 'name') => async () =>
  (await api(list)).map((x) => ({ value: x.id, label: x[labelKey] }));
const UNIT_OPTIONS = ['个', '件', '包', '箱', '台', '套', '吨', '千克', '米', '卷', '瓶', '支', '张']
  .map((u) => ({ value: u, label: u }));
const STATUS_OPTIONS = [{ value: 1, label: '启用' }, { value: 0, label: '停用' }];

const CRUD = {
  material: {
    key: 'material',
    title: '物资明细',
    api: '/api/materials',
    searchKeys: ['code', 'name', 'spec'],
    cols: [
      { key: 'code', label: '物资编码' },
      { key: 'name', label: '物资名称' },
      { key: 'spec', label: '规格型号' },
      { key: 'unit', label: '单位' },
      { key: 'category_name', label: '分类' },
      { key: 'brand', label: '品牌' },
      { key: 'safety_stock', label: '安全库存', align: 'right' },
      { key: 'cost_price', label: '参考进价', align: 'right', fmt: money },
      { key: 'sale_price', label: '参考售价', align: 'right', fmt: money },
      { key: 'status', label: '状态', render: (r) => statusTag(r.status) },
      { key: 'remark', label: '备注' },
    ],
    fields: [
      { name: 'code', label: '物资编码（唯一）', placeholder: '如 WZ0006' },
      { name: 'name', label: '物资名称' },
      { name: 'spec', label: '规格型号' },
      { name: 'unit', label: '计量单位', type: 'select', options: UNIT_OPTIONS },
      { name: 'category_id', label: '物资分类', type: 'select', options: pick('/api/categories') },
      { name: 'brand', label: '品牌 / 产地' },
      { name: 'safety_stock', label: '安全库存下限', value: 0 },
      { name: 'cost_price', label: '参考进价', value: 0 },
      { name: 'sale_price', label: '参考售价', value: 0 },
      { name: 'status', label: '状态', type: 'select', options: STATUS_OPTIONS, value: 1 },
      { name: 'remark', label: '备注' },
    ],
  },

  partner: {
    key: 'partner',
    title: '客商列表',
    api: '/api/partners',
    searchKeys: ['code', 'name', 'contact'],
    cols: [
      { key: 'code', label: '客商编码' },
      { key: 'name', label: '客商名称' },
      { key: 'type', label: '类型', render: (r) =>
        `<span class="tag">${r.type == 1 ? '供应商' : r.type == 2 ? '客户' : '供应商+客户'}</span>` },
      { key: 'contact', label: '联系人' },
      { key: 'phone', label: '联系电话' },
      { key: 'address', label: '地址' },
      { key: 'status', label: '状态', render: (r) => statusTag(r.status) },
    ],
    fields: [
      { name: 'code', label: '客商编码（唯一）', placeholder: '如 GYS003 / KH003' },
      { name: 'name', label: '客商名称' },
      { name: 'type', label: '类型', type: 'select', value: 1, options: [
        { value: 1, label: '供应商' }, { value: 2, label: '客户' }, { value: 3, label: '供应商+客户' }] },
      { name: 'contact', label: '联系人' },
      { name: 'phone', label: '联系电话' },
      { name: 'address', label: '地址' },
      { name: 'tax_no', label: '税号' },
      { name: 'status', label: '状态', type: 'select', options: STATUS_OPTIONS, value: 1 },
      { name: 'remark', label: '备注' },
    ],
  },

  warehouse: {
    key: 'warehouse',
    title: '仓库管理',
    api: '/api/warehouses',
    searchKeys: ['code', 'name', 'keeper'],
    cols: [
      { key: 'code', label: '仓库编码' },
      { key: 'name', label: '仓库名称' },
      { key: 'keeper', label: '仓管员' },
      { key: 'address', label: '地址' },
      { key: 'status', label: '状态', render: (r) => statusTag(r.status) },
    ],
    fields: [
      { name: 'code', label: '仓库编码（唯一）', placeholder: '如 CK003' },
      { name: 'name', label: '仓库名称' },
      { name: 'keeper', label: '仓管员' },
      { name: 'address', label: '地址' },
      { name: 'status', label: '状态', type: 'select', options: STATUS_OPTIONS, value: 1 },
      { name: 'remark', label: '备注' },
    ],
  },
};

const kwState = {};

async function crudView(key) {
  const cfg = CRUD[key];
  const rows = await api(cfg.api);
  const kw = (kwState[key] || '').trim().toLowerCase();
  const list = kw
    ? rows.filter((r) => cfg.searchKeys.some((k) => String(r[k] || '').toLowerCase().includes(kw)))
    : rows;

  $('#view').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h2>${cfg.title}<span class="muted">（共 ${rows.length} 条）</span></h2>
        <div style="display:flex;gap:8px;align-items:center">
          <input id="kw" placeholder="搜索编码 / 名称" value="${esc(kwState[key] || '')}" style="width:180px;padding:6px 10px">
          <button class="btn btn-primary btn-sm" id="addBtn">+ 新增</button>
        </div>
      </div>
      <table>
        <thead><tr>${cfg.cols.map((c) =>
          `<th style="text-align:${c.align || 'left'}">${c.label}</th>`).join('')}<th></th></tr></thead>
        <tbody>${list.map((r) => `
          <tr>${cfg.cols.map((c) => {
            const val = c.render ? c.render(r) : c.fmt ? c.fmt(r[c.key]) : esc(r[c.key] ?? '');
            return `<td style="text-align:${c.align || 'left'}">${val}</td>`;
          }).join('')}
            <td style="text-align:right;white-space:nowrap">
              <button class="btn-link" data-edit="${r.id}">编辑</button>
              <button class="btn-link danger" data-del="${r.id}">删除</button>
            </td>
          </tr>`).join('') || `<tr><td colspan="${cfg.cols.length + 1}" class="empty">没有匹配的数据</td></tr>`}
        </tbody>
      </table>
    </div>`;

  const openForm = async (row) => {
    const fields = await Promise.all(cfg.fields.map(async (f) => {
      let options = f.options;
      if (typeof options === 'function') options = await options();
      return {
        name: f.name,
        label: f.label,
        type: f.type || 'text',
        options,
        value: row ? (row[f.name] ?? '') : (f.value ?? ''),
      };
    }));
    formModal({
      title: row ? `编辑：${row.name}` : `新增${cfg.title}`,
      fields,
      onSubmit: async (d) => {
        if (row) await api(`${cfg.api}/${row.id}`, 'PUT', d);
        else await api(cfg.api, 'POST', d);
        await crudView(key);
        toast(row ? '已保存' : '已新增');
      },
    });
  };

  $('#addBtn').onclick = () => openForm(null);
  const kwInput = $('#kw');
  kwInput.onkeydown = (e) => { if (e.key === 'Enter') { kwState[key] = kwInput.value; crudView(key); } };

  $('#view').onclick = (e) => {
    const t = e.target;
    if (t.dataset.edit) openForm(rows.find((r) => r.id === Number(t.dataset.edit)));
    if (t.dataset.del) {
      if (!confirm('确定删除这条数据？')) return;
      api(`${cfg.api}/${t.dataset.del}`, 'DELETE')
        .then(() => { crudView(key); toast('已删除'); })
        .catch((err) => alert(err.message));
    }
  };
}

/* ---------- 路由与启动 ---------- */
const routes = {
  dashboard: { title: '管理看板', fn: viewDashboard },
  org: { title: '组织管理', fn: viewOrg },
  user: { title: '用户管理', fn: viewUser },
  role: { title: '角色管理', fn: viewRole },
  category: { title: '物资分类', fn: viewCategory },
  material: { title: '物资明细', fn: () => crudView('material') },
  partner: { title: '客商列表', fn: () => crudView('partner') },
  warehouse: { title: '仓库管理', fn: () => crudView('warehouse') },
};

function go(name) {
  const r = routes[name] || routes.dashboard;
  document.querySelectorAll('.nav-item').forEach((el) =>
    el.classList.toggle('active', el.dataset.view === name));
  $('#crumb').textContent = r.title;
  $('#view').innerHTML = '<p class="muted">加载中…</p>';
  r.fn().catch((err) => { $('#view').innerHTML = `<div class="card"><p class="err">${esc(err.message)}</p></div>`; });
}

document.addEventListener('click', (e) => {
  const item = e.target.closest('.nav-item');
  if (item && !item.classList.contains('disabled')) go(item.dataset.view);
});

$('#logout').onclick = async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/login.html'; };

(async function boot() {
  try {
    me = await api('/api/me');
  } catch (e) { return; } // api() 内部已跳转登录页
  $('#who').textContent = `${me.name}（${me.role_name || '未分配角色'} · ${me.org_name || '未分配部门'}）`;
  go('dashboard');
})();
