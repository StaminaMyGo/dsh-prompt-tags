# dsh-prompt-tags 常用提示词标签

DeepSeek Harness Web GUI 插件：在**对话框上栏**提供常用提示词快捷标签栏——常用提示词以标签简写常驻，点击即填入输入框；支持添加、排序、更多菜单、删除与持久化。

![功能展示](docs/mockup.png)

## 功能

| 功能 | 说明 |
| --- | --- |
| 添加提示词 | 点击标签栏右侧 **「＋」**，弹层向上展开；粘贴常用提示词 → 标签简写**自动生成**（可手动修改）→ 完成 |
| 标签简写 | 自动截取提示词首行前 8 个字符（超出加 …），如 `请用中文回答我的问题` → `请用中文回答…` |
| 最多显示 5 个 | 标签栏左侧最多展示 5 个标签，第 6 个起自动收进「更多」 |
| 更多菜单 | 点击 **「更多 (N)」** 向上展开，显示剩余标签（悬停可见完整提示词），每项支持 上移 / 下移 / 编辑 / 删除 |
| 点击填入 | 点击标签即把提示词**填入输入框草稿**（覆盖当前草稿，输入框支持 Ctrl+Z 撤销） |
| 排序 | 可见标签**拖拽排序**；更多菜单内可上移/下移；顺序持久化 |
| 删除 | 悬停标签出现 **×** 直接删除 |
| 持久化 | 数据存于 `$DSH_HOME/data/prompt-tags.json`（原子写入），跨会话、跨重启保留 |

## 安装

> 前置：DeepSeek Harness（`dsh web` 环境），Node.js ≥ 22。

### 方式一：super-injector 运行时注入（推荐，免重启）

```bash
# 1. 构建（host tsc + client tsdown）
#    需要 DSH_CHECKOUT 指向 dsh 源码检出目录
DSH_CHECKOUT=<dsh-checkout> bash scripts/build.sh   # host → lib/index.js
npm run build:client                                 # client → lib/client.js

# 2. 在注入器环境内注入（dev_inject_plugin <本目录>），或：
dsh plugin --profile web add <本目录>
```

注入后刷新 Web GUI 页面，输入框上方即出现标签栏。

### 方式二：bundle 装配（重启生效）

将包放入可解析的 node_modules 位置，并在 profile 的 bundle patch 中插入 `cordis.patch.yml` 声明的插件行（`id: dsh-prompt-tags`）。

## 使用

1. 点击 **＋** → 粘贴常用提示词 → 简写自动生成 → **完成**。
2. 点击标签 → 提示词填入输入框（可继续编辑后发送）。
3. 超过 5 个标签后出现 **更多 (N)**，点击向上展开查看/管理其余标签。
4. 悬停标签出现 × 可删除；拖拽标签可排序。

## 数据与私有 API

- 存储文件：`$DSH_HOME/data/prompt-tags.json`，结构 `{ "version": 1, "tags": [{ "id", "text", "label" }] }`（数组序 = 显示序）。
- Host 私有 API（`/prompt-tags/api`，同源 JSON）：

| 端点 | 方法 | 请求体 | 说明 |
| --- | --- | --- | --- |
| `/list` | GET | — | 全部标签 |
| `/add` | POST | `{ text, label? }` | 新增（label 缺省自动生成；去重、≤2000 字符、≤200 条） |
| `/remove` | POST | `{ id }` | 删除 |
| `/move` | POST | `{ id, to }` | 移动到绝对位置（排序） |
| `/update` | POST | `{ id, text?, label? }` | 编辑 |

## 开发

```
src/index.ts          host：webServer 私有 API + JSON 持久化 + 简写生成
src/client/index.ts   client：conversation.input.dock 标签栏（React，React.createElement）
scripts/build.mjs     跨平台构建脚本（junction link 检出依赖 + tsc；Windows/Linux/macOS 均可用）
scripts/build.sh      原 bash 构建脚本（保留兼容）
tsdown.config.ts      client bundle 配置（ModuleLoader 包装，react 走共享模块）
docs/REQUIREMENTS.md  需求细化与设计决策
```

- Host 构建：`npm run build`（自动建 junction 并调用检出目录的 tsc；等价旧命令 `DSH_CHECKOUT=<checkout> bash scripts/build.sh`）。
- Client 构建：`npm run build:client`（tsdown → `lib/client.js`）。
- 客户端注入后**刷新页面**加载新 bundle；改 UI 后可用注入器 `dev_reload_package` 联动刷新。

## 协议

MIT License
