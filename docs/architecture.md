# 架构

## 1. 组成

```text
网页（主世界）                内容脚本（隔离世界）            service worker                    钱包
┌──────────────┐  window     ┌──────────────┐  runtime     ┌─────────────────────────┐  REMOTE  ┌────────┐
│ inpage.js    │◄──消息────►│ content.js   │◄──Port─────►│ background.js           │◄─中继──►│ Provider│
│ 页面接口     │  (本文档)   │ 只做中继     │  (本文档)    │ pwc-client-js + 策略检查 │          └────────┘
└──────────────┘             └──────────────┘              └───────────┬─────────────┘
                                                                        │ runtime Port
                                                            ┌───────────▼─────────────┐
                                                            │ ui.html 扩展自己的页面   │
                                                            │ 配对、钱包列表           │
                                                            └─────────────────────────┘
```

| 组件 | 源码 | 运行位置 | 职责 |
|---|---|---|---|
| 页面接口 | `src/inpage/` | 页面主世界，仅顶层文档 | 公告 Provider，`request()` 把 `params` 转成 JSON 文本，派发 `pwcevent`。不持有秘密 |
| 内容脚本 | `src/content/` | 隔离世界，所有 `http(s)` 文档与 frame | 只接受本文档 `window` 的消息；为每个钱包生成本文档的 `uuid`；读取 `navigator.userActivation`；持有本文档的 Port |
| service worker | `src/background/` | 扩展 origin | 从 `MessageSender` 判定主体，执行检查，用 `pwc-client-js` 与钱包通信，管理文档与委托会话的对应 |
| 扩展页面 | `src/ui/` | 扩展 origin 的标签页 | 配对流程、钱包列表、解除配对 |
| 共用 | `src/shared/` | — | origin 判定、JSON 转换、错误形状、消息类型 |

内容脚本注入所有 frame 是为了让不合格文档强行发来的请求得到 `UNAUTHENTICATED`（BROWSER §3.2）；页面接口只注入顶层文档，且只有后台确认文档合格后才会有 Provider 可公告。

## 2. 主体判定

`src/shared/origin.ts` 的 `principalOf(sender)` 是唯一的判定点：

- `sender.frameId === 0`、有 `documentId`、有 `tab`；
- `sender.origin` 是 `https` origin，或主机为 `localhost`、`127.0.0.0/8`、`[::1]` 的 `http` origin；
- `private` 取自 `sender.tab.incognito`。

消息体里的任何字段都不参与判定。安全上下文由内容脚本用 `window.isSecureContext` 把关（非安全上下文的请求在内容脚本处即以 `UNAUTHENTICATED` 结束）。

## 3. 请求的路径与检查顺序

1. 页面接口：`method` 须为字符串，`params` 经 `jsonText()` 严格转换，否则 `INVALID_ARGUMENT`。
2. 内容脚本：附上本文档里该 `uuid` 对应的钱包标识和 `navigator.userActivation.isActive`，经 Port 发给后台。
3. 后台 `perform()`（`src/background/requests.ts`）依次检查：
   1. 文档不合格 → `UNAUTHENTICATED`（此时不连接钱包）；
   2. `method` 不是名称，或 `params` 不是 JSON 对象文本 → `INVALID_ARGUMENT`；
   3. 钱包未配对 → `PROVIDER_UNAVAILABLE`；
   4. 三个会弹窗的方法没有用户激活 → `POLICY_VIOLATION`；
   5. 转发：`Documents.forward()`。
4. 其余检查（Core §8）由钱包完成，结果或错误原样返回。
5. 回到前台：`served()` 为每个文档记下响应里处于 `awaiting_*` 状态的 Operation；之后该文档的某个响应报告同一 Operation 到了终态时，`refocus()` 调用 `chrome.tabs.update(…, { active: true })` 和 `chrome.windows.update(…, { focused: true })`。不需要额外权限。

## 4. 文档与委托会话

`src/background/documents.ts` 的 `Documents`：

- 对应关系 `documentId → 钱包 → delegateId`，每次变化都写入 IndexedDB（键 `bridge/sessions`）。
- 文档第一次请求某钱包时 `remote.openDelegate`，主体为 `{ kind: "web_origin", origin, private }`；同一文档的并发请求共用一次打开。
- 钱包以 `UNAUTHENTICATED` 表示会话已失效时，重开一次并重发一次（BROWSER §7.4 第 5 步）。
- 文档的 Port 断开（导航、刷新、关闭、进入 bfcache）即会话结束：删除对应关系并 `remote.closeDelegate`；之后的响应无处可投递。
- `remote.delegatedEvent` 按 `delegateId` 找到文档，只发给该文档的 Port。

## 5. Service worker 的生命周期

- 浏览器随时可能停止 service worker；内存里的东西都可以从 IndexedDB 重建。Firefox 不支持后台 service worker，同一份 `background.js` 作为非持久后台脚本（event page）运行，空闲后被挂起，同样按下面的方式恢复。
- **延迟连接**：`resume(storage)` 只在文档第一次发请求或扩展页面打开时调用一次（`started()`）。网页加载时的 Provider 查询只读 `bridge/providers` 这份缓存，不连接中继。
- **保活**：有会话的文档和打开着的扩展页面每 20 秒经 Port 发一条消息，使 service worker 不因空闲被停止，事件不致丢失。
- **恢复**：service worker 被停止后，内容脚本在 1 秒后重新连接，这会启动 service worker；`resume()` 找回配对，`bridge/sessions` 找回会话，文档继续使用原来的委托会话。
- **清理**：启动 10 秒后，仍未重新连接的文档的会话被关闭；库里存在而没有文档对应的委托会话也被关闭（例如浏览器重启前留下的）。

