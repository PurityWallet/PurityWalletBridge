# Notes for reviewers

## What the extension is

PWC Bridge implements the bridge mode of PWC-TRANSPORT-BROWSER v0.2.0 (https://github.com/BitcoinPurity/pwc-spec, `specs/`). It is not a wallet. It pairs with a PWC wallet over Nostr relays, and it forwards the requests of web pages to that wallet. The wallet shows each request to the user for approval.

- The content scripts on `http://*/*` and `https://*/*` let websites discover the paired wallet. `inpage.js` runs in the page's world and holds no secrets; `content.js` passes messages to the background.
- The background connects with WebSockets only to relays: the wallet's relay on this computer (`ws://127.0.0.1:27180` by default) and the public relays the user enters (`wss://relay.bitcoinpurity.org` by default).
- Firefox only: the manifest sets `content_security_policy.extension_pages` to `script-src 'self'`. This leaves out the default `upgrade-insecure-requests`, which would turn the loopback relay's `ws://127.0.0.1` into `wss://`. A loopback relay has no TLS, and its traffic never leaves the computer.

## Building from source

The package is built with esbuild, which bundles the code but does not minify it. To reproduce it:

1. Install Node.js 22.23.5 and npm.
2. Unpack the source archive. It contains the pwc-spec submodule under `vendor/pwc-spec`, so no network access is needed for it.
3. In the unpacked directory, run:

   ```bash
   npm ci
   ```

   ```bash
   npm run build
   ```

4. Compare `dist/firefox` with the submitted package (Chrome and Edge: `dist/chrome`).

## Testing without a real wallet

pwc-spec includes a demo wallet that approves every request. Building it needs Rust (cargo):

1. Build the demo wallet:

   ```bash
   npm run build:wallet
   ```

2. Run it with a loopback relay on port 27180:

   ```bash
   vendor/pwc-spec/pwc-provider/target/debug/pwc-provider --dir /tmp/pwc-demo --approve auto --delegation --loopback-relay-port 27180
   ```

3. Click the toolbar icon of PWC Bridge, clear the public relays field, and click "Start pairing".
4. Paste the pairing link into the demo wallet's standard input and press Enter. Confirm the six-digit code in the extension.
5. Run the test page and open `http://localhost:8080`:

   ```bash
   npm run test-page
   ```

   Use "Find Providers", "Request permissions" and "List wallets and accounts".

The automated end-to-end tests (`npm run test:e2e`) do the same in Chromium and in Firefox ESR 153.

### Safari on iPhone and iPad

The wallet must be on another device, so run the demo wallet on a Mac with a public relay instead of the loopback relay:

```bash
vendor/pwc-spec/pwc-provider/target/debug/pwc-provider --dir /tmp/pwc-demo --approve auto --delegation --relay wss://relay.bitcoinpurity.org
```

On the iPhone or iPad: open the PWC Bridge app, turn the extension on in Settings > Apps > Safari > Extensions and allow it on all websites; in Safari, open the page menu, tap PWC Bridge, keep the public relay and tap "Start pairing"; copy the link, paste it into the demo wallet's standard input on the Mac, and confirm the six-digit code. A website then needs https to use the wallet from the device.
