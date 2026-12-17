# 需求入口：PWC 浏览器扩展（bridge 模式）

本文件是需求的唯一入口。新需求先写在这里，再同步到 `docs/`。

## 1. 目标

浏览器扩展 **PWC Bridge**，让网页通过它使用 PurityWallet 等 PWC 钱包：网页 → 扩展 → 钱包。

- 扩展工作在 PWC-TRANSPORT-BROWSER v0.2.0 的 **bridge 模式**：扩展不持有钱包，作为 REMOTE Client 以委托方（delegator）身份与钱包配对，把每个网站的请求作为委托请求转给钱包。
- 同一台电脑上的钱包经钱包的本机中继 `ws://127.0.0.1:27180` 连接（端口可改），其他设备上的钱包经公共 Nostr 中继连接。
- 只做 bridge 模式，不做 extension 模式。

## 2. 范围

- 所有浏览器共用一个仓库、一套代码，按浏览器分别打包到 `dist/<浏览器>`。
- 阶段：一、Chrome/Edge（Manifest V3）；二、Firefox；三、Safari（Xcode 外壳，证书不进仓库）；四、Edge。第一阶段已通过验收，二、三、四阶段同时进行。
- 最低版本：Chrome / Edge 116，Firefox 153，Safari 18.4（macOS）。Edge 直接使用 Chrome 的构建。
- 不改 pwc-spec，不改 `pwc-client-js`。规范或库缺接口、有缺陷时停下报告，不在扩展里绕过。
- 不做需求之外的功能（自己的钱包、资产展示、交易构造界面等）。

## 3. 依据

规范：<https://github.com/BitcoinPurity/pwc-spec> 的 `specs/`，锁定提交 `015a81eae7f5eceaa33ff14b133d5ce16f65d5b2`（子模块 `vendor/pwc-spec`）。

| 文档 | 章节 |
|---|---|
| PWC-Transport-Browser v0.2.0 | §3 origin 即身份；§4 页面接口；§5 会话与消息路径；§6 弹窗；§7 bridge 模式；§10 一致性测试 B-01 至 B-21（B-16 废弃） |
| PWC-Transport-Remote v0.2.0 | §4.4 SAS；§4.6 委托方配对；§5.7 本机中继；§6.2 委托主体；§8 超时 |
| PWC-Client-Guide v0.2.0 | §5.2 浏览器扩展示例 |
| PWC-UX-Guidelines v0.1.1 | §7 配对界面 |

REMOTE 协议用 pwc-spec 的 `pwc-client-js` 实现，不自己重写。

## 4. 必须满足的要求

规范里的 MUST 全部满足。重点：

1. **页面接口（§4）**：响应 `pwc:requestProvider`，派发 `pwc:announceProvider`，`detail` 先 `Object.freeze`；每个已配对并确认的钱包一个 Provider，各有新的 `uuid`，无配对时不公告；不定义全局变量；`request({ method, params })` 把 `params` 转成 JSON，含函数或循环引用时以 `INVALID_ARGUMENT` 失败；出错时 reject 一个 `name` 为 `"PwcError"`、带 Core `code` 的 `Error`；持有 `events:read` 的页面以 `pwcevent` 接收通知。
2. **只服务合格文档（§3.2）**：顶层文档、安全上下文、origin 为 `https` 或主机为 `localhost`/回环地址的 `http`；不服务 iframe、`file:`、不透明 origin；不合格文档的请求以 `UNAUTHENTICATED` 失败。
3. **origin 只取自浏览器 API**：用 `MessageSender.origin` 和 `frameId === 0` 判断，不使用页面提供的任何值；私密窗口以 `private: true` 打开委托会话。
4. **消息路径（§5.3）**：页面接口在主世界、不持有秘密；内容脚本只接受本文档的消息，回复只发回发起请求的文档；文档导航、刷新、关闭时关闭其委托会话，不再投递响应和事件。
5. **配对（§7.2）**：只能从扩展界面发起；显示带 `delegator=1` 的 `pwc-remote:` 链接（可复制）和二维码；中继默认为本机中继 `ws://127.0.0.1:27180`（端口可改）和公共中继 `wss://relay.bitcoinpurity.org`（预填，可删改、可增加）；收到 `remote.paired` 后显示六位 SAS 并询问是否一致，确认前不转发任何请求；不带 `delegator: true` 的配对不用；列出已配对钱包，可逐个解除配对。
6. **密钥存储（§7.3）**：传输私钥和配对状态只存在扩展自己 origin 的 IndexedDB；不用 `storage.local`、`storage.sync`；不写日志，不传给页面；解除配对时删除。
7. **不可用（§7.5）**：中继连不上或钱包 30 秒内无回应时以 `PROVIDER_UNAVAILABLE` 失败，并在扩展界面提示打开钱包。
8. **弹窗（§6）**：批准都在钱包里完成；扩展不在页面里渲染弹窗，不把转发表现成“已批准”。
9. **用户激活（§5.2）**：**启用**（2026-12-10 决定）。`session.requestPermissions`、`psbt.sign`、`message.sign` 须在页面有瞬时用户激活时调用，否则以 `POLICY_VIOLATION` 拒绝。
10. **MV3 Service Worker 随时可能被停止**：每次唤醒用 `resume(storage)` 恢复；委托会话丢失时按 §7.4 第 5 步重开会话后重试一次。
11. **处理完钱包弹窗后回到浏览器**：网页的一个请求在钱包里等待用户（Operation 处于 `awaiting_*` 状态）之后，该文档得知这个 Operation 已到终态时，扩展把发起请求的标签页切成当前标签页并把它的窗口切到前台。钱包没让用户等待的请求不切换。

## 5. 测试

