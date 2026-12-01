# 补充手册：Node.js 从零安装（找工具 → 确认版本 → 下载 → 安装 → 配置 → 验证 → 重装依赖）

> 为什么值得从头走一遍：FDE 到客户现场第一件事就是装环境。**会装**和**知道每一步在干什么**，是两回事。  
> 全程约 30 分钟（其中下载可能占 10 分钟）。

---

## 第 0 步：先搞清楚"这台机器上现在有什么"

已经帮你扫描过了，结论如下（2026-10-30 实测）：

| 检查项                       | 结果                                                         |
| ------------------------- | ---------------------------------------------------------- |
| 系统卸载记录里的 Node.js          | 无                                                          |
| `C:\Program Files\nodejs` | 无                                                          |
| nvm / `%AppData%\npm`     | 无                                                          |
| 系统级 + 用户级 PATH 里的 node    | 无                                                          |
| 唯一存在的 Node                | `C:\Users\10061\.workbuddy\binaries\node\versions\22.22.2` |

**两条重要认知：**

1. **这台电脑此前没有独立安装过 Node.js。** 你在 WorkBuddy 终端里敲 `node -v` 有反应，是因为 WorkBuddy 启动时把自己带的运行时注入了 PATH。你自己从桌面开 `cmd` 敲 `node -v`，会提示"不是内部或外部命令"——**这就是一台干净机器**。
2. **`.workbuddy` 里那个不要删。** 它是 WorkBuddy 自己的运行依赖，删了会影响工具运行；它不在系统 PATH 里，对你自己开的命令行毫无影响，也不会和你新装的 Node 冲突。

> 顺带记一笔：系统里确实装了 **MySQL 8.0、Java、IntelliJ**（这些才像是之前请人帮忙装的），与本项目无关，不动它们。

---

## 第 1 步：找工具（认识官网和版本体系）

**去哪找**：<https://nodejs.org> —— Node.js 唯一官方网站。任何"某某下载站"的 Node 都不要用。

**官网首页两个按钮，必须懂区别：**

| 版本通道                            | 含义                     | 谁该用             |
| ------------------------------- | ---------------------- | --------------- |
| **LTS**（Long Term Support，长期支持） | 稳定版，有官方安全维护，通常维护 30 个月 | **企业项目一律用 LTS** |
| Current（最新）                     | 刚发布的新特性版，可能有坑          | 尝鲜、学习新特性        |

**版本号怎么读**（以 `v24.22.2` 为例）：

```
 v  24  .  22  .  2
    │      │      │
    │      │      └─ 补丁号：修 bug、补安全漏洞
    │      └──────── 次版本号：加新功能（偶数通常进 LTS）
    └─────────────── 主版本号：大改动，可能不兼容旧代码
```

**LTS 还有代号**：v24 叫 **Krypton**，v26 叫 Lithium。同事说"我们跑 Krypton"，你就能立刻反应过来是 Node 24。

> FDE 视角：给客户交付方案时，"版本选型 + 为什么"是要写进文档的。看到 LTS/Current、主次版本号能讲清楚，就是专业度。

---

## 第 2 步：确认版本（这一步最容易被人跳过）

### 2.1 看看官方现在有几个 LTS（已帮你查过）

| 版本           | 代号      | 状态                    |
| ------------ | ------- | --------------------- |
| **v26.13.0** | Lithium | 最新 LTS（2026-10-28 发布） |
| **v24.22.2** | Krypton | 成熟 LTS                |

### 2.2 为什么这个项目选 24，不选最新的 26

因为项目依赖 `better-sqlite3`（让 JS 能读写 SQLite 的原生模块）。

**关键概念 —— ABI 版本号**：Node 每个大版本有一个固定的"模块接口号"（ABI），用 C++ 写的原生模块必须严格匹配，否则加载报错。

| Node 版本  | ABI          |
| -------- | ------------ |
| 22.x     | 127          |
| 23.x     | 131          |
| **24.x** | **137**      |
| 26.x     | 更高（尚无现成预编译包） |

`better-sqlite3@12.4.1` 官方只提供了 **v115 / v127 / v131 / v137** 的 Windows 预编译包。**Node 24（137）刚好有，Node 26 没有** —— 选 26 就会再踩一次"回退本地编译 → 没有 Visual Studio → 报错"的坑（昨天已经踩过一次了）。

