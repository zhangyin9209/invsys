# 第9天 实战记录：DeepSeek 账号开通 + API 首次调用验证（2026-12-02）

## 一、背景与目标

阶段 6.1（DeepSeek API 接入 + function calling）的前置工作：从零开通 DeepSeek 开放平台账号，拿到可用的 API Key，并用最小调用验证全链路。用户明确"没有账号和 API Key，可以充值"。

## 二、需求转化过程（用户小白问题 → 可执行步骤）

用户原始问题："没有 deepseek 账号和 api key，可以充值，讲解步骤吧"

拆成五步，每步带预期现象和卡住怎么办：
1. 进开放平台注册 —— 强调 `platform.deepseek.com` 与聊天版 `chat.deepseek.com` 是两套体系
2. 实名认证 —— 充值的硬前提，不实名则充值/创建 Key 按钮灰色
3. 充值 —— 建议 ¥10 试水；余额不过期、可退款，充小金额无风险
4. 创建 API Key —— `sk-` 开头，只显示一次，当场复制
5. curl 验证 —— 看到 200 JSON 回复即全链路通

## 三、踩坑记录

### 坑 1：Windows 下 curl 内联中文 → JSON 解析失败

- **现象**：按教程用 `-d '{"messages":[{"role":"user","content":"你好"}]}'` 调用，返回：
  `{"error":{"message":"Failed to parse the request body as JSON: messages[0].content: invalid unicode code point at line 1 column 74","type":"invalid_request_error"}}`
- **根因**：Git Bash（MINGW64）跑在 Windows 上，命令行里内联的中文按系统本地编码（GBK）传给 curl，DeepSeek 服务端要求 JSON 必须是 UTF-8，编码对不上 → 服务端 JSON 解析器报错。
- **定位方法（重要）**：返回的是**服务端业务错误 JSON**（有 `request_id`），而不是 401/402 —— 说明 Key 和余额都没问题，**只是请求体编码问题**。别去折腾 Key。
- **铁律**：Windows 命令行里给 API 发非 ASCII 字符（中文/emoji），不要内联在 `-d` 里；要么换英文测，要么写成 UTF-8 文件用 `curl -d @body.json`。这条对所有 API 通用。
- **修复**：把 `"你好"` 换成 `"hello"` 立刻通过。

### 坑 2（正面经验）：502/500 之外，先看错误类型再动手

这次如果看到 JSON 错误就慌着重建 Key，会白折腾半天。排障顺序应该是：
`401 → Key 问题` / `402 → 余额问题` / `400 或 JSON 解析错误 → 请求体问题` / `429 → 频率问题`。

### 坑 3（信息源冲突）：模型名以实测为准

搜索结果有说 `deepseek-chat` / `deepseek-reasoner` 已于 2026-07 弃用，改用 `deepseek-flash` / `deepseek-v4-pro`。但本次实测：`model: "deepseek-chat"` 调用成功，返回的 `model` 字段是 `deepseek-flash` —— 说明 `deepseek-chat` 作为兼容别名仍可用，自动路由到 flash。
**结论：以后配 Dify 时用实测通过的 `deepseek-chat`，不要被网上的"弃用"说法带偏。**

## 四、可复用验证命令

```bash
# 英文版（Windows 下最稳）
curl https://api.deepseek.com/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-你的key" \
  -d '{"model": "deepseek-chat", "messages": [{"role": "user", "content": "hello"}]}'
```

中文版：把请求体写入 UTF-8 编码的 `body.json`，再用 `-d @body.json`。

## 五、路线决策：Dify Cloud vs 本地 Docker 部署

| 维度 | Cloud（Sandbox 免费） | 本地 Docker 社区版 |
|---|---|---|
| 上手 | 注册即用 | Docker + 7 个容器，2~4 小时起 |
| 费用 | $0；自带 Key 绕开消息额度 | 软件免费，2C4G 起（推荐 4C8G） |
| 免费档限制 | 5 应用 / 50 文档 / 50MB 知识库 —— 学习够用 | 无平台额度限制 |
| 数据 | 在 Dify 服务器 | 在自己电脑 |
| 维护 | 零 | 升级/排障每月都要操心 |
| FDE 价值 | 直接对应 JD 的"Dify 平台交付" | 加分项（私有化部署经验） |

**决策：云版先行，本地部署记为后续可选课。** 理由：当前短板是需求转化与 Agent 实现，不是运维；先用云版把应用跑起来，配置经验两边通用。

## 六、验收结果（2026-12-02）

- 账号注册、实名认证、¥ 充值、API Key 创建：全部完成
- curl 验证：返回 `role: assistant`，`content: "Hello! How can I help you today?"`，`finish_reason: "stop"`，`usage.total_tokens: 14`
- 结论：账号 → 余额 → Key → 模型调用全链路通，可直接进入 Dify 配置

## 七、下一步

Dify Cloud 注册 → 设置里配 DeepSeek 模型供应商 → 建第一个聊天助手验证。本地 Docker 部署暂缓，等第一个应用跑通后再评估。
