# 测试状态与手工测试

## 1. BROWSER §10 各项的状态

自动化测试在 `test/e2e/`，用 Playwright 在 Chromium 里加载 `dist/chrome`，对接 pwc-spec 的演示钱包 `pwc-provider`。下表是 Chromium 的结果。

`test/firefox/` 在 Firefox ESR 153 里安装 `dist/firefox`，覆盖与浏览器实现有关的部分：顶层页面得到冻结的公告、请求以浏览器报告的 origin 到达钱包（B-01、B-05、B-09 的一部分）；frame 无公告、强行发请求得 `UNAUTHENTICATED`（B-02）；后台空闲被挂起再启动后，文档继续使用原来的会话。Safari 没有自动化测试。

| 项 | 状态 | 测试 | 说明 |
|---|---|---|---|
| B-01 | 自动化通过 | `documents.spec.ts` | 另测了 `http://localhost`、`127.0.0.1`、`127.9.9.9`、`[::1]` |
| B-02 | 自动化通过 | `documents.spec.ts` | frame 无公告；frame 强行发请求得 `UNAUTHENTICATED`；frame 冒充顶层文档发消息无效 |
| B-03 | 自动化通过 | `documents.spec.ts` | `file:` 页面与沙箱（不透明 origin）文档 |
| B-04 | 自动化通过 | `documents.spec.ts` | |
| B-05 | 自动化通过 | `documents.spec.ts` | |
| B-06 | 自动化通过 | `documents.spec.ts` | 请求里自称的 origin 被忽略 |
| B-07 | 自动化通过；一部分手工 | `private.spec.ts` | 自动化：私密窗口的授权与普通窗口分开，私密文档结束后授权消失。“重启浏览器后私密授权不存在”见 M-3 |
| B-08 | 自动化通过 | `requests.spec.ts` | |
| B-09 | 自动化通过 | `requests.spec.ts` | |
| B-10 | 自动化通过；一部分手工 | `requests.spec.ts` | 自动化：提示出自钱包，写明 origin 与“未验证”的扩展名，页面里没有任何提示。真实钱包界面的观感见 M-2 |
| B-11 | 自动化通过 | `requests.spec.ts` | |
| B-12 | 自动化通过 | `requests.spec.ts` | |
| B-13 | 自动化通过 | `requests.spec.ts` | |
| B-14 | 自动化通过 | `bridge.spec.ts` | 停掉钱包（连同它的本机中继）。“中继可达而钱包不应答”走的是库里同一条 30 秒超时路径，见 M-6 |
| B-15 | 自动化通过 | `bridge.spec.ts` | |
| B-16 | 不适用 | — | 规范已废弃此项（§5.3 不再用嵌入的 frame） |
| B-17 | 自动化通过 | `requests.spec.ts` | 用户激活检查已启用 |
| B-18 | 自动化通过 | `requests.spec.ts` | |
| B-19 | 自动化通过；一部分手工 | `pairing.spec.ts` | 自动化：只能从扩展界面发起，链接带 `delegator=1`，确认 SAS 前不公告。二维码能否被真机扫描见 M-7 |
| B-20 | 自动化通过 | `bridge.spec.ts`、`test/unit/store.test.ts` | |
| B-21 | 自动化通过 | `bridge.spec.ts` | |

另有不对应 §10 编号的自动化测试：处理完钱包弹窗后发起请求的标签页回到前台（`requests.spec.ts`）；SAS 不一致时丢弃配对；取消的邀请不再显示、端口不通时报告；网页不能发起配对；service worker 被停止后文档继续使用原会话并收到事件；手工测试网页的完整流程（`test-page.spec.ts`）。

## 2. 运行自动化测试

```bash
npm ci
npm test                 # 单元测试
npm run build:wallet     # 构建演示钱包（需要 cargo）
npm run test:e2e         # 构建扩展并运行端到端测试
```

## 3. 手工测试（与 PurityWallet 联调）

只用测试网或 regtest 的测试钱包，不签名、不广播任何真实交易。

准备：

1. `npm ci && npm run build`，在 `chrome://extensions` 打开开发者模式，“加载已解压的扩展程序”选 `dist/chrome`。
2. PurityWallet：Settings → PWC，打开 Enable PWC 和 Allow browser extensions。
3. `npm run test-page`，浏览器打开 `http://localhost:8080`。

### M-1 配对

1. 点扩展图标，打开扩展页面。保持 “A wallet on this computer” 一项勾选、端口 27180，点 Start pairing。
2. 钱包：Pair Remote App，粘贴链接（或扫码）。
3. 两边出现同样的六位数字后，钱包上确认，扩展上点 “Yes, the same code”。

预期：钱包的配对提示里写明该应用将代表网站行事；确认前测试网页点 Find Providers 没有 Provider；确认后钱包出现在扩展的列表里，测试网页点 Find Providers 出现一个 Provider。

### M-2 测试网页的流程（B-10 的界面部分）

1. 测试网页：勾选 `wallets:read`、`balances:read`、`addresses:read`、`messages:sign`、`events:read`，点 Request permissions，在钱包里批准。
2. 依次点 List wallets and accounts、Balance、Receive address、Sign message（消息用任意测试文本）。