**结论：装 v24.22.2。** 这不是退而求其次，这是**按依赖约束选型**——真实项目就是这么决策的。

### 2.3 确认你的电脑架构

`Win + R` → 输入 `msinfo32` 回车 → 看"系统类型"：

- `x64-based PC` → 下载 **64-bit**（你现在这台就是 x64）
- `ARM-based PC` → 下载 ARM64

---

## 第 3 步：下载

**直接下载地址**（v24.22.2 64位 安装包）：

```
https://nodejs.org/dist/v24.22.2/node-v24.22.2-x64.msi
```

或者从官网页面走一遍（建议第一次走这个，认认门）：  
<https://nodejs.org/en/download> → 选 LTS → Windows → **Windows Installer (.msi)** → 64-bit

**官网打不开 / 下载太慢的备选方案**（用国内镜像的绿色版）：

```
https://registry.npmmirror.com/-/binary/node/v24.22.2/node-v24.22.2-win-x64.zip
```

zip 是"绿色版"：解压即用，但要自己配 PATH（多练一步，见第 5 步的手动配置）。

**文件大小参考**：msi 约 30 MB 左右。下载完别急着双击，先看下文件名对不对：`node-v24.22.2-x64.msi`。

---

## 第 4 步：安装（双击 msi，一路下一步，但有一处必须取消）

双击 msi，按提示走：

