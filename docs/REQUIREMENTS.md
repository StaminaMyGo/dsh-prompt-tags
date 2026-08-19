# dsh-prompt-tags —「常用提示词标签」插件 · 需求细化 v0.1

> 面向 DeepSeek Harness Web GUI 的常用提示词快捷标签插件。
> 本文档 = 需求细化（阶段 1） + 代码方案（阶段 2），以用户确认为准。

---

## 1. 背景与目标

在 DSH Web GUI 的对话输入框中，用户常重复输入同样的提示词（如「总结要点」「翻译成英文」「代码审查」）。
本插件在**对话框上栏**新增一条**标签栏**：

- 常用提示词以**标签简写**常驻显示（最多 5 个，其余收进「更多」）；
- 点击标签即把提示词**填入输入框**；
- 支持**添加 / 排序 / 删除 / 编辑**，数据**持久化**（重启不丢）。

## 2. 名词约定

| 名词 | 含义 |
| --- | --- |
| 对话框上栏 | 输入框上方的整行区域（GUI 挂载点 `conversation.input.dock`） |
| 标签 / 胶囊（chip） | 一条常用提示词的简写展示单元 |
| 简写（label） | 胶囊上显示的短文本，自动生成、可自定义 |
| 更多菜单 | 容纳第 6 个及之后标签的浮层，点击「更多」**向上**展开 |
| 「原声按钮」 | 按需求描述解读：本插件新增的**原生风格按钮**（标签栏右上角「＋」= 添加入口） |

## 3. 功能需求

### F1 标签栏（对话框上栏）

- 常驻一行，位于输入框（composer 卡片）正上方。
- **左侧**：标签胶囊，**最多显示 5 个**；第 6 个起自动进入「更多」；显示顺序 = 用户的排序结果。
- **右侧**：「＋」添加按钮（原生风格，即需求中的"原声按钮"）。
- **空状态**：无任何标签时，整行只保留一个「＋ 添加常用提示词」入口按钮，保证功能可发现。

### F2 添加提示词

- 点击「＋」→ 弹层**向上展开**（覆盖在标签栏上方的消息区），包含：
  1. 多行文本框：粘贴/输入常用提示词（必填）；
  2. **简写预览**：随输入实时自动生成（规则见 F4），可手动改写；
  3. 按钮：完成 / 取消。
- 校验：文本非空；**去重**（与已有提示词完全一致时提示）；长度上限 2000 字符；条数上限 200。
- 点「完成」→ 新标签追加到**列表末尾** → 立即出现在标签栏（未满 5 个时可见）。

### F3 点击插入（核心动作）

- 点击任一标签（或更多菜单项本体）→ 该提示词填入输入框草稿。
- **决策点（需确认）**：默认**覆盖**当前草稿（输入框机器支持撤销，误操作可 Ctrl+Z）；备选为「追加到末尾」。

### F4 简写自动生成

- 规则（纯文本算法，v1 不用 LLM）：取提示词**首行** → 去首尾空白 → 压缩连续空白 → **截取前 8 个字符** → 超出加「…」。
- 示例：`请用中文回答我的问题` → `请用中文回答…`；`Summarize the key points` → `Summarize…`；`翻译成英文` → `翻译成英文`。

### F5 排序

- 可见胶囊：**拖拽排序**（HTML5 DnD，桌面可用）。
- 更多菜单内：每项提供 **上移 / 下移** 按钮。
- 排序结果持久化（以数组序为唯一顺序）。

### F6 更多菜单

- 当标签数 > 5 时，标签栏末尾显示「更多 (N)」按钮。
- 点击 → 菜单**向上展开**（绝对定位 `bottom: 100%`，浮于消息区之上，z-index 高于消息内容）。
- 菜单项 = 第 6 个及之后的标签：简写 + 悬停显示完整提示词（title）；每项操作：上移 / 下移 / 编辑 / 删除。
- 点击菜单项本体 = 填入（同 F3）。
- 点击外部或按 Esc → 关闭；打开「更多」时点击「＋」互斥切换。

### F7 删除与编辑

- 可见胶囊：悬停出现「×」→ 直接删除（无二次确认，随时可重加）。
- 更多菜单内：编辑（复用添加弹层，预填原文与简写）/ 删除。
- 删除、编辑即时持久化。

### F8 持久化

- **Host 侧** JSON 文件：`$DSH_HOME/data/prompt-tags.json`（DSH_HOME 缺省 `~/.dsh`）。
- 结构：`{ "version": 1, "tags": [ { "id", "text", "label" } ] }`，数组序 = 显示序。
- **原子写**（临时文件 + rename），损坏或缺失 → 按空列表重建，不崩溃。
- 跨会话、跨重启保留。

## 4. 非目标（v1 不含）

- LLM 智能摘要生成简写；标签自动发送/定时；多工作区差异化标签集；导入导出；移动端触摸拖拽（移动端可用更多菜单的上移/下移代替）。

