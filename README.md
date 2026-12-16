# PWC Bridge

PWC 浏览器扩展，工作在 PWC-TRANSPORT-BROWSER v0.2.0 的 **bridge 模式**：扩展自己不持有钱包，而是作为 REMOTE Client 以委托方身份与钱包配对，把每个网站的请求作为委托请求转发给钱包。所有批准都在钱包里进行。

- 浏览器：Chrome / Edge 116 以上（已验收），Firefox 153 以上（待手工验收），Safari 18.4 以上，macOS（外壳工程待生成，见 [TASK-011](docs/tasks/TASK-011.md)）。
- 协议库：[pwc-spec](https://github.com/BitcoinPurity/pwc-spec) 的 `pwc-client-js`，以子模块 `vendor/pwc-spec` 引入，锁定在提交 `015a81eae7f5eceaa33ff14b133d5ce16f65d5b2`，不作改动。

## 构建

需要 Node.js 22 以上。

```bash
git clone --recurse-submodules https://github.com/PurityWallet/PurityWalletBridge.git
```

```bash
npm ci
```

```bash
npm run build
```

产物在 `dist/chrome`（Chrome、Edge）、`dist/firefox`、`dist/safari`。

## 加载未打包的扩展

Chrome / Edge：

1. 打开 `chrome://extensions`（Edge：`edge://extensions`），打开“开发者模式”。
2. 点“加载已解压的扩展程序”，选择 `dist/chrome`。

Firefox：打开 `about:debugging#/runtime/this-firefox`，点“临时载入附加组件”，选择 `dist/firefox/manifest.json`。扩展未经 Mozilla 签名，Firefox 重启后要重新载入。

Safari：须把 `dist/safari` 包进 Xcode 外壳工程，在 Mac 上构建运行，步骤见 [TASK-011](docs/tasks/TASK-011.md)。

## 配对

1. 钱包里启用 PWC 并允许浏览器扩展（PurityWallet：Settings → PWC → Enable PWC、Allow browser extensions）。
2. 点扩展图标打开扩展页面。同一台电脑上的钱包：保持本机中继一项勾选，端口默认 27180（钱包改了端口就填钱包的端口）。其他设备上的钱包经公共中继连接：默认填好了 `wss://relay.bitcoinpurity.org`，可改成别的 `wss://` 地址，或删掉。点 Start pairing。
3. 把配对链接粘贴到钱包里（PurityWallet：Pair Remote App），或用钱包扫描二维码。
4. 扩展和钱包显示同样的六位数字时，两边都确认。数字不同就选 “No, a different code”。

确认之前，扩展不向任何网页提供这个钱包。扩展页面列出已配对的钱包，可以逐个解除配对（钱包须在线）。

## 测试网页

```bash
npm run test-page
```

打开 `http://localhost:8080`（端口被占用时：`node examples/test-page/serve.mjs <端口>`）：查找 Provider，申请权限，列出钱包和账户，查看余额和收款地址，签名一条消息，查看钱包事件；勾选 `psbt:create`、`psbt:sign`、`transactions:broadcast` 后，还可以分步构造、签名、广播一笔交易，广播前页面会再确认一次。

测试网页不限制网络：在主网账户上签名并广播的交易会花费真实的比特币。手工验收只用测试网或 regtest 的测试钱包。

## 测试

```bash
npm test
```

```bash
npm run build:wallet
```

```bash
npm run test:e2e
```

`npm test` 是单元测试。端到端测试用 Playwright 在 Chromium 里加载 `dist/chrome`，并用 Puppeteer 在 Firefox ESR 153 里安装 `dist/firefox`（首次运行时下载到 `.cache/browsers`），对接 pwc-spec 的演示钱包；`npm run build:wallet` 用 cargo 构建它。各项的状态和手工测试步骤见 [docs/manual-tests.md](docs/manual-tests.md)。

## CI 与发布

CI 工作流是 `.github/workflows/ci.yaml`（GitHub Actions 格式），由 Buildkite 流水线通过 `github-actions` 插件执行。每个分支的推送和 `v*` 标签都运行类型检查、单元测试和端到端测试。

发布一个版本：把 `platform/*/manifest.json` 和 `package.json` 的 `version` 改成新版本并合入 `main`，然后推送同名标签：

```bash
git tag v0.1.0
```

```bash
git push origin v0.1.0
```

测试通过后，`pwc-bridge-chrome-v0.1.0.zip`（Chrome、Edge）和 `pwc-bridge-firefox-v0.1.0.zip` 会出现在 GitHub Release 里。这需要在 Buildkite 流水线的设置里开启 Build tags 和 “Allow workflow-authorized GitHub access tokens”（测试本身不需要 GitHub 令牌）；发布流程尚未实际验证。

上架 Chrome 应用商店、Edge 加载项商店和 Firefox 附加组件网站：把 Release 里的 zip 手动上传到各商店，材料在 `store/`，步骤见 [TASK-015](docs/tasks/TASK-015.md)。

## 文档

- [input/requirements.md](input/requirements.md)：需求入口
- [docs/requirements/product-spec.md](docs/requirements/product-spec.md)：产品规格与未决事项
- [docs/architecture.md](docs/architecture.md)：架构
- [docs/api-contract.md](docs/api-contract.md)：页面接口与内部消息
- [docs/manual-tests.md](docs/manual-tests.md)：§10 各项的状态、手工测试
- [docs/tasks/README.md](docs/tasks/README.md)：任务索引

## 目录

```text
src/                 共用源码（background、content、inpage、ui、shared）
platform/            各浏览器的 manifest（chrome 也用于 Edge、firefox、safari）和共用图标
test/unit/           单元测试
test/e2e/            端到端测试（Chromium）
test/firefox/        端到端测试（Firefox）
examples/test-page/  手工测试网页
store/               商店上架材料（文案、隐私政策、审核说明、图片）
vendor/pwc-spec/     pwc-spec 子模块（只读）
```

## 许可证

MIT，见 [LICENSE](LICENSE)。