1. **Welcome** → Next
2. **许可协议** → 勾选 "I accept..." → Next
3. **安装路径** → 保持默认 `C:\Program Files\nodejs\` → Next  
   （记住这个路径，第 5 步要用）
4. **自定义安装（Custom Setup）** → 保持默认四项全装 → Next
5. ⚠️ **Tools for Native Modules** → **把复选框取消掉** → Next
6. **Install** → 等进度条走完 → Finish

### ⚠️ 第 5 屏为什么必须取消勾选

这一屏默认勾选，意思是"帮你安装编译原生模块需要的工具（Chocolatey + Visual Studio Build Tools）"。

- 它会自动下载安装 **几个 GB** 的 Visual Studio 组件，动辄半小时起步；
- 而我们已经用**预编译包方案**解决了 `better-sqlite3`，根本不需要编译器；
- 装了反而容易引入 PATH 混乱。

这就是"看懂安装器每一屏在问什么"的价值——照着下一步乱点，可能给自己埋半小时的坑。

> 如果你已经点了下一步、正在下载那堆工具：直接取消安装即可，Node 本身已经装好了，不受影响。

---

## 第 5 步：配置（理解 PATH 到底在配什么）

### 5.1 msi 帮你做了什么

安装器自动做了两件事：

1. 把 `C:\Program Files\nodejs\` 加进**系统 PATH**；
2. 顺便配好 npm 的全局目录（`%AppData%\npm`）。

**PATH 是什么**：你在命令行敲 `node`，系统不知道 `node.exe` 在哪，于是按 PATH 里列出的目录**从上到下挨个找**。找到就执行，全找完没有就报"不是内部或外部命令"。

**所以"配置环境变量"的本质就是**：把程序所在目录写进 PATH，让系统能找到它。

### 5.2 手动确认 PATH（学会这一招，以后所有工具都会装）

`Win + R` → `sysdm.cpl` → 高级 → 环境变量 → 系统变量里找 `Path` → 编辑，确认里面有：

```
C:\Program Files\nodejs\
```

没有就点"新建"加进去（如果是 zip 绿色版，就填你解压到的目录）。

### 5.3 ⚠️ 必须重开命令行窗口

**改完 PATH，已经打开的命令行窗口不会生效**——它启动时就把 PATH 读进内存了。关掉重开一个。这是新手最常见的"我明明装了为什么还是找不到命令"。

### 5.4 顺手配个 npm 国内镜像（可选但强烈建议）

npm 默认从国外仓库下载，国内可能很慢。配成阿里云镜像：

```bash
npm config set registry https://registry.npmmirror.com
npm config get registry          # 验证，应输出 https://registry.npmmirror.com/
```

### 5.5 两个 Node 并存时的优先级（重要！）

装完后你的机器上有两个 Node：

| 谁                     | 在哪                          | 谁能用到                          |
| --------------------- | --------------------------- | ----------------------------- |
| 你装的 v24.22.2          | `C:\Program Files\nodejs\`  | 你自己开的所有命令行                    |
| WorkBuddy 内置 v22.22.2 | `.workbuddy\binaries\node\` | 只在 WorkBuddy 启动的终端里，且**排在前面** |

- **你自己开的 cmd**：`node -v` → `v24.22.2` ✅
- **WorkBuddy 里的终端**：`node -v` 可能仍显示 `v22.22.2`（内置版优先）

这不是装失败了。用这条命令看清楚到底是谁在生效：

```bash
where node          # Windows 列出所有 node.exe，第一个就是当前生效的那个
```

---

## 第 6 步：验证（逐条确认，别跳）

**在自己新开的 cmd 里依次执行：**

```bash
node -v                                  # 预期 v24.22.2
npm -v                                   # 预期 11.x（Node 24 自带）
where node                               # 第一个应是 C:\Program Files\nodejs\node.exe
node -p "process.versions.modules"       # 记下这个数字，预期 137（ABI）
node -e "console.log('Node 装好了：' + process.version)"
```

四条都对上，安装就完成了。

> ⚠️ **敲 `-e` 命令的两条铁律**（今天实际踩过的坑）：
>
> 1. `-e` 和后面的代码之间**必须是一个普通空格**。写成 `-e="..."`（等号连写），node 会把整段当成"未知选项"直接拒绝：`bad option: ...`——**你的代码根本没被执行**。
> 2. 命令行里的所有符号（空格、横杠、引号、点）**必须是英文半角**。中文输入法的全角字符混进去（有的肉眼看不见），会报 `SyntaxError` 或 `ReferenceError: xxx is not defined`——报错里的 `xxx` 往往就是"被全角字符拆开的一半单词"。

**再跑一个最小服务器**——这次不用单行命令，用文件（真实开发 99% 都是跑文件，`-e` 单行只做 5 秒快验）：

1. 在 `C:\Users\10061\WorkBuddy\Claw\invsys` 下新建文件夹 `playground`；
2. 用记事本在里面新建 `hello-server.js`，内容如下（**建议手敲**，就 3 行，练一遍"编辑 → 保存 → 运行"循环；要粘贴的话，粘完检查引号是不是英文直引号）：

```js
const http = require('http');
http.createServer((q, s) => s.end('hello')).listen(4000);
console.log('open http://localhost:4000');
```

1. 在 cmd 里运行：

```bash
cd C:\Users\10061\WorkBuddy\Claw\invsys\playground
node hello-server.js
```

1. 浏览器打开 <http://localhost:4000> 看到 `hello`，回 cmd 按 `Ctrl + C` 停掉。

**这段代码在干什么**（先混个脸熟，M3 会天天见）：

- `require('http')` —— 加载 Node 内置的 http 模块（"从 npm 仓库取包裹"那个动作的本地版）
- `createServer((q, s) => ...)` —— 创建服务器；每次有请求进来就执行箭头函数，`s.end('hello')` 把 `hello` 发回浏览器
- `.listen(4000)` —— 在 4000 号端口守着等请求
- `console.log` —— 启动时打印一句提示

**顺手体会两件事**：① 把 `'hello'` 改成你的名字，保存后回浏览器按 F5——内容**没变**，因为 Node 只在启动时读一次文件，**后端代码改了必须重启**（Ctrl+C 停掉再 `node hello-server.js`）——和昨天练习卡里"后端改了要重启"是同一件事，这次亲手验证；② 重启前刷新浏览器会打不开——服务停了，端口上没人守了。

---

## 6.5 中文乱码：字符编码第一坑（今天真实踩到）

**现象**：把 `'hello'` 改成 `'你好'`，浏览器显示 `鈥滀綘濂解€`。

### 先记住结论

**乱码从来不是"内容坏了"，而是"双方的编码约定不一致"。**  
`你好` 在你电脑里只是一串数字（字节），对方用哪套规则把数字还原成字，决定了它显示成什么。

### 三个环节，逐个对齐

| 环节       | 谁负责      | 正确的约定                 |
| -------- | -------- | --------------------- |
| ① 文件保存编码 | 编辑器（记事本） | **UTF-8**             |
| ② 传输时声明  | 你的服务端代码  | 响应头写明 `charset=utf-8` |
| ③ 解码显示   | 浏览器 / 终端 | 按声明的编码解               |

**任一环节不一致就会乱码。** 你的问题是②缺失——`s.end()` 默认不发 `Content-Type`，浏览器只能"猜"，中文 Windows 上猜成 GBK，于是把 UTF-8 字节当 GBK 读，就成了一串怪字。

### 实测验证（已在本机跑过）

`invsys/playground/encode-test.js` 是一个对比程序，两个地址发**完全相同**的字节，唯一区别是有没有 charset：

```bash
cd C:\Users\10061\WorkBuddy\Claw\invsys\playground
node encode-test.js
```

然后浏览器分别打开：

- <http://localhost:4100/with-charset> ← 声明了 UTF-8，**显示正常**
- <http://localhost:4100/no-charset> ← 没声明，**浏览器猜错 → 乱码**

两个响应体的字节完全一样（`e4bda0e5a5bd...`），差别只在响应头那一行。**这证明：数据没错，是"说明书"没给。**

### 修复：加上响应头

```js
const http = require('http');
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('你好');
}).listen(4000, () => console.log('open http://localhost:4000'));
```

`writeHead(200, {...})` = 在正式内容之前先发一批"说明信息"（状态码 + 响应头）。其中 `charset=utf-8` 就是告诉浏览器：**后面这段字节请按 UTF-8 解码**。

### 顺带：你的乱码里还藏着一个老熟人

我反推了你那串 `鈥滀綘濂解€`：它对应的原始字节是 `e2809c e4bda0e5a5bd e2809d`——开头和结尾的 `e2809c / e2809d` 是**中文引号 `“ ”`**，不是英文引号。

也就是说你写进代码的很可能是 `'“你好”'`（中文引号包着中文），而不是 `'你好'`。**这是全角字符第三次咬你**（第一次 REPL、第二次 `nod is not defined`、这次是引号）。它不报错——中文引号在字符串里是合法字符——所以更隐蔽。

> 口诀：**字符串外面的引号必须是英文半角 `'`**；里面想写中文引号可以，但要知道它是内容的一部分，会一起发给浏览器。

