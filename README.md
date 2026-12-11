# PWC Bridge

PWC 浏览器扩展，工作在 PWC-TRANSPORT-BROWSER v0.2.0 的 **bridge 模式**：扩展自己不持有钱包，而是作为 REMOTE Client 以委托方身份与钱包配对，把每个网站的请求作为委托请求转发给钱包。所有批准都在钱包里进行。

- 当前阶段：第一阶段，Chrome / Edge（Manifest V3）。Firefox、Safari、Edge 上架在第一阶段验收后进行。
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

产物在 `dist/chrome`。

## 加载未打包的扩展

1. 打开 `chrome://extensions`（Edge：`edge://extensions`），打开“开发者模式”。
2. 点“加载已解压的扩展程序”，选择 `dist/chrome`。

## 配对

1. 钱包里启用 PWC 并允许浏览器扩展（PurityWallet：Settings → PWC → Enable PWC、Allow browser extensions）。
2. 点扩展图标打开扩展页面。同一台电脑上的钱包：保持本机中继一项勾选，端口默认 27180（钱包改了端口就填钱包的端口）。其他设备上的钱包：填写公共中继的 `wss://` 地址。点 Start pairing。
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

`npm test` 是单元测试。端到端测试用 Playwright 在 Chromium 里加载 `dist/chrome`，对接 pwc-spec 的演示钱包；`npm run build:wallet` 用 cargo 构建它。各项的状态和手工测试步骤见 [docs/manual-tests.md](docs/manual-tests.md)。

## CI 与发布

CI 工作流是 `.github/workflows/ci.yaml`（GitHub Actions 格式），由 Buildkite 流水线通过 `github-actions` 插件执行。每个分支的推送和 `v*` 标签都运行类型检查、单元测试和端到端测试。

发布一个版本：把 `platform/chrome/manifest.json` 和 `package.json` 的 `version` 改成新版本并合入 `main`，然后推送同名标签：

```bash
git tag v0.1.0
```

```bash
git push origin v0.1.0
```

测试通过后，`pwc-bridge-chrome-v0.1.0.zip` 会出现在 GitHub Release 里。这需要在 Buildkite 流水线的设置里开启 Build tags 和 “Allow workflow-authorized GitHub access tokens”（测试本身不需要 GitHub 令牌）；发布流程尚未实际验证。不上架浏览器商店。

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
platform/chrome/     Chrome / Edge 的 manifest 和图标
test/unit/           单元测试
test/e2e/            端到端测试
examples/test-page/  手工测试网页
vendor/pwc-spec/     pwc-spec 子模块（只读）
```
