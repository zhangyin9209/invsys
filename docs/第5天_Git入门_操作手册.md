# Git 入门操作手册（2026-11-30）

> 目标：给 invsys 装上 Git，把今天拆完的干净状态存成**第一个 commit**（从此有后悔药），并亲手演示一次"改坏了 → 定位 → 回滚"。  
> 形式：完整步骤 + 解释，照着敲即可。环境：Windows + Git Bash，git 版本 2.55.0（已装）。

---

## 快速索引

| 我想找什么          | 跳到                           |
| -------------- | ---------------------------- |
| 为什么现在学 Git     | [一、需求盘点](#一需求盘点为什么是现在)       |
| 哪些文件该进仓库、哪些该忽略 | [二、文件取舍决策](#二文件取舍决策动手前先想清楚)  |
| 完整操作步骤         | [三、分步实现](#三分步实现)             |
| 后悔药怎么演示        | [3.6 回滚演示](#36-后悔药演示本手册的重头戏) |
| 常用命令           | [四、命令速查](#四命令速查表)            |
| 出错怎么办          | [六、卡住怎么办](#六卡住怎么办)           |

---

## 一、需求盘点（为什么是现在）

今天拆分时踩了两次误删：

1. 清孤儿 require 时，把 login 还在用的 `crypto` / `db` / `checkPassword` 删了 → 靠 grep 人工核对才抓到。
2. 入库作废的 `voidInputTx(id,head,rows)` 调用处漏改参数 → 出库的 23 项脚本测不到，靠人工读代码才发现。

两次都是"改坏了靠肉眼找、靠 cp 备份文件回滚"。**如果有 Git，一条 `git diff` 就能看到改了什么，一条 `git checkout` 就能秒回滚**——这就是今天最大的痛点，趁热学最合适。

**这一次要达成的小目标（不贪多）：**

- [ ] 装上 Git，把干净状态存成第一个 commit（从今往后有后悔药）
- [ ] 完善 `.gitignore`，把备份文件、`cookies.txt`、`.idea/` 挡在仓库外
- [ ] 亲手演示"改坏 → `git diff` 定位 → `git checkout` 回滚"

---

## 二、文件取舍决策（动手前先想清楚）

Git 仓库不是"把所有文件塞进去"，而是**只存源码和图纸，不存运行产生的数据和隐私**。先看项目现状（真实文件）：

| 类别     | 文件                                                                   | 进仓库？ | 理由                        |
| ------ | -------------------------------------------------------------------- | ---- | ------------------------- |
| 源码     | `server.js`、`db.js`、`middleware/`、`routes/`、`utils/`                 | ✅ 进  | 这就是要版本控制的核心资产             |
| 图纸     | `sql/001_init.sql`                                                   | ✅ 进  | 表结构定义，必须追踪                |
| 配置     | `package.json`、`package-lock.json`、`README.md`、`启动系统.bat`            | ✅ 进  | 别人拿到能装能跑                  |
| 文档     | `docs/`                                                              | ✅ 进  | 实战记录、需求材料，正是中台资产          |
| 练习脚本   | `playground/`                                                        | ✅ 进  | 测试脚本，求职作品集的一部分            |
| 前端     | `public/`                                                            | ✅ 进  | 页面源码                      |
| 依赖     | `node_modules/`                                                      | ❌ 忽略 | 能用 `npm install` 重装，体积巨大  |
| 运行数据   | `data.db`、`data.db-shm`、`data.db-wal`                                | ❌ 忽略 | 运行产生的库，不是源码；结构由 `sql/` 保证 |
| 备份垃圾   | `server.js.bak-*`、`data.db.bak*`、`data.db-shm.bak`、`data.db-wal.bak` | ❌ 忽略 | 今天拆分时的临时备份，6 个文件          |
| 会话隐私   | `cookies.txt`                                                        | ❌ 忽略 | 含登录 sid，泄露等于把钥匙交出去        |
| IDE 配置 | `.idea/`                                                             | ❌ 忽略 | 个人编辑器设置，与他人无关             |

**一句判断口诀**：能不能用命令重新生成/重装？能 → 忽略；是手写的源码/图纸/文档 → 进仓库。隐私和垃圾永远不进。

---

## 三、分步实现

### 3.0 前置：配置身份（本项目没配过，必须先做）

Git 每次 commit 要记录"谁改的"。你的环境全局没配 `user.name` 和 `user.email`，不配的话第一次 commit 直接报错。

```bash
git config --global user.name "你的名字"
git config --global user.email "你的邮箱@example.com"
```

**为什么用 `--global`**：配一次，这台机器所有仓库通用。如果只想在这个项目用，把 `--global` 换成 `--local`（要先 `git init` 之后才能用）。

验证配好了：

```bash
git config --global user.name
git config --global user.email
```

预期：输出你刚填的名字和邮箱。

> 邮箱不用是真的，但建议用一个固定的，将来 push 到 GitHub 时能对应上账号。

---

### 3.1 初始化仓库（git init）

```bash
cd "C:\Users\10061\WorkBuddy\Claw\invsys"
git init
```

预期：看到 `Initialized empty Git repository in .../.git/`。

**`git init` 做了什么**：在当前目录建一个隐藏的 `.git/` 文件夹，Git 的所有"记忆"（历史、版本、暂存）都放在这里。**不要手动删它，也不要把它加进仓库。**

验证：

```bash
ls -a | grep .git
```

应看到 `.git`。

---

### 3.2 完善 .gitignore（关键顺序：先忽略，再 add）

现有 `.gitignore` 只有 4 行（`node_modules/`、`data.db` 三件套）。我们用 IDEA 打开它，补全成下面这样（整段替换）：

```gitignore
node_modules/
data.db
data.db-shm
data.db-wal

# 备份垃圾（拆分/改库时的临时备份）
*.bak
*.bak-*

# 会话隐私（含登录 sid，绝不能进仓库）
cookies.txt

# IDE 个人配置
.idea/
```

**逐行解释新增部分**：

- `*.bak` —— 匹配所有以 `.bak` 结尾的文件（`data.db.bak`、`data.db-shm.bak`、`data.db-wal.bak`）。
- `*.bak-*` —— 匹配 `server.js.bak-before-split-20261130-100442`、`data.db.bak-20261117`、`data.db.bak-m4seed-20261118` 这种带后缀的。
- `cookies.txt` —— 精确匹配这一个文件。
- `.idea/` —— 末尾斜杠表示"目录"，忽略整个文件夹。

**为什么必须先做这步再 add**：Git 只按 `.gitignore` 决定 add 哪些文件。如果先 `git add .` 再写 ignore，垃圾就已经被暂存了，得用 `git rm --cached` 再撤出来，多绕一圈。**顺序：改 ignore → 再 add。**

---

### 3.3 第一次提交（存下今天的干净状态）

先看 Git 打算追踪哪些文件（`-n` 是 dry-run 预演，不真的 add）：

```bash
git add -n .
```

**认真看这个列表**：应该是源码、图纸、文档、配置、脚本、前端；**不应该出现**任何 `.bak`、`cookies.txt`、`.idea/`、`.db`、`node_modules/`。如果出现了，说明上一行的 `.gitignore` 没写对，回去改。

确认列表干净后，正式暂存并提交：

```bash
git add .
git commit -m "chore: 初始化仓库，server.js 拆分后干净状态"
```

**预期输出**：一串 `[main (root-commit) xxxxx] chore: ...` 加一堆 `create mode 100644 ...` 文件列表。

**`-m` 后面是提交说明**：写"这次改了什么"，将来 `git log` 翻历史时靠它找版本。第一行 commit 常用 `chore:`（杂务）或 `init:` 开头。

> `git add .` = 把所有变动放进"暂存区"（待提交清单）；`git commit` = 把暂存区正式拍成一张"快照"，存入历史。add 和 commit 是两步——这是 Git 和"直接保存"最大的不同。

---

### 3.4 查看历史（确认快照存好了）

```bash
git log --oneline
```

预期：一行，类似 `a1b2c3d chore: 初始化仓库...`。看到它，说明第一个 commit 成功——**从此你有后悔药了**。

再验证工作区是干净的（没有未提交的改动）：

```bash
git status
```

预期：`nothing to commit, working tree clean`。

---

### 3.5 理解三个区域（后面所有操作都建立在这个模型上）

```
   工作区              暂存区              仓库（历史）
  (你改的文件)  --add-->  (待提交)  --commit-->  (一个个 commit)
       ^                                            |
       |____________ checkout / restore 回滚 ________|
```

- **工作区**：IDEA 里你正在编辑的文件。
- **暂存区**：`git add` 后的"待提交清单"。
- **仓库**：`git commit` 后的历史快照，最安全。

`git diff` 看的是"工作区 vs 暂存区/仓库"的差异——这就是它能当"照妖镜"的原因。

---

### 3.6 后悔药演示（本手册的重头戏）

用今天修过的那个真实 bug 当素材：**故意把入库作废的三参数调用改回两参数**（就是之前导致 500 的那个 bug），然后用 Git 定位并回滚。

**第 1 步：故意改坏**

用 IDEA 打开 `routes/inputs.js`，找到第 **232 行**：

```js
voidInputTx(id,head,rows);
```

把它改成（故意删掉 `head`）：

```js
voidInputTx(id,rows);
```

保存。现在工作区里藏着一个 bug（和今天修之前一模一样）。

**第 2 步：用 git diff 定位**

```bash
git diff routes/inputs.js
```

预期看到类似：

```
-        voidInputTx(id,head,rows);
+        voidInputTx(id,rows);
```

`-` 是原来（commit 里的正确版本），`+` 是你刚改的（坏版本）。**一眼看出改了哪一行、改成什么样**——这就是 `git diff` 的价值，比肉眼回想强一百倍。

> 小知识：如果已经 `git add` 了，普通 `git diff` 就看不到了，要加 `--staged` 参数（`git diff --staged`）。现在还没 add，所以直接看就行。

**第 3 步：回滚（丢弃工作区改动，恢复成 commit 里的版本）**

```bash
git checkout -- routes/inputs.js
```

预期：无输出（成功）。再验证一下：

```bash
grep -n "voidInputTx(id" routes/inputs.js
```

预期：`voidInputTx(id,head,rows);` —— **坏改动被抹掉，恢复成正确的三参数版本**。

**第 4 步：确认工作区干净**

```bash
git status
```

预期：`working tree clean`。

> 新版 Git（2.55）也支持 `git restore routes/inputs.js`，效果和 `git checkout --` 一样，语义更清楚（restore=恢复）。两个都会，看到别人用哪种都能懂。

**这次演示证明了什么**：从今往后，任何"改坏了"都不用再翻备份文件——`git diff` 看差异，`git checkout --` 一键回滚。**今天两次误删如果有 Git，就是两条命令的事。**

---

## 四、命令速查表

| 目的     | 命令                                    | 记忆点                 |
| ------ | ------------------------------------- | ------------------- |
| 看状态    | `git status`                          | 最高频，随时敲             |
| 看差异    | `git diff [文件]`                       | 照妖镜，改了什么一目了然        |
| 暂存     | `git add .` / `git add 文件名`           | 放进待提交清单             |
| 提交     | `git commit -m "说明"`                  | 拍快照存历史              |
| 看历史    | `git log --oneline`                   | 一行一个 commit         |
| 回滚工作区  | `git checkout -- 文件名`                 | 丢弃未提交的改动（危险：改了就找不回） |
| 预演 add | `git add -n .`                        | 先看会 add 什么，不真的加     |
| 配身份    | `git config --global user.name/email` | 新机器第一件事             |

---

## 五、自测清单

- [ ] `git config --global user.name/email` 能输出配好的值
- [ ] `git init` 后 `.git/` 目录存在
- [ ] `.gitignore` 补全了 `*.bak`、`*.bak-*`、`cookies.txt`、`.idea/`
- [ ] `git add -n .` 列表里没有 `.bak`、`cookies.txt`、`.idea`、`.db`、`node_modules`
- [ ] 第一个 commit 成功，`git log --oneline` 能看到
- [ ] `git status` 显示 `working tree clean`
- [ ] 回滚演示：故意改坏 → `git diff` 看到差异 → `git checkout --` 恢复正确代码
- [ ] `git status` 再次 clean

---

## 六、卡住怎么办

- **commit 报 `Author identity unknown`**：3.0 的身份没配，回去配 `user.name` / `user.email`。
- **`git add -n .` 里出现 `.bak` 或 `cookies.txt`**：`.gitignore` 没写对，检查通配符是不是漏了 `*.bak-*` 这种带后缀的。
- **`git diff` 什么都不显示**：要么文件没改动，要么你已经 `git add` 过了（这时用 `git diff --staged`）。
- **`git checkout --` 后改动没恢复**：文件名写错了（要在 invsys 目录下用相对路径 `routes/inputs.js`），或改动已经被 commit 了（那就得用 `git reset`，本次不涉及）。
- **中文文件名/路径乱码**：Git Bash 里正常，别在 Windows cmd 里跑这些命令。
- **`fatal: not a git repository`**：当前目录不对，先 `cd "C:\Users\10061\WorkBuddy\Claw\invsys"`。

---

## 七、这一步之后

装上 Git 后，今天所有"靠 cp 备份、靠 grep 人工核对"的动作都有了更优雅的替代品：

- 拆代码前先 `git commit` 存一个干净点 → 改坏了 `git checkout` 秒回滚
- 每次改动后 `git diff` → 看清自己到底动了哪里（比 check 只查语法强得多）
- 将来 push 到 GitHub/Gitee → 就是求职作品集（阶段 8）

下一刀可以推进 Git 远程（建仓库 + push），或者直接开阶段 6 的 AI 应用交付（DeepSeek + Dify）。

---

*记录人：AI 协作者 · 2026-11-30*