## 6. 存储

唯一的存储是扩展 origin 的 IndexedDB 数据库 `pwc-bridge`（对象仓库 `values`，字符串键值），由 `src/background/store.ts` 封装：

| 键 | 写入者 | 内容 |
|---|---|---|
| `pwc/index`、`pwc/invitation/<id>`、`pwc/pairing/<id>` | `pwc-client-js` | 邀请、配对（含传输私钥）、打开的委托会话 |
| `bridge/sessions` | 扩展 | 文档与委托会话的对应 |
| `bridge/providers` | 扩展 | 向网页公告的钱包列表（标识、`provider_id`、名称） |
| `bridge/cancelled` | 扩展 | 用户取消、尚未过期的邀请标识 |

扩展不申请 `storage` 权限，不使用 `localStorage`、cookie；源码中不出现 `console`（单元测试检查）。

## 7. 构建

- `scripts/build.mjs <浏览器>…` 用 esbuild 打包到 `dist/<浏览器>`（`npm run build` 构建 `chrome`、`firefox`、`safari`）：后台与扩展页面为 ES 模块，内容脚本与页面接口为 IIFE（不产生全局变量），语法目标为该浏览器的最低版本；再复制 `platform/<浏览器>/manifest.json` 和共用的 `platform/icons/`。
- 每个包里有 `THIRD_PARTY_LICENSES.txt`：按 esbuild 的 metafile 找出实际打包进去的第三方包，写下名称、版本、许可证和许可文本。许可文本取包目录或其上层（不含本仓库根目录）最近的 `LICENSE`；包里没有的（`qrcode-generator`），取 `scripts/licenses/<包名>.txt`。
- Edge 使用 `dist/chrome`：按 Edge 116 构建的结果与 Chrome 逐字节相同。
- manifest 的差异：

| | Chrome / Edge | Firefox | Safari |
|---|---|---|---|
| 后台 | `service_worker`（模块） | `scripts`（模块，event page） | `service_worker`（模块） |
| 最低版本 | `minimum_chrome_version: 116` | `gecko.strict_min_version: 153.0` | `safari.strict_min_version: 18.4` |
| 其他 | — | 固定扩展 ID `pwc-bridge@puritywallet`（IndexedDB 随 ID 保留）；`data_collection_permissions: none`；扩展页面 CSP 为 `script-src 'self'`，不带默认的 `upgrade-insecure-requests`，以便连接 `ws://127.0.0.1` 的本机中继 | Xcode 外壳工程 `safari/` 包装 `dist/safari`，签名证书不进仓库 |
- `pwc-client-js` 通过 `package.json` 的 `file:vendor/pwc-spec/pwc-client-js` 引用子模块里的源码，其 `@noble/*` 依赖按库自己的版本安装。
- 浏览器差异只放在 `platform/<浏览器>/`；`src/` 共用。

## 8. 测试

| 层 | 位置 | 运行 |
|---|---|---|
| 单元 | `test/unit/`（`node:test`，`fake-indexeddb`） | `npm test` |
| 端到端 | `test/e2e/`（Playwright + Chromium + 演示钱包）；`test/firefox/`（Playwright 测试运行器 + Puppeteer 经 WebDriver BiDi 驱动 Firefox ESR 153，扩展作为临时附加组件安装） | `npm run build:wallet` 后 `npm run test:e2e`（自动下载 Firefox 到 `.cache/browsers`） |
| 手工 | `docs/manual-tests.md`，`examples/test-page/` | — |

## 9. CI/CD

`.github/workflows/ci.yaml`（GitHub Actions 格式），由 Buildkite 流水线通过 `github-actions` 插件执行。插件把每次构建当作推送事件，按 `on.push` 的分支和标签规则决定运行哪些任务。

- `test`：每个分支的推送和 `v*` 标签上运行。用 `git` 从公开地址检出（含子模块）→ 下载 Node.js 22.23.5 并校验 SHA-256 → `npm ci` → 类型检查 → 单元测试 → 构建演示钱包 → 安装 Playwright 的 Chromium 和 Firefox 所需的系统库 → 端到端测试（Chromium 与 Firefox）。
- `release`：只在 `v*` 标签上、`test` 通过后运行。把 `test` 构建并测过的 `dist/chrome`、`dist/firefox` 打成 `pwc-bridge-chrome-<标签>.zip`、`pwc-bridge-firefox-<标签>.zip`，创建 GitHub Release。标签与任一 `platform/*/manifest.json` 的 `version` 不一致时 `test` 失败。

工作流顶层声明 `permissions: {}`，`test` 不使用读取 `github.token` 的 action，因此不需要 Buildkite 签发 GitHub 令牌。只有 `release` 申请 `contents: write` 的令牌。不使用任何额外的 secret。发布需要 Buildkite 流水线开启 Build tags 和 “Allow workflow-authorized GitHub access tokens”；尚未实际验证。