### 乱码形态判别表（以后照这个查）

| 显示成什么样                          | 哪个环节错                              | 怎么修                          |
| ------------------------------- | ---------------------------------- | ---------------------------- |
| `浣犲ソ`、`鈥滀綘濂解€` 这类**一串怪汉字**      | 字节是 UTF-8，被按 GBK 读了 → 缺 charset 声明 | 服务端加 `charset=utf-8`         |
| `?????` 或 `�`                   | 文件存成了 ANSI/GBK，内容本身已损坏             | 记事本"另存为"时底部编码选 **UTF-8** 再存  |
| 浏览器正常、cmd 里 `console.log` 中文是乱码 | 终端代码页不对（cmd 默认 936/GBK）            | cmd 里敲 `chcp 65001` 切到 UTF-8 |

### FDE 视角

中文乱码是国内交付的高频事故，而且**客户永远只会说"系统显示的是乱码"**。规范做法是全链路统一 UTF-8（源码、数据库、HTTP 头、终端）并**显式声明**，写进交付文档；排查时按这三个环节逐段定位，别一上来就改代码。

> 顺手学个排错动作：浏览器按 `F12` → Network（网络）→ 点那条请求 → Response Headers，能看到服务端实际发出的 `Content-Type`。**先看说明书再改代码**，这是专业习惯。

---

## 第 7 步：重装项目依赖（换 Node 版本后必做）

### 7.1 为什么要重装

之前装的 `better-sqlite3` 二进制是给 **Node 22（ABI 127）** 的，你换成 Node 24（ABI 137）后加载会报：

```
Error: The module was compiled against a different Node.js version
NODE_MODULE_VERSION 127. This version of Node.js requires NODE_MODULE_VERSION 137.
```

**凡是带 C++ 原生模块的依赖，换 Node 大版本都要重装**——这是铁律。

### 7.2 执行（在你自己的 cmd 里）

**先配国内镜像**（如果第 5.4 步还没做）：

```bash
npm config set registry https://registry.npmmirror.com
npm config get registry          # 应输出 https://registry.npmmirror.com/
```

然后：

```bash
cd C:\Users\10061\WorkBuddy\Claw\invsys
rmdir /s /q node_modules          # 删掉旧依赖
npm install --ignore-scripts      # 装依赖，但跳过本地编译（我们不用编译）
```

