# Git 入门实战记录（2026-12-01）

> 从"电脑里其实没装 Git"开始，亲手走完：官网镜像下载 → 安装选对 PATH → 配身份 → init → .gitignore → 首个 commit → 改坏→diff定位→回滚。  
> 本文记录**真实踩的 11 个坑、可复用的命令、Git 三区域模型**，供以后查找和求职复盘。



---

## 快速索引

| 我想找什么                   | 跳到                                         |
| ----------------------- | ------------------------------------------ |
| 最终做成了什么                 | [三、验收结果](#三验收结果)                           |
| cmd 找不到 git / PATH 问题   | [4.1 安装与 PATH](#41-安装与-path)               |
| 官网下载慢                   | [4.1 坑 2](#坑-2官网下载慢)                       |
| 粘贴命令出现 `^[[200~` 乱码     | [4.2 坑 5](#坑-5粘贴命令出现-200-乱码)               |
| 筛查命令误报 db.js            | [4.3 坑 7](#坑-7筛查命令误报-dbjs)                 |
| 中文文件名显示成 `\346\227\245` | [4.3 坑 9](#坑-9中文文件名显示成八进制转义)               |
| LF / CRLF warning 要不要管  | [4.3 坑 8](#坑-8lf-will-be-replaced-by-crlf) |
| 后悔药三步流程                 | [六、后悔药标准流程](#六后悔药标准流程可复制套路)                |
| git 常用命令速查              | [五、命令速查](#五命令速查可直接复制)                      |

---

## 一、背景与目标

- 起点：拆分 server.js 时两次误删，靠"肉眼找 + cp 备份文件回滚"，痛点是**没有后悔药**。
- 转折点：一次检查发现——**系统里其实根本没装 Git**（cmd 里 `git --version` 报"不是内部命令"，设置里搜不到 Git 应用）。之前查到的 `2.55.0` 是 WorkBuddy 自带 Bash 环境里的，不是 Windows 系统装的。
- 目标：给 invsys 装上 Git，把拆分后的干净状态存成第一个 commit，亲手演示"改坏 → 定位 → 回滚"。
- 环境：Win11；最终装 `git version 2.56.1.windows.2`；终端用的是 **UCRT64**（MSYS2 环境，不是标准 Git Bash，但 git 命令照用）。
- 教学方式：思路先行 + 分步给码，用户自己敲，AI 验收。

---

## 二、完整流程时间线

| 步骤 | 动作                                  | 关键结果                                        |
| -- | ----------------------------------- | ------------------------------------------- |
| 1  | 查是否装 Git                            | cmd 找不到 / Git Bash 能查到 → 判定系统没装，PATH 也没配    |
| 2  | 官网下载慢 → 换清华镜像                       | 秒下                                          |
| 3  | 安装，PATH 那页选中间项                      | cmd 也能用 git 了                               |
| 4  | 配身份（global）                         | `zzyy` / `1006141803@qq.com`                |
| 5  | `git init`                          | 建出 `.git/`，分支名 `master`                     |
| 6  | 补全 `.gitignore`                     | 挡住备份 / cookies / .idea / .db / node_modules |
| 7  | `git add -n .` 预演                   | 清单干净（只有 `db.js` 一处误报）                       |
| 8  | `git add .` + 首个 commit             | `20151ec`，196 files changed                 |
| 9  | `git log` / `git status`            | 历史有 1 行；working tree clean                  |
| 10 | 改坏 → `git diff` → `git checkout --` | 三参数恢复，工作区再次 clean                           |

---

## 三、验收结果

| 检查项                           | 结果                                                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `git --version`（cmd / UCRT64） | 均为 `2.56.1.windows.2`，cmd 不再是"不是内部命令"                                                                             |
| 身份配置                          | `git config --global user.name/email` 输出 `zzyy` / `1006141803@qq.com`                                             |
| `git init`                    | `Initialized empty Git repository in .../.git/`                                                                   |
| `.gitignore`                  | `*.bak`、`*.bak-*`、`cookies.txt`、`.idea/` 全覆盖                                                                      |
| `git add -n .` 预演             | 无 `.bak` / cookies / .idea / .db / node_modules                                                                   |
| 首个 commit                     | `[master (root-commit) 20151ec] chore: 初始化仓库...`，196 files changed                                                |
| `git log --oneline`           | 一行 `20151ec chore: 初始化仓库...`                                                                                      |
| `git status`                  | `nothing to commit, working tree clean`                                                                           |
| 回滚演示                          | `git diff` 看到 `-voidInputTx(id,head,rows);` / `+voidInputTx(id,rows);`；checkout 后 `grep -n` 三参数回来，status 再次 clean |

---

## 四、踩坑记录（按类型分类）

### 4.1 安装与 PATH

**坑 1：cmd 里 `git --version` 报"不是内部命令"，Git Bash 里却可以**

- 现象：同一条命令，两个终端一个成功一个失败。
- 根因：终端查找命令要看 **PATH 环境变量**（一个"目录清单"）。Git Bash 启动时自带 Git 的 `bin` 路径，所以找得到；cmd 只看 Windows 的 PATH，装 Git 时没把路径写进去，就找不到。
- 关键判断：cmd 里没有 + 设置里搜不到 Git 应用 → **系统层面根本没装**（之前查到的版本是 WorkBuddy 自带 Bash 的，误导了一次）。
- 铁律：**装 Git 时 PATH 那页选中间项「Git from the command line and also from 3rd-party software」**，cmd / PowerShell / IDEA 才能都用。选第一个「Git from Git Bash only」就只 Bash 能用。
- 延伸（FDE 高频排障场景）：PATH 问题是"装了环境却用不了"的头号原因，判断是否装了的顺序：cmd 查版本 → 设置里搜应用 → 查安装目录。

**坑 2：官网下载慢**

- 现象：`git-scm.com` 下载只有几十 KB 甚至卡住。
- 根因：官网只是门面，真正安装包托管在海外 **GitHub Releases**，国内直连不稳定。
- 解决：清华镜像 `https://mirrors.tuna.tsinghua.edu.cn/github-release/git-for-windows/git/`，进最新版本目录找 `Git-2.xx.x-64-bit.exe`（带 64-bit、exe 安装版，不要 Portable）。备选阿里云 npmmirror。
- 铁律：**镜像站只是把同一个官方包搬到国内，内容一致**；下载后可右键属性看数字签名（The Git Development Community）确认。

**坑 3：安装位置有要求吗**

- 结论：无强制规范，默认 `C:\Program Files\Git` 即可（PATH 就是按这个配的）。
- 改动时避坑：路径不带中文；不放 OneDrive / 桌面 / 文档等同步目录；别嵌套太深（Windows 260 字符路径限制）。

**坑 4：终端是 UCRT64 不是 Git Bash**

- 现象：Win11 菜单打开就是 `UCRT64:/c/Users/...`，不是手册说的 `MINGW64`。
- 根因：机器预装过 MSYS2，菜单里是它的 UCRT64 环境。
- 结论：不影响，`git --version` 证实用的就是新装的版本；命令照敲。想换标准 Git Bash 就搜完整"Git Bash"，但不折腾也行。

### 4.2 输入类

**坑 5：粘贴命令出现 `^[[200~` 乱码**

- 现象：`bash: ^[[200~git': command not found`。
- 根因：`^[[200~` 是终端"括号粘贴"（bracketed paste）的起始控制符，粘贴时混进了命令开头，bash 把它当成命令名的一部分。
- 同族坑：两条命令粘成一行 → `git config --global user.name "zzyy"git config --global user.email "..."` → `error: no action specified`。
- 铁律：**从文档粘贴命令后，先扫一眼命令行（开头有无乱码、两条是否粘成一行）再按回车**；拿不准就手敲。

**坑 6：bash 卡在 `>` 续行符**（沿用 11-30 的坑）

- 多行命令粘贴断行会卡在续行符，按 `Ctrl+C` 脱困；验证命令写成一行。

### 4.3 命令与显示类

**坑 7：筛查命令误报 db.js**

|   |   |   |   |   |   |
| - | - | - | - | - | - |

- 现象：`git add -n . | grep -E "bak|cookies|idea|db|node_modules"` 输出 `add 'db.js'`，看着像垃圾混进来了。
- 根因：`db` 关键词太宽泛，把源码 `db.js` 也匹配了。  
  |  |  |  |  |  |  |  
  | --- | --- | --- | --- | --- | --- |
- 精确版：`git add -n . | grep -Ei "\.bak|cookies\.txt|/\.idea/|\.db'|node_modules/"` —— 用 `\.db'` 只匹配 `data.db` 这种（db.js 是 `.js'` 结尾，不误伤）。预期空输出。
- 铁律：**筛查用的关键词要"精确匹配目标"，别用宽泛子串**；误报先分析是不是自己关键词写宽了。

**坑 8：LF will be replaced by CRLF**

- 现象：`git add .` 刷出一屏 `LF will be replaced by CRLF` warning。
- 根因：Unix 用 LF、Windows 用 CRLF 做换行符，安装时选了「Checkout Windows-style, commit Unix-style」就会提示。
- 结论：**无害，文件内容一个字节没改**，忽略即可。想消除可配 `git config --global core.autocrlf true`。

**坑 9：中文文件名显示成八进制转义**

- 现象：commit 输出里 `docs/\346\227\245\345\277\227...`，看着像乱码。
- 根因：Git 的 `core.quotePath` 默认开启，把非 ASCII 文件名按 UTF-8 字节转成八进制显示。**文件名本身是好的**。
- 解决：`git config --global core.quotePath false`，以后 log / commit 直接显示中文。纯显示偏好，不影响功能。

**坑 10：手册里的文件名过时**

- 现象：手册写图纸是 `sql/001_init.sql`，实际项目里是 `sql/schema_m3.sql` / `schema_m4.sql`。
- 根因：手册是 11-30 写的，项目后来演进过（M3 重构时把老图纸抽出来又迭代了）。
- 铁律：**手册里的具体文件名是举例，核心原则才是不变的**（SQL 建表脚本要进仓库）。核对当前文件用 `ls` / `grep`，别照抄手册路径。

**坑 11：看 diff 时误判上下文行**

- 现象：我以为 `+ res.json({ok:true});` 是一处额外改动，怀疑用户多改了。
- 根因：截图里那行开头是**空格**（上下文行），我错看成了 `+`。
- 铁律：**下结论前用命令核对实际状态**（`git diff` 原样输出），别凭截图猜。核对后确认只有一处改动。

---

## 五、命令速查（可直接复制）

| 目的           | 命令                                                                               |
| ------------ | -------------------------------------------------------------------------------- |
| 查版本 / 验证装没装  | `git --version`                                                                  |
| 配身份（新机器第一件事） | `git config --global user.name "名字"` / `git config --global user.email "邮箱"`     |
| 中文正常显示       | `git config --global core.quotePath false`                                       |
| 初始化仓库        | `git init`                                                                       |
| 预演 add（不真加）  | `git add -n .`                                                                   |
| 精确筛查垃圾       | `git add -n . \| grep -Ei "\.bak\|cookies\.txt\|/\.idea/\|\.db'\|node_modules/"` |
| 暂存全部         | `git add .`                                                                      |
| 提交快照         | `git commit -m "说明"`                                                             |
| 看历史（一行一个）    | `git log --oneline`                                                              |
| 看工作区状态       | `git status`                                                                     |
| 看差异（照妖镜）     | `git diff [文件名]`                                                                 |
| 回滚工作区        | `git checkout -- 文件名`（新版等价 `git restore 文件名`）                                    |
| 带行号搜关键字      | `grep -n "关键字" 文件`（如 `grep -n "voidInputTx(id" routes/inputs.js`）                |

---

## 六、后悔药标准流程（可复制套路）

**三个区域模型**（后面所有 Git 操作都建立在这个模型上）：

```
   工作区              暂存区              仓库（历史）
  (你改的文件)  --add-->  (待提交)  --commit-->  (一个个 commit)
       ^                                            |
       |____________ checkout / restore 回滚 ________|
```

- 工作区 = IDEA 里正在编辑的文件；暂存区 = `git add` 后的待提交清单；仓库 = `git commit` 后的历史快照，最安全。
- `git diff` 看的是"工作区 vs 仓库"的差异——这就是它能当照妖镜的原因。

**改坏了怎么办（三步）**：

1. `git diff 文件名` → 看 `-`（原来好的）/ `+`（现在坏的），一眼定位改了哪行。
2. `git checkout -- 文件名` → 丢弃未提交的改动，恢复成 commit 里的版本（危险：改了就找不回，但前提是没 commit）。
3. `grep -n "关键字" 文件名` + `git status` → 确认恢复正确、工作区干净。

> 边界：这套只对**未提交**的改动有效。已经 commit 了要回退，得用 `git reset` / `git revert`（本次不涉及）。

---

## 七、与 FDE 目标的关联

- **装环境 / 排障是 FDE 日常**：cmd 找不到 git、官网下载慢、PATH 没配——这次把"装了却用不了"的常见故障从头走了一遍。
- **版本控制是交付底线**：客户现场改坏了能秒回滚，比"翻备份文件"专业得多；也是阶段 8 作品集（GitHub 仓库 + commit 历史）的前置。
- **需求转化同样适用**："给项目装后悔药" → 翻译成 6 步（装 Git → 配身份 → init → ignore 决策 → commit → 回滚演示），先想清楚每步达成什么再动手。

---

*记录人：AI 协作者 · 2026-12-01*
