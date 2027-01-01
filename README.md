# PWC Bridge

A PWC browser extension working in the **bridge mode** of PWC-TRANSPORT-BROWSER v0.2.0: the extension holds no wallet itself; instead it pairs with the wallet as a REMOTE Client acting as a delegator, and forwards each website's requests to the wallet as delegated requests. All approvals happen in the wallet.

- Browsers: Chrome / Edge 116 and later (accepted), Firefox 153 and later (awaiting manual acceptance), Safari 18.4 and later on macOS (accepted, see [TASK-011](docs/tasks/TASK-011.md)), Safari on iOS and iPadOS 26.0 and later (listed on the App Store; only with a wallet on another device, and not yet run on an iPad device, see [TASK-017](docs/tasks/TASK-017.md)).
- Wallets: PurityWallet Desktop ([PurityWalletPC](https://github.com/PurityWallet/PurityWalletPC)) 1.2.2 and later, which added Allow browser extensions; PurityWallet mobile ([PurityWallet](https://github.com/PurityWallet/PurityWallet)) 1.2.1 and later, which added delegator pairings and connects through a public relay only.
- Protocol library: `pwc-client-js` from [pwc-spec](https://github.com/BitcoinPurity/pwc-spec), included as the submodule `vendor/pwc-spec`, pinned at commit `015a81eae7f5eceaa33ff14b133d5ce16f65d5b2`, unmodified.

## Build

Requires Node.js 22 or later.

```bash
git clone --recurse-submodules https://github.com/PurityWallet/PurityWalletBridge.git
```

```bash
npm ci
```

```bash
npm run build
```

Output goes to `dist/chrome` (Chrome, Edge), `dist/firefox` and `dist/safari`.

## Load the unpacked extension

Chrome / Edge:

1. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on "Developer mode".
2. Click "Load unpacked" and select `dist/chrome`.

Firefox: open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on…", and select `dist/firefox/manifest.json`. The extension is not signed by Mozilla, so it must be loaded again after Firefox restarts.

Safari: run `npm run build`, then open `safari/PWC Bridge/PWC Bridge.xcodeproj` in Xcode on a Mac and run the `PWC Bridge` scheme; the wrapper project references `dist/safari`. See [TASK-011](docs/tasks/TASK-011.md). For iPhone and iPad, run the `PWC Bridge (iOS)` scheme on a simulator or a device, then turn the extension on in Settings → Apps → Safari → Extensions and allow it on all websites.

## Pairing

1. Enable PWC in the wallet and allow browser extensions (PurityWallet: Settings → PWC → Enable PWC, Allow browser extensions).
2. Click the extension icon to open the extension page. For a wallet on the same computer: keep the loopback relay option checked; the port defaults to 27180 (if the wallet changed its port, enter the wallet's port). A wallet on another device connects through a public relay: `wss://relay.bitcoinpurity.org` is filled in by default; you can change it to another `wss://` address, or remove it. Click Start pairing.
3. Paste the pairing link into the wallet (PurityWallet: Pair Remote App), or scan the QR code with the wallet.
4. When the extension and the wallet show the same six digits, confirm on both sides. If the digits differ, choose "No, a different code".

Until confirmed, the extension does not offer this wallet to any web page. The extension page lists paired wallets, and each can be unpaired (the wallet must be online).

## Test page

```bash
npm run test-page
```

Open `http://localhost:8080` (if the port is taken: `node examples/test-page/serve.mjs <port>`): find Providers, request permissions, list wallets and accounts, view balances and receive addresses, sign a message, view wallet events; with `psbt:create`, `psbt:sign` and `transactions:broadcast` checked, you can also build, sign and broadcast a transaction step by step, and the page asks for confirmation again before broadcasting.

The test page does not restrict the network: transactions signed and broadcast on a mainnet account spend real bitcoin.

## Tests

```bash
npm test
```

```bash
npm run build:wallet
```

```bash
npm run test:e2e
```

`npm test` runs the unit tests. The end-to-end tests use Playwright to load `dist/chrome` in Chromium, and Puppeteer to install `dist/firefox` in Firefox ESR 153 (downloaded to `.cache/browsers` on first run), against pwc-spec's demo wallet; `npm run build:wallet` builds it with cargo. The status of each item and the manual test steps are in [docs/manual-tests.md](docs/manual-tests.md).

## CI and releases

The CI workflow is `.github/workflows/ci.yaml` (GitHub Actions format), executed by a Buildkite pipeline through the `github-actions` plugin. Every branch push and every `v*` tag runs type checking, unit tests and end-to-end tests.

To release a version: change `version` in `platform/*/manifest.json` and `package.json` to the new version and merge into `main`, then push a tag of the same name:

```bash
git tag v0.1.1
```

```bash
git push origin v0.1.1
```

After the tests pass, the `test` job of the tag's Buildkite build has an artifact `buildkite-gha/v1/artifacts/<hash>.zip` that holds `pwc-bridge-chrome-v0.1.1.zip` (Chrome, Edge) and `pwc-bridge-firefox-v0.1.1.zip`. Download and unzip it, then create the GitHub Release for the tag by hand with the two zips. This requires enabling Build tags in the Buildkite pipeline settings; CI needs no GitHub token.

To list on the Chrome Web Store, Edge Add-ons and Firefox Add-ons: upload the zips from the Release to each store by hand; materials are in `store/`, steps in [TASK-015](docs/tasks/TASK-015.md). Safari is listed on the Mac App Store from Xcode on a Mac, see [TASK-016](docs/tasks/TASK-016.md).

## Documentation

- [input/requirements.md](input/requirements.md): requirements entry point
- [docs/requirements/product-spec.md](docs/requirements/product-spec.md): product spec and open items
- [docs/architecture.md](docs/architecture.md): architecture
- [docs/api-contract.md](docs/api-contract.md): page interface and internal messages
- [docs/manual-tests.md](docs/manual-tests.md): status of each §10 item, manual tests
- [docs/tasks/README.md](docs/tasks/README.md): task index

## Layout

```text
src/                 Shared source (background, content, inpage, ui, shared)
platform/            Per-browser manifests (chrome is also used for Edge, firefox, safari) and shared icons
test/unit/           Unit tests
test/e2e/            End-to-end tests (Chromium)
test/firefox/        End-to-end tests (Firefox)
examples/test-page/  Manual test page
store/               Store listing materials (copy, privacy policy, review notes, images)
vendor/pwc-spec/     pwc-spec submodule (read-only)
```

## License

MIT, see [LICENSE](LICENSE).