> 如果 `rmdir` 那行报「**系统找不到指定的文件**」：**不用管，继续敲下一行**。意思是它已经不在了，目的已经达成（详见下面的 7.2 补充二）。
> 想先确认的话，敲 `dir node_modules` 看一眼。

### ⚠️ 7.2 补充：`拒绝访问` —— 文件被进程占用删不掉（今天真实踩到）

**现象**：

```
node_modules\BETTER~1\build\Release\better_sqlite3.node - 拒绝访问。
```

**原因**：Windows 上，**被进程打开的文件不能删除**。`.node` 文件是原生模块（本质是 DLL），服务一启动就被加载进进程内存，只要服务没真正退出，文件就一直被锁着。

> 这次的真凶：昨天验证时启动的进销存服务（`npm start`）其实还在后台跑——它监听着 3000 端口，锁着 better_sqlite3.node。

**三步解决**（学会这套，以后所有"删不掉/文件被占用"都能处理）：

```bash
netstat -ano | findstr :3000        # 1. 查谁占着 3000 端口，看最后一列的 PID
taskkill /PID 37224 /F              # 2. 按 PID 强制结束（把 37224 换成你查到的）
rmdir /s /q node_modules            # 3. 再删，就能删掉了
```

| 命令                     | 作用                        |
| ---------------------- | ------------------------- |
| `netstat -ano`         | 列出所有端口占用，`-o` 显示进程 PID    |
| `findstr :3000`        | 在结果里筛 3000 端口（cmd 的"搜索"）  |
| `taskkill /PID xxx /F` | 按进程号**强制**结束，`/F` = force |

**FDE 视角**：客户现场"服务停不掉 / 文件删不掉 / 端口被占"是家常便饭，而且往往发生在深夜割接时。**先查是谁占用，再定点清除**，永远比重启大法专业——重启能解决，但你说不出原因。

### ⚠️ 7.2 补充二：`系统找不到指定的文件` —— 其实已经删过了（今天真实踩到）

**现象**：

```
系统找不到指定的文件。
```

（英文原文是 `The system cannot find the file specified.`，cmd 会翻译成中文给你。）

**原因**：`node_modules` **本来就不存在**。

这条命令的逻辑是反直觉的：

| 目标文件夹的状态 | `rmdir` 的表现 |
| --------- | ------------ |
| 存在      | 删掉，**一声不吭**（这才是"执行成功"） |
| 不存在    | **报错**「系统找不到指定的文件」 |

也就是说：**这一步的目的（让 node_modules 消失）已经达成了，报错只是通知你"我没什么可干的"**。这次是因为之前排查"拒绝访问"时已经把整个 `node_modules` 清理掉了，属于顺手完成、自己忘了。

**怎么处理**：不用再删第二遍，**直接跳过这行，执行下一句 `npm install --ignore-scripts`**。

**养成两个习惯**（以后所有删除/创建类命令通用）：

```bash
cd            # 不带参数：确认自己站在哪个目录（防止 cd 因全角字符没生效）
dir node_modules   # 先看一眼：报"找不到文件" → 就不用删了
```

> 这条命令是**非幂等**的：执行一次和再执行一次，结果不一样（第二次会报错）。`mkdir` 同理，文件夹已存在时会报"子目录或文件已存在"。
>
> **FDE 视角**：客户现场的批量脚本、部署文档，最常见的低级故障就是"又跑了一遍就报错"，值班的人不知道该不该慌。写交付文档时，凡是 `rmdir` / `del` / `mkdir`，都值得在旁边标注一句**能不能重复执行**；脚本里则应该先判断再动手。说得出"这条命令跑第二次会报错"，比会修它更显专业。

### 7.3 手动装 better-sqlite3 的预编译包

因为 `better-sqlite3` 的预编译包托管在 GitHub（国内常连不上），用国内镜像直接下对应 ABI 的包。

**下载链接**（ABI 137 = Node 24）：

```
https://registry.npmmirror.com/-/binary/better-sqlite3/v12.4.1/better-sqlite3-v12.4.1-node-v137-win32-x64.tar.gz
```

下载后在项目目录执行（假设文件在 `Downloads`）：

```bash
cd C:\Users\10061\WorkBuddy\Claw\invsys
mkdir node_modules\better-sqlite3
tar -xzf C:\Users\10061\Downloads\better-sqlite3-v12.4.1-node-v137-win32-x64.tar.gz -C node_modules\better-sqlite3
```

