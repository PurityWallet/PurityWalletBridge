# 产品规格：PWC Bridge

与 `input/requirements.md` 保持一致；两者不一致时以需求入口为准。

## 1. 产品

PWC Bridge 是一个浏览器扩展。它本身不是钱包：它与用户的 PWC 钱包（如 PurityWallet）配对一次，之后把网页的请求转给钱包，钱包显示并批准每一个请求。

| 角色 | 说明 |
|---|---|
| 网页 | PWC Client，身份是浏览器给出的 origin |
| 扩展 | REMOTE Client，以委托方身份与钱包配对；从浏览器 API 取得 origin 并报告给钱包 |
| 钱包 | REMOTE Provider，实现委托主体；显示所有弹窗 |
| 中继 | 同机钱包的本机中继，或公共 Nostr 中继；不可信的传输通道 |

## 2. 用户可见的行为

### 2.1 扩展界面

点击工具栏图标打开扩展自己的页面（一个标签页），内容：

- **已配对的钱包**：名称与 `provider_id`；最近一次请求没有得到应答的钱包带“打开钱包”的提示；每个钱包有 Unpair 按钮。
- **配对**：
  1. 选择“本机钱包”（本机中继端口，默认 27180）和/或公共中继（每行一个 `wss://` 地址，默认预填 `wss://relay.bitcoinpurity.org`，可删改），点击 Start pairing。
  2. 界面显示 `pwc-remote:` 链接（可复制）和它的二维码，10 分钟内有效，可取消。
  3. 钱包应答后显示六位核对码，询问“钱包显示的是否相同”，只有 Yes / No 两个按钮，没有默认批准。
  4. Yes：钱包进入列表，网页可以发现它。No：配对作废，并提示用户到钱包里删除该配对。
- 工具栏图标在有钱包未应答时显示 `!` 角标。

扩展不在网页里显示任何内容；批准只发生在钱包里。

### 2.2 对网页

- 合格文档（顶层、安全上下文、`https` 或回环主机的 `http`）在文档开始时和每次 `pwc:requestProvider` 后，收到每个已配对钱包一个 `pwc:announceProvider`。没有配对时一个也没有。
- `provider.request({ method, params })` 的结果、错误都来自钱包；扩展只产生下列错误：

| 错误 | 何时 |
|---|---|
| `INVALID_ARGUMENT` | `method` 不是字符串；`params` 不是 JSON 能表示的对象（函数、循环引用、`Date`、`BigInt` 等） |
| `UNAUTHENTICATED` | 请求来自不合格文档（iframe、不透明 origin、非回环 `http`、非安全上下文） |
| `POLICY_VIOLATION` | `session.requestPermissions`、`psbt.sign`、`message.sign` 在没有用户激活时调用 |
| `PROVIDER_UNAVAILABLE` | 钱包的中继连不上，或钱包 30 秒内未应答；该钱包已不再配对；扩展被重载 |
| `INTERNAL_ERROR` | 扩展内部故障（不带细节） |

- 持有 `events:read` 的文档以 `pwcevent` 收到钱包的事件。
- 用户在钱包里处理完一个网页请求（批准、拒绝或超时）后，网页查询到这个操作结束时，扩展把发起请求的标签页和它的窗口切回前台。依赖网页查询操作状态（`operation.get` 或重发同一请求）；只用事件、不查询的网页不会触发。在 macOS 上会把 Chrome 带回前台；在 Windows 上，系统的防抢焦点机制可能只让任务栏图标闪烁。
- 文档导航、刷新、关闭后，它的委托会话被关闭；授权属于 origin，新文档仍可使用。私密窗口的文档是独立主体，其授权随委托会话结束而消失。

## 3. 目标浏览器

| 阶段 | 浏览器 | 状态 |
|---|---|---|
| 一 | Chrome / Edge（Manifest V3，Chromium 116 及以上） | 已验收 |
| 二 | Firefox 153 及以上（`dist/firefox`） | 已实现，自动化测试通过，待手工验收 |
| 三 | Safari 18.4 及以上，macOS（`dist/safari`，Xcode 外壳工程 `safari/`） | 扩展已构建；外壳工程须在 Mac 上生成，未开始 |
| 四 | Edge（使用 `dist/chrome`） | 已验收（2026-12-11，Windows，经公共中继与另一台电脑上的钱包） |