预期：钱包的每个提示都把 `http://localhost:8080` 显示为请求方，把 “PWC Bridge” 显示为未经验证的转发应用；网页里不出现扩展画的任何批准界面；各步显示钱包、账户、余额、收款地址、签名；Events 一栏出现钱包发来的事件。

### M-3 重启（B-07 的重启部分）

1. 重启钱包，回到测试网页点 List wallets and accounts。
2. 退出并重开浏览器，打开测试网页，点 Find Providers，再点 List wallets and accounts。
3. 在扩展详情里允许“在无痕模式下启用”，在无痕窗口打开测试网页，申请 `wallets:read` 并批准；关闭所有无痕窗口，再开一个无痕窗口重复读取。

预期：1、2 不需要重新配对，也不需要重新授权；3 里无痕窗口的授权与普通窗口无关，重开无痕窗口后读取得到 `PERMISSION_REQUIRED`。

### M-4 在钱包里撤销网站的授权

1. 钱包里撤销 `http://localhost:8080` 的授权。
2. 测试网页点 List wallets and accounts。

预期：`PERMISSION_REQUIRED`。

### M-5 在钱包里解除扩展的配对（受 O-1、O-2 阻塞）

1. 钱包里解除 “PWC Bridge” 的配对。
2. 查看扩展页面的钱包列表；测试网页点 List wallets and accounts。

需求的预期：扩展的列表里该钱包消失。
**当前的实际行为**：钱包不通知扩展，扩展无从得知；该钱包仍在列表里，请求在 30 秒后以 `PROVIDER_UNAVAILABLE` 失败，列表里提示钱包没有应答。此时在扩展里点 Unpair 也不会成功（钱包不再应答）。需要 pwc-spec 和 `pwc-client-js` 配合，见 `docs/requirements/product-spec.md` 第 7 节 O-1、O-2。

### M-6 钱包关闭（B-14）

1. 退出钱包。测试网页点 List wallets and accounts，等 30 秒。
2. 重新打开钱包，再点一次。

预期：1 得到 `PROVIDER_UNAVAILABLE`，扩展图标出现 “!” 角标，扩展页面提示打开钱包；2 恢复正常，角标消失。

### M-7 另一台设备上的钱包（B-19 的二维码部分）

1. 扩展页面里取消本机一项，Public relays 保留默认的 `wss://relay.bitcoinpurity.org`（或换成另一个 `wss://` 中继），点 Start pairing。
2. 用手机上的钱包扫描二维码，按 M-1 核对数字。
3. 测试网页重复 M-2 的读取。

预期：二维码可扫；配对与请求经公共中继完成。

### M-8 Edge

在 `edge://extensions` 加载 `dist/chrome`，重复 M-1、M-2、M-10。（2026-12-11 已在 Windows 上通过，钱包在另一台 Mac 上，经公共中继连接，即同时完成了 M-7 的公共中继部分。钱包须在它监听的中继里包含公共中继：只声明本机中继 `ws://127.0.0.1:27180` 时，另一台设备上的扩展发出的请求到不了钱包，请求以 `PROVIDER_UNAVAILABLE` 失败。）

### M-9 service worker 自然停止

1. 配对后关闭扩展页面和所有用过钱包的网页，等一分钟以上（`chrome://serviceworker-internals` 可见 service worker 已停止）。
2. 打开测试网页，点 Find Providers、List wallets and accounts。

预期：不需要重新配对，请求正常。

### M-10 处理完钱包弹窗后回到浏览器

1. 测试网页点 Request permissions；钱包弹窗出现后，先在浏览器里切到另一个标签页，再到钱包里批准。
2. 重复一次，这次在钱包里拒绝。
3. 在测试网页上签一笔交易（2. Sign），在钱包里批准。

预期：每次处理完后约 1 秒内，浏览器回到前台，测试网页的标签页成为当前标签页。（2026-12-11 已在 macOS 上用 PurityWallet 验证。）Windows 上可能只是任务栏图标闪烁。

### M-11 Firefox

1. `npm run build`。Firefox 153 以上打开 `about:debugging#/runtime/this-firefox`，点“临时载入附加组件”，选 `dist/firefox/manifest.json`。临时附加组件在 Firefox 重启后被移除，须重新载入。
2. 在 `about:addons` 里打开 PWC Bridge 的“权限”，确认允许访问所有网站。
3. 点工具栏的 PWC Bridge 图标打开扩展页面，重复 M-1、M-2、M-10。
4. 在 `about:addons` 允许它在隐私窗口中运行，重复 M-3。
5. 配对后关闭扩展页面和网页，等一分钟以上，再重复 M-2 的读取（同 M-9）。

预期：与 Chrome 相同。

### M-12 Safari（macOS）

1. 按 `docs/tasks/TASK-011.md` 生成并在 Xcode 里运行外壳工程（本地构建可不签名：Safari 设置 → 开发者 → 允许未签名的扩展）。
2. Safari 设置 → 扩展里启用 PWC Bridge，允许它访问所有网站。
3. 重复 M-1、M-2、M-10。

预期：与 Chrome 相同。尤其确认扩展能连上 `ws://127.0.0.1` 的本机中继（M-1），以及处理完钱包弹窗后 Safari 回到前台（M-10）。