#### `mkdir` 是什么（顺手把这条命令彻底搞懂）

`mkdir` = **make directory**，建文件夹。这里必须先建一个空的 `better-sqlite3` 文件夹，`tar` 才能往里解压——**解压的目标文件夹必须是已存在的**。

| 场景                       | 写法                              | 说明                                        |
| ------------------------ | ------------------------------- | ----------------------------------------- |
| cmd 里建一个                 | `mkdir demo`                    | 建在当前目录下                                   |
| cmd 里建一串（多级）             | `mkdir a\b\c`                   | **cmd 默认就支持，不用加参数**                        |
| Git Bash / Linux 里建一串    | `mkdir -p a/b/c`                | **必须加 `-p`**，否则报 `No such file or directory` |
| 想让它"存在就不建、不报错"           | `if not exist demo mkdir demo`  | cmd 里做幂等的标准写法（见下）                         |

**和 `rmdir` 一样，`mkdir` 也是非幂等的**：

- 文件夹**已经存在**时再 `mkdir` → 报「**子目录或文件 demo 已经存在**」。
- 但就像 7.2 那个报错一样，**这个报错通常意味着目的已经达成**（你要的不就是"这个文件夹存在"吗）。所以 7.3 里如果 `mkdir node_modules\better-sqlite3` 报了已存在，**直接忽略，继续跑下面那行 `tar`** 就行。

> **FDE 视角**：写一键部署脚本时，把 `mkdir` 包一层保护（cmd 用 `if not exist`，Linux 用 `mkdir -p`）是基本功。客户现场脚本经常会被执行两次（第一次中途失败，修完又跑一遍），能不能重跑，直接决定你是深夜被叫醒还是睡到天亮。

#### `tar -xzf` 是什么（顺手把这条命令彻底搞懂）

`tar` = **t**ape **ar**chive（磁带归档）。几十年前用来把一堆文件塞进一盘磁带的工具，今天干的事还是一样：**把一堆文件和文件夹捆成一个文件**。

**`.tar.gz` 后缀是两层东西叠出来的**：

1. `tar` 先把一堆文件**捆成一个** `.tar`（只捆，**不会变小**）
2. `gzip` 再把这个 `.tar` **压小**，变成 `.tar.gz`（方便传输）

所以解压也是两步，`-xzf` 一次性做完。

**参数逐字拆**（拿本次这条举例）：

```bash
tar -xzf 文件名.tar.gz -C 目标文件夹
```

| 片段          | 全称         | 作用                                    |
| ----------- | ---------- | ------------------------------------- |
| `-x`        | extract    | **解开**（反过来打包是 `-c`，create）            |
| `-z`        | gzip       | 走 gzip 解压（因为文件是 `.gz` 结尾）             |
| `-f`        | file       | **后面紧跟文件名**                           |
| `-C 目录`     | directory  | 解压到这个目录（**大写** C，小写 `-c` 是"打包"，别混）     |
| `-v`        | verbose    | 显示过程（可选，想看进度就加）                       |
| `-t`        | list       | **只列出包里有什么，不解压**（想先看看再决定就加它）          |

> ⚠️ **`-f` 必须挨着文件名**——它是这一串里唯一"要吃参数"的选项，所以习惯上把它放最后写成 `-xzf 文件名`。写成 `-fxz` 就废了。

**为什么 Windows 的 cmd 里能用 `tar`**：Win10 17063 之后系统自带了（bsdtar），不用额外安装。

**三个常见坑**：

| 现象                              | 原因                    | 解法                                  |
| ------------------------------- | --------------------- | ----------------------------------- |
| 报找不到文件 / 参数不对                   | 路径里有空格被截断             | 整个路径用**英文双引号**包起来                   |
| `-C` 报目录不存在                     | 目标文件夹还没建              | 先 `mkdir`（就是上一步那条命令）                |
| 解压完文件散了一地                       | 没加 `-C`，解在了当前目录       | 加 `-C 目标目录`；拿不准就先 `tar -tzf` 看看里面结构 |

**练习（在 playground 里安全地玩一遍）**：

```bash
cd C:\Users\10061\WorkBuddy\Claw\invsys\playground
tar -czf demo.tar.gz hello-server.js encode-test.js   # 打包+压缩
tar -tzf demo.tar.gz                                  # 只看里面有什么
mkdir extract-demo
tar -xzf demo.tar.gz -C extract-demo                  # 解压进去
dir extract-demo                                      # 确认文件出来了
```