## 5. 边界与异常

- 输入区被 takeover（如提问面板）时标签栏随 dock 一并隐藏（GUI 语义自带）。
- 服务端对请求做校验与限长（text ≤ 2000、label ≤ 16、条数 ≤ 200），请求体必须是合法 JSON。
- 写操作单进程内串行（写队列）；本地单机使用，不做多实例锁。
- 网络/API 失败：客户端内联提示「保存失败」，不阻塞输入框使用。
- 插入动作不发送消息，仅填草稿；用户仍可编辑后手动发送。

---

## 6. 代码方案（阶段 2 生成）

### 6.1 插件形态与目录

外部 bundle 插件，**完全参照本机已验证的 dsh-super-injector 模板**（同构：host tsc + client tsdown + webServer 私有 API + 同源 fetch）：

```
dsh-prompt-tags/
├─ package.json            # @dsh-external/dsh-prompt-tags；dsh.client 清单；exports ./client
├─ tsconfig.json           # 编译 host src/ → lib/
├─ tsdown.config.ts        # client bundle → lib/client.js（ModuleLoader 包装）
├─ scripts/build.sh        # junction link DSH_CHECKOUT 依赖 + tsc（dev_build_plugin 调用）
├─ src/
│  ├─ index.ts             # host：webServer 路由 + JSON 持久化
│  └─ client/
│     └─ index.tsx         # client：conversation.input.dock 注册 + 标签栏 UI
├─ cordis.patch.yml        # bundle 装配声明
├─ docs/REQUIREMENTS.md    # 本文档
└─ README.md               # 开源说明（中文）
```

### 6.2 Host（`src/index.ts`）

- `inject: ['webServer']`；`ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: '/prompt-tags/api', handler }))`。
- 私有 JSON API：
  - `GET /list` → `{ ok, tags }`
  - `POST /add` `{ text, label? }` → `{ ok, tag }`（服务端自动生成简写，含去重/限长校验）
  - `POST /remove` `{ id }`
  - `POST /move` `{ id, dir: -1 | 1 }`
  - `POST /update` `{ id, text, label }`
- 持久化：`$DSH_HOME/data/prompt-tags.json`，启动时加载，每次变更原子写（tmp+rename），写队列串行。
- 安全：仅本机 GUI 使用（与 injector 同级别）；请求校验防脏数据。

### 6.3 Client（`src/client/index.tsx`）

- `inject: ['slots']`；React 组件（`require('react')` + `React.createElement`，与 dsh-vision-router 客户端同法）。
- 注册 `conversation.input.dock`：`{ name: 'conversation.input.dock', id: 'prompt-tags', order: 30 }`（queue 之后、紧贴输入卡）。
- 组件 `PromptTagsBar`：
  - 本地 state 持有 tags 与弹层开关；增删改通过同源 `fetch('/prompt-tags/api/…')` 与 host 同步。
  - 布局：flex 行 = 左「胶囊 ×5 + 更多(N)」、右「＋」。
  - 更多菜单 / 添加弹层：`position: absolute; bottom: 100%` **向上展开**，配色用 `--dsw-alias-*` 语义令牌 + 兜底值（兼容深浅主题）。
  - 点击胶囊 → `props.inputActions.setDraft(tag.text)`（官方写入通道，可撤销）。
  - 拖拽排序（HTML5 DnD）+ 更多菜单内上移/下移；悬停 × 删除；编辑复用添加弹层。
  - 操作失败 → 内联提示。

### 6.4 构建与验证

1. `dev_build_plugin`（tsc + tsdown 产出 lib/）→ `dev_inject_plugin` 注入 web profile（免重启生效）。
2. GUI 手工验证清单：添加 / 简写生成 / 5+1 更多 / 排序 / 插入草稿 / 删除 / 编辑 / 重启后持久化。
3. `dev_uninject_plugin` 卸载即净（验证无残留）。
4. 全部通过后：源码移至 `F:\dsh-prompt-tags` → `git init` → `gh repo create StaminaMyGo/dsh-prompt-tags --public --source . --push` 开源。

## 7. 需求确认结果（已拍板 ✅ 2026-08）

1. 「原声按钮」= 标签栏右上角新增的原生风格 **「＋」添加按钮** —— 确认。
2. 点击标签 = **覆盖**当前草稿（可撤销）—— 确认。
3. 标签集**全局一份**（所有会话共享）—— 确认。
4. GitHub 公开仓库 `StaminaMyGo/dsh-prompt-tags`，落位 `F:\dsh-prompt-tags`，MIT —— 确认。

> 阶段 3 实测结论：host API 全链路（增/删/移/改/去重/限长）通过；GUI 标签栏（5+1 更多/点击填入/添加弹层/悬停删除/拖拽排序）经页面实测全部正常；数据 UTF-8 持久化正确。
