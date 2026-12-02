# 第10天 实战记录：WSL2 + Docker 环境搭建与镜像加速排障（2026-12-02）

## 一、背景与目标

阶段 6 末期决策里"本地 Docker 部署 Dify"记为后续可选课，先把 Docker 环境备好。目标：从"装好 Docker"到"能拉取并运行第一个容器"，全程在 Windows + WSL2 上排障通关。

这是典型的 **FDE 现场场景**：客户机器上装环境、遇错、定位、解决——比写代码更考验排障思路。

## 二、需求转化过程（用户截图 → 逐步排障）

用户没有明确提问，只发截图 + "wsl2与docker已安装"。把"环境能不能用"拆成四道关卡，逐关验证：

1. **客户端关**：`docker --version` / `docker compose version` —— 截图显示 29.10.1 + v5.8.1，通过
2. **引擎关**：`docker run hello-world` —— 报 npipe 连接失败 → 引擎没启动
3. **协议关**：首次启动弹 Docker Subscription Service Agreement → 个人免费，点 Accept
4. **网络关**：引擎起来后拉取超时 → 配镜像加速 → 成功

每一步都先讲"为什么"，再给命令和预期现象，符合"思路先行、分步给码"。

## 三、踩坑记录

### 坑 1：客户端装好 ≠ 引擎在跑（npipe 连接失败）

- **现象**：`docker version` 正常，但 `docker run hello-world` 报：
  `failed to connect to the docker API at npipe:////./pipe/docker_engine`
- **根因**：Docker Desktop 图形程序没启动，daemon（服务端）没运行。命令行客户端只是"遥控器"，没有服务端接收指令。
- **铁律**：`docker --version` 只能证明客户端装上了；验证引擎必须跑 `docker run hello-world` 或 `docker info`。状态栏鲸鱼图标变绿（Stable）才是引擎就绪。
- **修复**：Win 键搜 "Docker Desktop" 打开，等 1-3 分钟图标变绿。

### 坑 2：首次启动的订阅协议弹窗要不要点

- **现象**：弹出 "Docker Subscription Service Agreement"，用户问"要选择接受吗"。
- **判断**：个人学习 / 小团队免费——条款规定只有 **>250 员工或年收入 >1000 万美元** 才需付费订阅。不绑卡、不扣费。
- **铁律**：个人环境放心点 Accept；公司环境先确认是否触发商业门槛。

### 坑 3：国内直连 Docker Hub 超时（本次核心坑）

- **现象**：
  ```
  Unable to find image 'hello-world:latest' locally
  docker: Error response from daemon: failed to resolve reference "docker.io/library/hello-world:latest":
  failed to do request: Head "https://registry-1.docker.io/v2/library/hello-world/manifests/latest":
  dialing registry-1.docker.io:443 ... connectex: A connection attempt failed ...
  ```
- **根因**：DNS 污染 + 跨境链路丢包/高延迟，直连 registry-1.docker.io:443 超时。注意 `Unable to find image ... locally` 这句**不是报错**，只是说本地没有、准备去远程拉。
- **定位方法**：看到 `dial tcp` / `i/o timeout` / `TLS handshake timeout` 字样 → 网络层问题，别去折腾镜像名或命令语法。
- **修复**：Docker Desktop → Settings → Docker Engine，在 JSON 里加 `registry-mirrors` 数组，Apply & Restart。
- **铁律**：国内用 Docker，镜像加速是**必配第一步**，不是可选项。

### 坑 4（假象）：findstr 过滤导致的"配置没生效"错觉

- **现象**：`docker info | findstr /i "registry mirrors"` 只输出 `Registry Mirrors:` 标题行，下面没有地址。
- **根因**：`findstr` 只匹配含 "registry mirrors" 字样的行，而具体的 URL 行（如 `https://docker.1ms.run/`）不含这个词，被过滤掉了。
- **验证真相**：hello-world 成功拉取并打印 `Hello from Docker!`——这就是配置生效的铁证。想看完整列表，直接跑 `docker info` 往上翻 Registry Mirrors 段。
- **铁律**：`findstr`/`grep` 过滤会制造"信息不存在"的假象；排查配置是否生效时，用程序行为（能否拉取）兜底，别只信过滤后的输出。

## 四、可复用配置与命令

### 镜像加速配置（Docker Desktop → Settings → Docker Engine）

```json
{
  "registry-mirrors": [
    "https://docker.1ms.run",
    "https://docker.m.daocloud.io",
    "https://hub.rat.dev",
    "https://docker.xuanyuan.me"
  ]
}
```

Docker 按顺序尝试，某个失效自动 fallback 到下一个——多源容灾是标准做法。

### 2026-12 实测可用 / 已失效镜像源

| 状态 | 地址 | 备注 |
|---|---|---|
| 可用 | `https://docker.1ms.run` | 毫秒镜像，约 8s，商业服务较稳 |
| 可用 | `https://docker.m.daocloud.io` | DaoCloud 公益，老牌，约 13s |
| 可用 | `https://hub.rat.dev` | 约 9s |
| 可用 | `https://docker.xuanyuan.me` | 轩辕免费版，约 24s；限流每小时 100 次 |
| 已失效 | `hub-mirror.c.163.com` | 网易停止同步 |
| 已失效 | `mirrors.ustc.edu.cn` / 清华 TUNA | 旧公共加速已关停 |
| 已失效 | `registry.docker-cn.com` | 官方中国镜像早已关停 |
| 内网专用 | `mirror.ccs.tencentyun.com` | 仅腾讯云内网可访问 |

**注意**：镜像源失效很快，配置前搜当月实测清单，别照抄老教程。

### 验证命令

```cmd
docker --version
docker compose version
docker run hello-world
docker info | findstr /i "wsl operating system"
docker info
```

## 五、最终验收结果（2026-12-02）

- `docker info` 输出 `Kernel Version: 6.18.58.1-microsoft-standard-WSL2` → WSL2 后端确认
- `docker info` 输出 `Operating System: Docker Desktop` → 引擎正常
- `docker run hello-world` 完整打印 `Hello from Docker!` + 四步说明 → 拉取/建容器/输出回传全链路通过
- 状态栏鲸鱼图标绿色 Stable

## 六、可复用套路（求职复盘提炼）

1. **环境类问题分层验证**：客户端 → 引擎 → 协议/权限 → 网络，逐层排除，别一上来乱改配置。
2. **报错文本定性**：`npipe` = 服务没起；`dial tcp/timeout` = 网络；`401/402` = 密钥/余额；`JSON parse` = 请求体。先定性再动手。
3. **区分"信息过滤假象"和"真实故障"**：用程序实际行为兜底验证。
4. **FDE 价值**：这套"装环境 → 看报错 → 定位层级 → 配加速 → 验收"的流程，就是客户现场交付的缩略版，面试可讲。