##### 如果报 `Failed to open`（今天真实踩到）

先看看磁盘上这个文件**到底叫什么**：

```bash
dir *.gz
```

这次的真相是：第 1 步打包时把 `demo.tar.gz` 敲成了 **`demo.ter.gz`**（`a` 打成了 `e`），文件其实打包成功了，只是名字错了；第 5 步按"以为的名字"去找，自然找不到。

修法（任选一种）：

```bash
ren demo.ter.gz demo.tar.gz      # 改成正确的名字（顺手练一下 ren 命令）
tar -xzf demo.tar.gz -C extract-demo
```

##### 两种报错的关键词不一样（已在 Windows 自带的 tar 上实测）

| 报错原文                            | 哪一步出问题                            |
| ------------------------------- | --------------------------------- |
| `Error opening archive: Failed to open 'xxx'` | **压缩包**：文件名或路径不对                  |
| `could not chdir to 'xxx'`      | **`-C` 的目录**：目录不存在                |

> `chdir` = **ch**ange **dir**ectory（切换目录）。`tar` 解压前要先进到 `-C` 指定的目录里，进不去就报这个。认住这两个关键词，报错一看就知道卡在哪一步。

##### 根治办法：文件名别手敲，用 Tab 补全

在 cmd 里敲到 `tar -xzf demo` 时按 **Tab 键**，系统会自动把文件名补全成 `demo.ter.gz`（哪怕它是错的，也能补全——这正是你发现拼错的机会）。有多个同名开头的文件时，连续按 Tab 在候选之间切换。

**这一招能消灭绝大部分拼写错误，比事后 `dir` 排查快得多。**

> **FDE 视角**：客户现场（服务器、内网机、堡垒机后）常常**没有图形解压工具**，`tar` 是命令行下唯一能用的。交付补丁包、打包日志回传、做备份，全靠它。**动手前先用 `tar -tzf` 看一眼包里结构**，能避免把文件散得到处都是——这是老手和新手的分水岭。

> 如果第 6 步查到的 ABI 不是 137，把链接里的 `v137` 换成你查到的数字。

**验证这一关过了没**：

```bash
node -e "const db=require('better-sqlite3')(':memory:'); db.exec('create table t(a)'); db.prepare('insert into t values(?)').run(42); console.log('better-sqlite3 OK:', db.prepare('select a from t').get().a)"
```

看到 `better-sqlite3 OK: 42` 就成功了。

### 7.4 启动系统

**必须先站在项目目录里**（⚠️ 今天真实踩到的报错就是忘了这一步）：

```bash
cd C:\Users\10061\WorkBuddy\Claw\invsys
npm start
```

浏览器 <http://localhost:3000> → `admin` / `123456` 登录 → 看到 5 条物资、4 个客商。

#### ⚠️ 报 `ENOENT ... Could not read package.json`（今天真实踩到）

**现象**：

```
npm error code ENOENT
npm error path C:\Users\10061\package.json
npm error enoent Could not read package.json: Error: ENOENT: no such file or directory
```

**原因**：**你没有进到项目目录**。看报错里的 `path` 那一行——它写的是 `C:\Users\10061\package.json`，说明 npm 是在你的**家目录**里找的，那儿当然没有 `package.json`。

> 命令行窗口刚打开时，默认就停在 `C:\Users\10061>`。**提示符里 `>` 前面那一串，就是你此刻站的位置**，它每一秒都在告诉你，敲命令前瞄一眼就够了。

**为什么 `npm start` 这么依赖位置**：

1. `npm start` 会在**当前目录**找 `package.json`
2. 找到后读里面的 `scripts.start` 字段（本项目是 `"start": "node server.js"`）
3. 然后执行它

找不到 `package.json` → 它没有"启动什么"的信息 → 报 ENOENT。

**三步不迷路**：

```bash
cd C:\Users\10061\WorkBuddy\Claw\invsys   # 1. 进项目目录
cd                                        # 2. 不带参数，确认自己站对了
npm start                                 # 3. 再启动
```

> **懒人办法**：直接**双击项目里的 `启动系统.bat`**。它的第二行 `cd /d "%~dp0"` 就是"先切到我自己所在的目录"，所以双击永远不会站错位置，还会顺手帮你打开浏览器。

