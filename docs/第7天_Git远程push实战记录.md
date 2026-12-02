# Git 远程 push 实战记录（2026-12-01）

> 从"建 GitHub 仓库"到"SSH 认证"再到"push 成功"，把本地的 invsys 推上 GitHub。
> 本文记录**GitHub vs Gitee 的取舍、9 个踩坑（含指纹定位贴错公钥）、可复用命令**，供以后查找和求职复盘。

---

## 快速索引

| 我想找什么 | 跳到 |
|---|---|
| GitHub 还是 Gitee | [4.1 平台选择](#41-github-还是-gitee) |
| 建仓库报 Something went wrong | [4.2 坑 2](#坑-2建仓库报-something-went-wrong) |
| 建仓库那三个选项要不要勾 | [4.2 坑 3](#坑-3三个初始化选项都不要勾) |
| SSH 还是 HTTPS | [4.3 平台认证方式](#43-ssh-还是-https) |
| 把提示语当命令敲 | [4.4 坑 5](#坑-5把交互提示语当命令敲) |
| ssh-keygen -lf 报 Too many arguments | [4.4 坑 6](#坑-6ssh-keygen--lf-报-too-many-arguments) |
| Permission denied (publickey) | [4.4 坑 7](#坑-7permission-denied-publickey最隐蔽) |
| not a git repository | [4.5 坑 8](#坑-8not-a-git-repository) |
| push 全流程命令 | [五、命令速查](#五命令速查可直接复制) |

---

## 一、背景与目标

- 前置：第 6 天已完成 Git 基础（首个 commit `20151ec`），阶段 5 只剩 Git 远程。
- 目标：GitHub 建远程仓库 → SSH 密钥认证 → 本地 push，作品集前置。
- 环境：Win11；终端 UCRT64（MSYS2）；git 2.56.1；本地分支 `master`。
- 结果：仓库 `github.com/zhangyin9209/invsys`，push 成功，82 个对象，212.42 KiB。

---

## 二、完整流程时间线

| 步骤 | 动作 | 关键结果 / 坑 |
|---|---|---|
| 1 | 选平台 | GitHub 为主（求职硬通货），Gitee 备选 |
| 2 | 注册 GitHub | 用户名 `zhangyin9209` |
| 3 | 建仓库 | 报 `Something went wrong!` → 等名称检查同步后重试 |
| 4 | 选认证方式 | SSH（一劳永逸，国内网络友好） |
| 5 | 生成密钥 | 把提示语当命令敲 → command not found；改用非交互/正确交互 |
| 6 | 查看公钥、网页添加 | `ssh-keygen -lf` 连写报错 → 拆成 `-l -f` |
| 7 | 测试连接 | `Permission denied (publickey)` → 指纹对比发现贴错公钥 |
| 8 | 删掉重加（clip.exe 送剪贴板） | `Hi zhangyin9209! You've successfully authenticated...` |
| 9 | 配 remote + push | `cd` 进目录 → remote add → push -u，成功 |

---

## 三、验收结果

| 检查项 | 结果 |
|---|---|
| `ssh -T git@github.com` | `Hi zhangyin9209! You've successfully authenticated, but GitHub does not provide shell access.` |
| 本地公钥指纹 | `SHA256:wQV2SbzhWUH1/YQGNKg04sT+LMMuZD50jCct48OnUt4` |
| `git remote -v` | origin fetch/push 两行，均为 `git@github.com:zhangyin9209/invsys.git` |
| `git push -u origin master` | `82 objects`、`212.42 KiB`、`2.19 MiB/s`、`[new branch] master -> master`、`Branch 'master' set up to track remote branch 'master' from 'origin'` |
| GitHub 网页 | 仓库 `invsys` 已有源码，作品集门面就位 |

> 注：`You've successfully authenticated, but GitHub does not provide shell access` 不是错误——SSH 认证已成功，只是 GitHub 不允许交互式 shell 登录，push 完全正常。

---

## 四、踩坑记录（按类型分类）

### 4.1 GitHub 还是 Gitee

| 维度 | GitHub | Gitee |
|---|---|---|
| 全球地位 | 事实标准，面试官会看主页 | 国内本土平台 |
| 求职认可 | ⭐⭐⭐ 简历加分项 | ⭐ 知道但不作为亮点 |
| 访问速度 | 国内慢/不稳，push 常需代理 | 国内快 |
| 生态 | Actions/Pages/Copilot 全套 | 功能缩水版 |

**决策**：主 GitHub（作品集门面），Gitee 做备份/镜像。用户网络能打开 github.com（网页慢但 push 走轻量通道，实测 2.19 MiB/s），所以直接用 GitHub。

### 4.2 建仓库类

**坑 1：仓库名和检查提示不同步**

- 现象：仓库名输入框填了 `invsys`，下面绿色提示却写着 `shrimp is available`，点 Create 报 `Something went wrong!`。
- 根因：网络慢导致 GitHub 的名称可用性检查请求没更新（之前输入过 `shrimp`），提交时表单状态不一致。
- 解决：点输入框删一个字母再打回去，强制重新检查，等提示变成 `invsys is available` 再提交；不行就 F5 刷新重填、换浏览器。

**坑 2：三个初始化选项都不要勾**

- 建仓库页面问"要不要用 README / .gitignore / license 初始化"。
- 全不勾。勾了会生成新提交，和本地 commit 历史对不上，push 时报 `non-fast-forward`。
- 铁律：**本地已有 commit → 建空仓库 → 本地 push**（正确姿势）；空仓库 + 本地首推，历史才连贯。

### 4.3 SSH 还是 HTTPS

- **SSH**：生成一对密钥（私钥留本地、公钥上 GitHub），push 时签名认证，不用每次输密码；国内网络更稳。配一次一劳永逸 → **推荐**。
- **HTTPS + Token**：要生成 PAT（个人访问令牌）当密码用，步骤少但每次输令牌麻烦。
- 选择：SSH。

### 4.4 密钥与认证类

**坑 3：把交互提示语当命令敲**

- 现象：`$ enter file in which to save the key` → `ash: enter: command not found`。
- 根因：`ssh-keygen` 运行时会问"Enter file in which to save the key..."，这是**它问你的问题**，不是你要输入的命令。用户把说明里的提示语当成命令敲了，shell 找不到叫 `enter` 的程序。
- 铁律：交互式命令打印的文字是"提问"，要按回车（用默认值）或输入它要的东西，不要原样敲回去。
- 更省事：用非交互参数一次指定，终端不再提问：
  ```bash
  ssh-keygen -t ed25519 -C "邮箱" -f ~/.ssh/id_ed25519 -N ""
  ```
  `-f` 指定路径、`-N ""` 空密码，跳过全部提问。

**坑 4：`ssh-keygen -lf` 报 Too many arguments**

- 现象：`ssh-keygen -lf ~/.ssh/id_ed25519.pub` 报 `Too many arguments`。
- 根因：MSYS2/UCRT64 环境里 `-l` 和 `-f` 是分开的选项，连写 `-lf` 不被识别。
- 解决：中间加空格拆开：`ssh-keygen -l -f ~/.ssh/id_ed25519.pub`。

**坑 5：`Permission denied (publickey)`（最隐蔽）**

- 现象：公钥已加到 GitHub，`ssh -T` 仍报 Permission denied。
- 定位方法（指纹对比，决定性证据）：
  1. 本地算指纹：`ssh-keygen -l -f ~/.ssh/id_ed25519.pub` → `SHA256:wQV2Sbzh...`
  2. GitHub 网页 SSH and GPG keys 列表里那条 key 右侧也显示指纹 → `SHA256:vGpXAvQQ...`
  3. 两个不一样 → 网页上存的不是本地这把公钥，贴错了。
- 根因：公钥串里有大写 `I`、小写 `l`、数字 `1`（`IHjOyMK...`），肉眼几乎无法分辨；手动选中复制时漏字符或多空格，指纹就完全不同。
- 根治（零差错复制法）：用 `clip.exe` 把公钥直接送进 Windows 剪贴板，全程不经过眼睛：
  ```bash
  cat ~/.ssh/id_ed25519.pub | clip.exe
  ```
  然后网页 `Ctrl + V` 粘贴，别手打、别再选中复制。
- 铁律：**"看着一样"不算一样，指纹一样才是一样**；密钥这类机器眼盲字符串，永远用程序复制，不用人手抄。

### 4.5 目录类

**坑 6：`fatal: not a git repository`**

- 现象：`git remote add` 报 `not a git repository (or any of the parent directories): .git`。
- 根因：当前在 `~` 家目录（新开终端默认位置），不在仓库目录里。Git 命令必须在仓库内跑。
- 解决：`cd /c/Users/10061/WorkBuddy/Claw/invsys`，然后 `git status` 确认 `On branch master`。
- 防坑习惯：每次新开终端先 `cd`；或用 IDEA 内置 Terminal（自动停在项目根目录）。

---

## 五、命令速查（可直接复制）

| 目的 | 命令 |
|---|---|
| 生成 SSH 密钥（非交互） | `ssh-keygen -t ed25519 -C "邮箱" -f ~/.ssh/id_ed25519 -N ""` |
| 查看公钥 | `cat ~/.ssh/id_ed25519.pub` |
| 公钥送剪贴板（防贴错） | `cat ~/.ssh/id_ed25519.pub \| clip.exe` |
| 算公钥指纹（排错用） | `ssh-keygen -l -f ~/.ssh/id_ed25519.pub` |
| 测试 SSH 连接 | `ssh -T git@github.com` |
| 进入项目目录 | `cd /c/Users/10061/WorkBuddy/Claw/invsys` |
| 关联远程仓库 | `git remote add origin git@github.com:zhangyin9209/invsys.git` |
| 查看远程 | `git remote -v` |
| 首次推送 | `git push -u origin master` |
| 以后推送 | `git push`（`-u` 记住对应关系统之后） |

---

## 六、到此为止的技能链（可复制套路）

**从零到上架的完整链路**：

1. 注册账号 → 建**空**仓库（三个选项都不勾）
2. 生密钥 → 上公钥 → `ssh -T` 验证（贴错就用指纹 + clip.exe 定位根治）
3. 进项目目录 → `git remote add origin <SSH地址>` → `git remote -v` 确认
4. `git push -u origin master` → 以后 `git push` 一把梭

**关键原则**：

- 求职作品集主 GitHub，Gitee 做备份。
- SSH 一劳永逸，密钥串用程序复制，不用人手抄。
- "看着一样"不算一样，指纹一样才是一样。
- Git 命令必须在仓库目录里跑，新终端先 `cd`。

---

## 七、与 FDE 目标的关联

- **客户现场交付必备**：给客户项目接远程仓库、配 SSH、推代码，是 FDE 日常操作。
- **排障方法论**：这次的"指纹对比定位贴错公钥 + clip.exe 根治"是典型的"用工具证据代替肉眼判断"，可复用到任何密钥/令牌/哈希比对场景。
- **作品集就位**：阶段 8 要的 GitHub 仓库 + commit 历史，现在有了实体，后面补 README、整理故事线即可。

---

_记录人：AI 协作者 · 2026-12-01_
