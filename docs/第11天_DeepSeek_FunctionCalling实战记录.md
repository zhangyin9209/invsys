# 第11天 实战记录：DeepSeek Function Calling 真大脑（阶段 6.1 通关，2026-12-02）

## 一、背景与目标

阶段 6.1 核心：把假大脑（正则判意图 + 抠物资名 + 固定 SQL）升级成真大脑——由大模型判断调哪个函数、填什么参数，代码只负责执行函数 + 把结果回喂给模型说人话。三类库存问题：库存、流水、单据。

产物：`playground/ai_brain.js`。

## 二、需求转化过程（假大脑 → 真大脑）

| 环节 | 假大脑（第8天） | 真大脑（本次） |
|---|---|---|
| 判意图 | 正则 `/库存|还有多少/` | 模型看 `tools` 的 description 自己选 |
| 抠参数 | 正则遍历物资名 `includes` | 模型填 `function.arguments` 的 `materialName` |
| 查库 | 固定 SQL | 三个查询函数，模型决定调哪个 |
| 组织语言 | 代码 `join('；')` 拼字符串 | 模型自然语言生成 |

**关键转化决策**：假大脑的三个查询函数（answerStock/answerLog/answerBill）**直接复用**，但要改造——返回值从"拼好的中文句子"改成**结构化 JSON 对象**。原因：结果要回喂给模型二次加工，给 JSON 它好组织语言，给拼好的句子反而束手束脚。

## 三、架构：两轮调用（核心认知）

```
第1轮：用户问题 + tools清单 → DeepSeek → tool_calls{name, arguments}
        ↓ 代码执行函数（查 SQLite）
第2轮：messages=[user, assistant(带tool_calls), tool(带tool_call_id)] → DeepSeek → 自然语言回答
```

这是 function calling 的铁律流程，跟普通聊天（单轮）完全不同。

## 四、踩坑记录

### 坑 1：Node 版本 ABI 冲突（环境坑）

- **现象**：`node -e "require('better-sqlite3')"` 报 `NODE_MODULE_VERSION 137 vs 127`，`ERR_DLOPEN_FAILED`。
- **根因**：电脑上有两个 Node——`C:\Program Files\nodejs\node.exe` 是 v24（NODE_MODULE_VERSION 137），WorkBuddy 内置的是 v22（127）。better-sqlite3 是按 v24 编译的，用 v22 跑就 ABI 不匹配。而且 PATH 里 v22 优先，直接敲 `node` 会命中错的那个。
- **铁律**：这个项目跑脚本一律用完整路径 `& "C:\Program Files\nodejs\node.exe" ...`，绕开 PATH 优先级。
- **教训**：装了多个 Node 时，`node --version` 显示哪个不代表依赖是按哪个编译的，报 ABI 错误就想这个。

### 坑 2：API 文档链接失效 + 模型名以实测为准

- **现象**：官方旧链接 `api-docs.deepseek.com/guides/function_calling` 404，新地址是 `/guides/tool_calls/`。
- **信息源冲突**：新文档示例用 `deepseek-flash` / `deepseek-v4-pro`，但第9天实测 `deepseek-chat` 兼容别名可用（自动路由）。
- **结论**：代码里用实测通过的 `deepseek-chat`，不被文档的新模型名带偏。

### 坑 3：function calling 三个格式铁律（写错就报错/重复调用）

1. **arguments 是 JSON 字符串**：`tc.function.arguments` 返回 `{"materialName":"A4复印纸"}` 这样的**字符串**，必须 `JSON.parse` 才能用。
2. **第二轮 messages 要三条齐全**：原始 user + 模型第一轮 assistant 消息（原样 push）+ `role:tool` 结果消息（带 `tool_call_id: tc.id`）。少一条模型会重复发起调用。
3. **关掉思考模式**：body 里带 `thinking: {type: 'disabled'}`，V3.2+ 默认思考可能影响 tool call 稳定性。

### 坑 4：Key 不能写死在代码里（安全铁律）

- 作品集仓库是公开的，Key 写进代码一 push 就泄露。
- **方案**：项目根目录建 `.env` 写 `DEEPSEEK_API_KEY=sk-xxx`，代码极简解析（不装 dotenv），`.gitignore` 加 `.env`。再附一个 `.env.example` 模板（不含真 Key）方便复现。

### 坑 5（正面经验）：模型自带业务推理

- 实测问"A4复印纸还有多少库存"，模型拿到 `qty: -3` 后**主动提醒**"负库存，说明账面数量已出超，建议核对流水或入库单"——这个提醒不是预设的，是模型根据数据自己推理的。
- **认知**：function calling 不只做"翻译"，把结构化数据交给模型，它能做简单的业务判断和异常提示，这是比假大脑强的地方。

## 五、可复用代码骨架

```js
// 工具映射：模型报名字 → 代码找函数
const toolMap = { getStock, getLog, getBill };

async function callDeepSeek(messages) {
  const resp = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: 'deepseek-chat', messages, tools, thinking: { type: 'disabled' } })
  });
  return (await resp.json()).choices[0].message;
}

async function ask(question) {
  const messages = [{ role: 'user', content: question }];
  const first = await callDeepSeek(messages);
  if (!first.tool_calls?.length) return first.content;   // 没触发工具，直接回答
  messages.push(first);                                   // 原样放回 assistant 消息
  for (const tc of first.tool_calls) {
    const args = JSON.parse(tc.function.arguments || '{}');
    const result = toolMap[tc.function.name](args.materialName);
    messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
  }
  return (await callDeepSeek(messages)).content;          // 第2轮说人话
}
```

## 六、最终验收（2026-12-02，真实 API 调用）

| 问题 | 模型选的工具 | 判定 |
|---|---|---|
| A4复印纸还有多少库存 | `getStock` + 抠出"A4复印纸" | ✅ 并自带负库存提醒 |
| 冷轧钢板最近有什么流水 | `getLog` + 抠出"冷轧钢板" | ✅ |
| 最近的入库单有哪些 | `getBill`（无参数） | ✅ |
| 你好 | 不调工具，直接回答 | ✅ 兜底正确 |

- 交互模式（`node ai_brain.js` 无参数）可用，输入 quit 退出
- 命令行单次模式（`node ai_brain.js "问题"`）可用
- `node --check` 语法检查通过

## 七、可复用套路（求职复盘提炼）

1. **规则版 → 模型版转化法**：先做出规则版（假大脑）跑通业务逻辑，再把"判意图/提参数"环节替换成模型，业务函数直接复用、只改返回值格式为结构化数据。这个套路对任何"给系统加 AI"的需求都适用。
2. **function calling 两轮铁律**：user → tool_calls → 执行 → tool 回喂 → 自然语言，messages 三条齐全、arguments 先 parse、tool_call_id 不能丢。
3. **密钥管理三件套**：`.env` 存真 Key + `.gitignore` 排除 + `.env.example` 模板，代码里极简解析读环境变量。
4. **FDE 价值**：这就是 JD 里"LLM/Agent 应用交付、API 集成"的实操——把客户业务函数暴露成工具让模型调用，是最典型的 Agent 交付形态。