| 报错关键词                    | 含义                          |
| ------------------------ | --------------------------- |
| `ENOENT`                 | **E**rror **NO** **ENT**ry —— 找不到这个文件或目录 |
| `Could not read package.json` | npm 找不到项目说明书           |
| 报错里的 `path` 那一行         | **看它**，就知道命令是在哪个目录下找的      |

---

## 常见坑速查

| 现象                                                             | 原因                                | 解法                                                        |
| -------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------- |
| `node 不是内部或外部命令`                                               | PATH 没配好 / 没重开命令行窗口               | 检查 PATH，**关掉命令行重开**                                       |
| 装完 `node -v` 还是 22.22.2                                        | 你在 WorkBuddy 终端里，内置版优先            | 用 `where node` 确认；在自己开的 cmd 里验证                           |
| 安装器卡在下载 VS 工具                                                  | 第 5 屏没取消勾选                        | 取消安装即可，Node 已装好                                           |
| 官网下载慢/失败                                                       | 网络原因                              | 用 npmmirror 的 zip 绿色版（见第 3 步）                             |
| `NODE_MODULE_VERSION 127` 报错                                   | 换 Node 后原生模块没重装                   | 走第 7 步                                                    |
| `EADDRINUSE :::3000`                                           | 端口被占                              | 关掉旧服务，或 `set PORT=3001 && npm start`                      |
| `bad option: --xxx`（跑 `-e` 命令时）                                | `-e` 和代码之间写了 `=` 或粘连              | `-e` 后面打**普通空格**再接引号                                      |
| `ReferenceError: xxx is not defined` / `SyntaxError`（命令明明看着没错） | 中文输入法的全角字符混进命令（空格/引号/横杠/点）        | 输入法切英文重敲；或把代码写进 `.js` 文件用 `node 文件名` 跑                    |
| REPL 里敲命令报 `Uncaught SyntaxError`                              | 你在 `>` 提示符的 JS 环境里，不是 cmd         | 敲 `.exit` 退回 cmd                                          |
| 浏览器显示一串怪汉字（乱码）                                                 | 字节是 UTF-8 但被按 GBK 解码，缺 charset 声明 | 服务端加 `Content-Type: ...; charset=utf-8`（见 6.5）            |
| 中文显示成 `???` 或 `�`                                              | 文件被存成了 ANSI/GBK                   | 记事本"另存为" → 编码选 **UTF-8**                                  |
| cmd 里中文乱码（网页正常）                                                | 终端代码页是 936（GBK）                   | cmd 里敲 `chcp 65001`                                       |
| 删文件报 `拒绝访问`                                                    | 文件被某个进程打开着（常是没退干净的服务）             | `netstat -ano` 查 PID → `taskkill /PID xxx /F` → 再删（见 7.2） |
| 删文件报 `系统找不到指定的文件`                                              | 目标**本来就不存在**（已经删过了 / 站错目录了）         | `cd` 确认位置 + `dir 目标名` 确认存在性；不存在就直接跳过（见 7.2 补充二）   |
| 建文件夹报 `子目录或文件 xxxxx 已经存在`                                       | 同名文件夹已经在（重复执行了）                     | 同样是非幂等命令的重复执行，跳过即可                                   |

---

## 术语小抄

| 词                | 意思                                            |
| ---------------- | --------------------------------------------- |
| **LTS**          | Long Term Support，长期支持版，企业项目默认选它              |
| **ABI**          | 二进制接口号，Node 大版本一一对应，原生模块必须匹配                  |
| **原生模块**         | 用 C++ 写的 Node 扩展（如 better-sqlite3），需要编译或有预编译包 |
| **预编译包**         | 作者提前编译好的二进制，下载即用，免去本地编译                       |
| **PATH**         | 系统查找命令的目录清单                                   |
| **npm registry** | npm 的包仓库地址，可换成国内镜像加速                          |
| **nvm**          | Node 版本管理器，可在一台机器上切换多个 Node 版本（以后再学）          |

---

## 完成作业：把四条命令的输出发给我

装完后，在**你自己开的 cmd** 里执行这四条，把结果贴过来：

```bash
node -v
npm -v
where node
node -p "process.versions.modules"
```

我再带你走第 7 步重装依赖、把系统跑起来。中间任何一步报错，**只贴报错第一行**给我。