- 单元测试：origin 判定、文档资格、JSON 转换、错误形状、文档与委托会话的对应、存储位置。
- 端到端测试：Playwright 加载未打包扩展（Chromium），对端为 pwc-spec 的演示钱包（`--approve auto --delegation --loopback-relay-port <端口>`），覆盖 §10 所有可自动化项；不可自动化的列为手工测试并写清步骤。
- 手工测试网页 `examples/test-page/`：发现 Provider；申请 `wallets:read`、`balances:read`、`addresses:read`、`messages:sign`，以及可选的 `psbt:create`、`psbt:sign`、`transactions:broadcast`；列出钱包和账户，查余额和收款地址，签一条消息；分步构造（`psbt.create`）、签名（`psbt.sign`）、完成并广播（`psbt.finalize`、`transaction.broadcast`）一笔交易，广播前在页面上再确认一次，签名后可不广播并释放预留的 UTXO，任何一步没有成功完成时在交易框里显示状态和错误；显示 `pwcevent`；在 `http://localhost` 上运行。测试网页不限制网络，用于验证扩展在主网上的真实可用性；手工验收仍只用测试网或 regtest 钱包。

## 6. CI/CD

- CI：工作流写成 GitHub Actions 格式（`.github/workflows/ci.yaml`），由 Buildkite 流水线通过 `github-actions` 插件执行。每个分支的推送和 `v*` 标签都运行类型检查、单元测试、构建和端到端测试。
- CD：推送 `v<版本>` 标签时，测试通过后把 `dist/chrome`（Chrome、Edge 用）和 `dist/firefox` 各打成 zip，发布为 GitHub Release。Safari 版须在 Mac 上用 Xcode 构建，不在 CI 里发布。标签须与每个 manifest 的 `version` 一致。
- 上架：Chrome 应用商店、Edge 加载项商店、Firefox 附加组件网站（AMO，公开列出）。由用户在各商店后台上传 Release 里的 zip（Chrome 与 Edge 用同一个 zip），暂不由 CI 自动提交。商店材料（文案、权限理由、隐私政策、图片、AMO 的源码包与构建说明）放在 `store/`。Safari 暂不上架。

## 7. 与 PurityWallet 联调（手工验收）

步骤见 `docs/manual-tests.md`。只用测试网或 regtest 的测试钱包，不签名、不广播任何真实交易。

## 8. 已作出的决定

| 日期 | 决定 |
|---|---|
| 2026-12-10 | 扩展名称为 **PWC Bridge**（也是配对时向钱包声明的名称） |
| 2026-12-10 | 启用用户激活检查（上文第 4 节第 9 条） |
| 2026-12-10 | 使用本仓库；pwc-spec 以 git 子模块锁定在 `015a81e` |
| 2026-12-10 | 界面为英文；不内置公共中继，由用户自行填写 |
| 2026-12-10 | pwc-spec 的两个缺口（见 `docs/requirements/product-spec.md` 第 7 节）记为未决，第一阶段继续，不在扩展里绕过 |
| 2026-12-10 | CI/CD 用 GitHub Actions 格式的工作流；发布只做到 GitHub Release，不上架商店 |
| 2026-12-11 | 工作流由 Buildkite 执行；插件把构建当作推送事件，所以改为每个分支的推送都运行测试 |
| 2026-12-11 | 仓库公开，测试不向 Buildkite 申请 GitHub 令牌：自行检出代码、下载并校验 Node.js，不用 `actions/checkout`、`actions/setup-node`；只有发布需要令牌 |
| 2026-12-11 | 测试网页加入交易的构造、签名、广播（分步按钮，广播前页面确认，不加金额上限），用于测试扩展在主网上的真实可用性 |
| 2026-12-11 | 钱包弹窗处理完后由扩展把浏览器切回前台（第 4 节第 11 条）；已在 macOS 上用 PurityWallet 实测可行 |
| 2026-12-11 | 第一阶段验收通过（M-5 仍受未决事项 O-1、O-2 限制）；Firefox、Safari、Edge 同时进行 |
| 2026-12-11 | 最低版本按 `MessageSender.documentId` 定：Firefox 153（当前 ESR），Safari 18.4；Edge 与 Chrome 的构建逐字节相同，不另行打包 |
| 2026-12-11 | Firefox 的扩展页面 CSP 显式写成 `script-src 'self'`，去掉 Firefox MV3 默认的 `upgrade-insecure-requests`；否则连接本机中继的 `ws://127.0.0.1` 被升级成 `wss://` 而失败 |
| 2026-12-11 | Safari 只做 macOS；外壳应用的 bundle identifier 为 `com.puritywallet.bridge` |
| 2026-12-11 | Edge 验收通过：Windows 上的 Edge 经公共中继与 macOS 上的 PurityWallet 联调完成 |
| 2026-12-15 | 公共中继默认预填 `wss://relay.bitcoinpurity.org`，与本机中继一起写进配对链接，用户可删改；取代 2026-12-10 “不内置公共中继” |
| 2026-12-16 | 上架 Chrome 应用商店、Edge 加载项商店和 AMO（公开列出），取代 2026-12-10 “不上架商店”；先手动上传，不做 CI 自动提交；Safari 暂不上架 |
| 2026-12-16 | 许可证用 MIT；隐私政策发布在 `https://downloads.bitcoinpurity.org/pwc-bridge/privacy-policy.html` |
| 2026-12-16 | 每个扩展包附带 `THIRD_PARTY_LICENSES.txt`，列出打包进去的第三方包及其许可文本 |
| 2026-12-17 | 商店截图沿用演示钱包和测试网页的，不换成 PurityWallet 实拍；Firefox 扩展 ID 保持 `pwc-bridge@puritywallet`；LICENSE 版权人保持 “Bitcoin Purity contributors” |