发布：推送 `v<版本>` 标签后，CI 测试通过即把 `dist/chrome`、`dist/firefox` 分别打成 `pwc-bridge-chrome-v<版本>.zip`、`pwc-bridge-firefox-v<版本>.zip`，发布为 GitHub Release。Chrome、Edge 用“加载已解压的扩展程序”加载；Firefox 的 zip 未经 Mozilla 签名，正式版 Firefox 只能作为临时附加组件加载。Safari 版由用户在 Mac 上用 Xcode 构建。

上架：同一版本的 zip 由用户手动提交到 Chrome 应用商店、Edge 加载项商店（与 Chrome 同一个 zip）和 AMO（公开列出，附源码包）。商店材料在 `store/`，提交步骤见 `docs/tasks/TASK-015.md`。从商店安装的扩展与“加载已解压”的扩展 ID 不同，已有的配对不会带过去，须重新配对。Safari 暂不上架。

## 4. 安全与隐私要求

- origin 只取自 `MessageSender.origin`，顶层判定只取自 `frameId === 0`；消息里的任何字段都不参与这两项判定。
- 传输私钥、配对状态只在扩展 origin 的 IndexedDB；扩展不申请 `storage` 权限，也不写日志。
- 页面只得到每文档新生成的 `uuid`、钱包声明的 `provider_id` 和名称、扩展的图标；配对的公钥不交给页面（否则可跨站追踪用户）。
- 网页加载不会让扩展连接中继：只有文档第一次发请求或用户打开扩展界面时才连接，避免中继观察到用户的浏览节奏。
- 配对只能从扩展自己的页面发起；后台按 `MessageSender.origin` 是否为扩展自身来辨认。

## 5. 不做的事

extension 模式（扩展自己当钱包）、资产展示、交易构造界面、遥测。

## 6. 验收

- 单元测试、端到端测试全部通过（`npm test`、`npm run test:e2e`）。
- BROWSER §10 各项的状态见 `docs/manual-tests.md` 第 1 节。
- 与 PurityWallet 的手工联调见 `docs/manual-tests.md` 第 3 节。

## 7. 未决事项（需要 pwc-spec 或钱包配合）

| 编号 | 问题 | 影响 | 需要 |
|---|---|---|---|
| O-1 | 钱包侧解除配对后，扩展无从得知：REMOTE §7 只在 Client 持有 `events:read` 时才发 `session.expired`，委托方自己的 `client_id` 没有授权；参考实现 `unpair_client` 也不发 | 验收项“钱包里解除扩展配对后，扩展列表里该钱包消失”做不到；该钱包继续被公告，请求以 `PROVIDER_UNAVAILABLE` 失败 | 规范规定钱包结束配对时无条件通知 Client（或对未知 Client 的请求作出可验证的应答） |
| O-2 | `pwc-client-js` 没有本地删除配对的接口：`Pairing.unpair()` 要等钱包应答才删除本地记录 | 钱包离线、已卸载或已单方面解除时，用户无法在扩展里移除它，传输私钥留在 IndexedDB | 库提供“本地忘记配对”的接口 |
| O-3 | 未应答的邀请没有取消接口 | 扩展只能停止显示它；记录最多保留到 10 分钟过期 | 库提供取消邀请的接口 |
| O-4 | 库没有连接状态查询 | “请打开钱包”只能在一次请求超时（30 秒）后提示 | 可选：暴露中继连接状态 |
| O-5 | `remote.paired` 不带图标 | 每个 Provider 的 `icon` 都是扩展的图标 | 可选：规范说明 bridge 模式下 `icon` 的来源 |
| O-6 | 用户激活检查先于钱包的幂等检查（Core §8 第 5 步） | 刷新后自动用同一 `idempotency_key` 重试 `psbt.sign` / `message.sign` 会得到 `POLICY_VIOLATION`，须在用户点击后重试（或用 `operation.get`） | 规范在 §5.2 说明这一点 |
| O-7 | 私密窗口里每个文档各有一个 `private: true` 的委托会话，授权随文档结束而消失（刷新即失效），而不是随整个私密会话 | 符合 §3.3，但比“私密会话期间有效”更严格 | 规范确认这是预期行为 |
| O-8 | 同机钱包改了本机中继端口，而扩展当时没有在运行 | 扩展收不到 `remote.relaysChanged`，该配对失效，只能重新配对 | 规范或钱包给出端口变更后的恢复办法 |
