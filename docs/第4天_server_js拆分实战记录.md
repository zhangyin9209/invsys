# server.js 拆分实战记录（2026-11-30）

> 把 1141 行的单体 `server.js` 拆成「瘦入口 + 14 个模块」，功能零回退。
> 本文记录**六刀全过程、踩过的坑、可直接复用的验证命令**，供以后查找。

---

## 快速索引

| 我想找什么 | 跳到 |
|---|---|
| 拆了哪些模块、最终结构 | [二、拆分总览](#二拆分总览六刀时间线) |
| 某个报错什么意思 | [四、踩坑记录](#四踩坑记录按类型分类) |
| 孤儿 require 怎么查 | [5.4 查孤儿 require](#54-查孤儿-require最重要的一条) |
| 接口验证命令 | [5.2 基线回归](#52-基线回归每刀必跑) |
| 拆模块的固定套路 | [六、拆模块五步法](#六拆模块五步法可复制套路) |
| 入库流水 bug 怎么修的 | [七、入库流水修复](#七入库流水修复已闭环) |
| 测试全绿却仍有 bug | [4.5 测试覆盖盲区](#45-测试覆盖盲区) |

---

## 一、背景与目标

- 起点：单体 `server.js` **1141 行**，所有接口、函数、骨架挤在一个文件，改一处怕碰坏别处。
- 终点：`server.js` **61 行**，只剩 require / app 实例 / 挂载行 / 兜底 / listen。
- 环境：端口 3000；登录 `admin / 123456`；cookie 存 `cookies.txt`（sid 是内存会话）。
- 安全网：项目**无 git**，动手前备份 `server.js.bak-before-split-20261130-100442`，并探测拆分前 7 个接口全 200 作为基线。
- 教学方式：思路先行 + 分步给码，用户自己在 IDEA 敲，AI 验收。

---

## 二、拆分总览（六刀时间线）

| 刀次 | 模块 | 涉及文件 | server.js 行数 | 本刀新知识点 |
|---|---|---|---|---|
| 第 1 刀 | 会话地基 | `middleware/auth.js` | 1141 → 1121 | require 缓存保证 sessions 单例；重启必重登 |
| 第 2 刀 | 客商示范 | `routes/partners.js` | 1121 → 1077 | Router 路径砍前缀；require 与 app.use 必须成对 |
| 第 3 刀 | 基础数据 ×7 | `routes/{warehouses,orgs,roles,users,categories,materials,partners}.js` | 1077 → 848 | IDEA 批量替换只认字符串不懂语义 |
| 第 4 刀 | 共享单号 | `utils/seq.js` | 848 → 838 | 判断函数是否该抽看调用方数量；双模块验证 |
| 第 5 刀 | 三块硬骨头 | `routes/{contracts,inputs,outputs}.js` | 838 → 221 | 私有函数连窝端；删多段从后往前；模块夹别人的孩子要分家 |
| 第 6 刀 | 纯查询 + 登录 | `routes/misc.js`、`routes/auth.js` | 221 → 61 | 模块只搬接口不搬骨架；入口路由 vs 受保护路由 |

**最终架构：**

```
server.js  (61 行，瘦入口)
├── middleware/auth.js   会话地基（sessions / parseCookies / auth）
├── utils/seq.js         单号生成器（nextBillNo，入库出库共用）
└── routes/
    ├── partners.js  warehouses.js  orgs.js  roles.js  users.js
    ├── categories.js  materials.js           ← 基础数据（纯 CRUD）
    ├── contracts.js  inputs.js  outputs.js    ← 业务单据（含私有函数）
    ├── misc.js      (stocks / reports/monthly / dashboard)
    └── auth.js      (login / logout / me)
```

---

## 三、验收结果

| 检查项 | 结果 |
|---|---|
| 语法检查 `npm run check` | 通过 |
| 启动 `npm start` | `✅ 系统已启动` |
| 登录 `POST /api/login` | `{"ok":true}` |
| 7 接口基线 | 全 200 |
| 完结/恢复边界 | T1 `09:53:50` → resume → finish → T2 `20:23:52`，时间戳二次刷新 |
| 出库脚本 `m4_void_output_test.js` | 修复后 **23 项通过 / 0 失败**（修复前 22/1，见第七节） |
| 入库作废专项 | 通过（新增→作废→流水一正一负抵消） |
| 全库对账 | `diff_qty` / `diff_amt` 全 0 |
| 孤儿命令全库复查 | 零输出 |

---

## 四、踩坑记录（按类型分类）

### 4.1 接线类（最高频）

**坑 1：require 与 app.use 只接一头**

- 只 require 不挂载 → 接口静默 **404**（最难查，因为不报错）
- 只挂载不 require → 启动直接崩 `ReferenceError: xxxRouter is not defined`
- 两者是镜像坑，今天各踩一次。铁律：**每加一个 `app.use('/api/xxx', xxxRouter)`，顶部必须有一行对应的 require**。

**坑 2：接线行贴进了模块文件**

- 把 `const authRouter = require('./routes/auth')` 误贴进 `routes/auth.js` 第 7 行
- 启动报 `Cannot find module './routes/auth'`
- 原因：该文件在 `routes/` 里，`./routes/auth` 被解析成 `routes/routes/auth.js`（不存在），且变成自己引用自己
- 修复：删掉那一行。**接线行属于主文件，不属于模块**。

**坑 3：把骨架搬进了模块**

- 复制 misc.js 时把 `router.listen(PORT)` 和兜底 `app.use((err,...))` 一起复制进去，同时从主文件删掉
- 启动崩 `PORT is not defined`；就算修好也没人监听 3000 端口
- 铁律：**模块只搬接口，不搬骨架**。`app` 实例、`app.listen`、兜底错误处理、`app.use` 挂载永远钉在主文件。
- 附带知识点：`app` 能 `listen`（开门营业），`router` 不能（只能摆货 get/post/use）。

### 4.2 验证类

**坑 4：`npm run check` 只查语法**

- "require 了但没用"、"未定义的变量"、"require 路径找不到" 都不是语法错误，check 一律通过
- 原始 server.js 本来就没语法错，所以哪怕一行没改 check 也过
- 铁律：**check 过了不算数，必须重启 + 跑接口验证**。

**坑 5：重启必重新登录**

- sid 是内存里的 `new Map()`，重启即清空，`cookies.txt` 里的旧 sid 失效
- 表现：所有接口 401，`{"error":"未登录或登录已过期,请登录后重试"}`
- 修复：重新执行登录 curl。今天亲手验证了 3 次。

**坑 6：bash 卡在 `>` 续行符**

- 多行 for 循环粘贴时断行，bash 认为命令没输完，后面敲什么都不执行
- 脱困：按 `Ctrl + C`
- 预防：验证命令写成一行。

### 4.3 代码操作类

**坑 7：行号过时**

- 报了拆 contracts 之前的旧行号（`voidInputTx` 实际 276 非 404）
- 原因：删掉前面的段落后行号往前串
- 铁律：**每次报行号前先读当前文件核对**。

**坑 8：删多段 / 切多段从后往前**

- 删掉前面的行后，后面的行号会变，按旧行号删会删错
- 铁律：**从后往前删，行号才不变**。

**坑 9：孤儿清理的滞后性（最惨痛）**

- 用孤儿命令查出 `crypto`/`checkPassword`/`sessions`/`parseCookies` 时它们还不是孤儿，因为 login 还在用
- 用户在没拆走 login 时就清了它们 → login 一调用就 `xxx is not defined`
- 连 `const sid = crypto.randomBytes(16)...` 那行一起被删，第 37 行直接用未定义的 `sid`
- 铁律：**每拆一刀跑一次孤儿命令，谁变成孤儿就清谁**。拆完再清，时机才对。

**坑 10：删代码前先问"还有谁在用"**

- `nextBillNo` 被入库 + 出库共用，出库没搬走前，它的 require 不能删
- 工程铁律，拆共享函数时尤其重要。

### 4.4 工具与语法类

**坑 11：curl 查询与新增写法不对称**

- curl 默认 GET，查询不用写 `-X GET`；`-d` 会自动把方法变 POST
- `-X GET` + `-d` 会发一个"带 body 的 GET"，Express 的 `req.query` 读不到 body 里的参数
- 查询带参要拼到 URL：`curl "http://localhost:3000/api/x?page=1&page_size=5"`，URL 加引号（`&` 是 bash 后台符）。

**坑 12：中文全角括号**

- `console.log('明细 ('+（o.list||[]).length+' 行)')` 用了全角 `（`，JS 直接语法错
- 字符串内容可以是中文，但括号、引号、分号等语法符号必须 ASCII 半角。

**坑 13：批量替换的 delete 路径**

- IDEA `Ctrl+R`（当前文件）/ `Ctrl+Shift+R`（全局），Replace All = `Ctrl+Alt+Enter`
- 替换只认字符串不懂语义：把 `router.delete('/api/:id')` 全局替换成 `/:id` 前要确认别的文件没有本该是 `/api/:id` 的地方
- `router` 里的路径要砍掉公共前缀：`/api/partners/:id` → `/:id`。

### 4.5 测试覆盖盲区

**坑 14：脚本 23 项全绿，入库作废却是坏的（最隐蔽）**

- 修入库流水时把 `voidInputTx` 签名从两参数改成三参数 `(inputId, head, rows)`，但**漏改了调用处** `voidInputTx(id, rows)`
- 后果：作废入库单时 `rows` 收到 `undefined`，循环抛错、事务回滚、接口 500——功能彻底坏
- 但 `m4_void_output_test.js` 测的是**出库作废**，完全碰不到入库作废，所以 23 项依旧全绿
- 铁律：**测试全绿只能证明"测到的都对了"，不能证明"没测的也对"**。改函数签名时，所有调用点都要 grep 一遍跟着改。
- 这次是靠"核对代码落地"人工发现的，不是靠测试——所以人工 review 仍是必要补充。

---

## 五、验证命令速查（可直接复制）

### 5.1 语法检查

```bash
npm run check
```

预期无输出。**注意只查语法**。

### 5.2 基线回归（每刀必跑）

写成一行，避免卡 `>`：

```bash
for ep in /api/me /api/contracts/7 /api/inputs /api/outputs /api/stocks /api/reports/monthly /api/dashboard; do echo "$(curl -s -o /dev/null -w '%{http_code}' -b cookies.txt http://localhost:3000$ep)  $ep"; done
```

预期 7 个全 `200`。

### 5.3 专项验证（证明新模块在干活）

带 cookie 200（证明挂载成功）+ 不带 cookie 401（证明 auth 生效）：

```bash
echo "带cookie: $(curl -s -o /dev/null -w '%{http_code}' -b cookies.txt http://localhost:3000/api/xxx)" && curl -s http://localhost:3000/api/xxx
```

登录（重启后必做）：

```bash
curl -s -c cookies.txt -X POST http://localhost:3000/api/login -H "Content-Type: application/json" -d '{"username":"admin","password":"123456"}'
```

完结/恢复边界（第 7 条）：

```bash
curl -s -b cookies.txt http://localhost:3000/api/contracts/7 | grep -o '"finished_at":"[^"]*"'
curl -s -b cookies.txt -X PUT http://localhost:3000/api/contracts/7/resume
sleep 2
curl -s -b cookies.txt -X PUT http://localhost:3000/api/contracts/7/finish
curl -s -b cookies.txt http://localhost:3000/api/contracts/7 | grep -o '"finished_at":"[^"]*"'
```

预期：第二次 `finished_at` > 第一次。`sleep 2` 是因为 `datetime('now')` 精度只到秒。

### 5.4 查孤儿 require（最重要的一条）

原理：抠出每个 require 等号左边的符号，数它在文件里出现几次。只出现 1 次 = 只有定义没有使用 = 孤儿。

```bash
for f in server.js routes/*.js middleware/*.js utils/*.js; do echo "===== $f ====="; grep "require(" "$f" | while IFS= read -r line; do lhs="${line%%=*}"; lhs="${lhs#*const }"; lhs="${lhs//\{/ }"; lhs="${lhs//\}/ }"; lhs="${lhs//,/ }"; for sym in $lhs; do [ -z "$sym" ] && continue; n=$(grep -ow "$sym" "$f" | wc -l); if [ "$n" -le 1 ]; then echo "  孤儿 $sym (仅 $n 处)"; fi; done; done; done
```

关键点：

- `${lhs//,/ }` 处理解构里的逗号，否则 `db,` 会被当成符号误报
- `grep -ow` 全词匹配，避免 `db` 误匹配到 `params`
- **有滞后性**：每拆一刀跑一次，拆完再清，别提前清活 require。

### 5.5 查残留（验证删干净没有）

```bash
grep -n "/api/xxx" server.js
```

拆完后预期只剩 require 和 app.use 两行（或零行，如果路径完全搬走）。

### 5.6 查骨架完整（防止误删）

```bash
grep -n "const app = express\|app.listen\|app.use((err\|express.static\|express.json" server.js
```

预期 4 样齐全。

---

## 六、拆模块五步法（可复制套路）

1. **建文件**：`routes/xxx.js`，开头三件套（`express.Router()`、`require('../db')`、`require('../middleware/auth')`），路径砍掉公共前缀，结尾 `module.exports = router`。
2. **接线**：server.js 加 `require` + 原段换成一行 `app.use('/api/xxx', xxxRouter)`。**这两个必须成对**。
3. **`npm run check`**：只保证语法。
4. **重启 + 重新登录**：内存会话必失效。
5. **验证**：基线回归 + 专项（带/不带 cookie 各证明一件事）。

补充铁律：

- 模块只搬接口，不搬骨架。
- 删多段从后往前删。
- 每次报行号前先读当前文件。
- 每拆一刀跑一次孤儿命令，拆完再清。

---

## 七、入库流水修复（已闭环）

### 7.1 问题发现

- 现象：出库脚本 `m4_void_output_test.js` 第 5 步"全库对账"失败，余额比流水多 1 件 / 800 元。
- 根因：入库事务 `createInputTx` 和作废事务 `voidInputTx` 只更新 `t_stock`，**没有写 `t_stock_log`**。
- 证据：库里 3 条 `input` 流水都是 11-18 老单（biz_id 1/2/3），今天 16:03 造的入库单 `RK202611300004` 没有流水；`t_stock.updated_at` 却是那张单的时间。
- 定性：业务 bug，不是拆分引入。早期版本写过流水（那 3 条就是证据），后来某次改动弄丢了。
- 教学价值：测试全绿 ≠ 数据正确。拆分验证看"功能有没有搬坏"，对账脚本看"业务逻辑对不对"。

### 7.2 需求转化：把"入库要写流水"拆成字段映射

模糊需求翻译成 10 个字段从哪取值，答案就藏在出库样板里（方向相反）：

| 字段 | 入库新增 | 入库作废 | 说明 |
|---|---|---|---|
| direction | `+1` | `-1` | 对账公式 `SUM(direction × qty)`，加库存记正、冲销记负 |
| qty | `num` | `r.num` | 明细数量 |
| amount | `amount`（入库金额） | `r.amount` | 服务端算的金额 |
| biz_type | `'input'` | `'input'` | 业务类型 |
| biz_id | `inputId` | `inputId` | 入库单 id |
| biz_detail_id | `r.lastInsertRowid` | `r.id` | 明细 id，建立流水↔明细对应 |
| biz_date | `body.arrival_time` | `head.arrival_time` | 单据日期 |
| created_by | `username` | `head.created_by` | 制单人 |

> 方向填反，对账会差两倍；`biz_id` 填错，将来查"这张单的流水"查不到。这就是需求转化——把自然语言拆成字段级映射。

### 7.3 三处代码改动（routes/inputs.js）

1. **第 158 行**：顶层加 `insLog` prepare（一次编译反复用，和出库一样）。
2. **第 192 行**：`createInputTx` 循环里 `insDetail.run` 改用 `const r =` 接住返回值，紧跟一行 `insLog.run(..., +1, ..., r.lastInsertRowid, ...)`。
3. **第 212、219 行**：`voidInputTx` 签名加 `head` 参数（作废流水要填单据日期和制单人），循环里加 `insLog.run(..., -1, ..., head.arrival_time, head.created_by)`。
4. **第 232 行**：调用处同步改成 `voidInputTx(id, head, rows)` ← **这处漏改就是坑 14**。

### 7.4 历史污染清理

补一条流水（不是作废那张单）：

```sql
INSERT INTO t_stock_log (warehouse_id,material_id,direction,qty,amount,biz_type,biz_id,biz_detail_id,biz_date,created_by)
VALUES (1,1,1,1,800,'input',4,4,'2026-11-30','admin');
```

**为什么补账不作废**：货真收了，库存那 1 件是对的，只是流水没记。补流水是补账，作废是退货——**账要平，货不能退**。

### 7.5 验证结果

| 验证项 | 结果 |
|---|---|
| 出库脚本（原失败项） | 23 项通过 / 0 失败（修复前 22/1） |
| 入库作废专项 | 新增 id=5 → 作废 `{"ok":true}`（修复前必 500）→ 流水一正一负两条（id=19 `+1` / id=20 `-1`，同 biz_id=5、800 元）→ 净影响 0 |
| 全库对账 | `diff_qty` / `diff_amt` 全 0 |

> 复盘：这次又是"重启必重登"的现场——第一次入库返回 401，重新登录后成功。同一个知识点今天验证了三次。

---

_记录人：AI 协作者 · 2026-11-30_
