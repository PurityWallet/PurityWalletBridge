# Test status and manual tests

## 1. Status of each BROWSER §10 item

Automated tests are in `test/e2e/`; they use Playwright to load `dist/chrome` in Chromium against pwc-spec's demo wallet `pwc-provider`. The table below shows the Chromium results.

`test/firefox/` installs `dist/firefox` in Firefox ESR 153 and covers the browser-implementation-dependent parts: top-level pages receive frozen announcements and requests reach the wallet with the browser-reported origin (part of B-01, B-05, B-09); frames get no announcements and forced requests get `UNAUTHENTICATED` (B-02); after the background is suspended when idle and started again, documents keep using their existing sessions. Safari has no automated tests.

| Item | Status | Test | Notes |
|---|---|---|---|
| B-01 | Automated, passing | `documents.spec.ts` | Also tests `http://localhost`, `127.0.0.1`, `127.9.9.9`, `[::1]` |
| B-02 | Automated, passing | `documents.spec.ts` | Frames get no announcements; forced requests from frames get `UNAUTHENTICATED`; frames posing as the top-level document have no effect |
| B-03 | Automated, passing | `documents.spec.ts` | `file:` pages and sandboxed (opaque origin) documents |
| B-04 | Automated, passing | `documents.spec.ts` | |
| B-05 | Automated, passing | `documents.spec.ts` | |
| B-06 | Automated, passing | `documents.spec.ts` | An origin claimed in the request is ignored |
| B-07 | Automated, passing; partly manual | `private.spec.ts` | Automated: private-window permissions are separate from normal windows and vanish when the private document ends. "No private permissions after a browser restart" is in M-3 |
| B-08 | Automated, passing | `requests.spec.ts` | |
| B-09 | Automated, passing | `requests.spec.ts` | |
| B-10 | Automated, passing; partly manual | `requests.spec.ts` | Automated: the prompt comes from the wallet, names the origin and the "unverified" extension name, and nothing appears in the page. The look of the real wallet UI is in M-2 |
| B-11 | Automated, passing | `requests.spec.ts` | |
| B-12 | Automated, passing | `requests.spec.ts` | |
| B-13 | Automated, passing | `requests.spec.ts` | |
| B-14 | Automated, passing | `bridge.spec.ts` | Stops the wallet (together with its loopback relay). "Relay reachable but wallet not answering" takes the same 30-second timeout path in the library, see M-6 |
| B-15 | Automated, passing | `bridge.spec.ts` | |
| B-16 | Not applicable | — | Deprecated by the spec (§5.3 no longer uses an embedded frame) |
| B-17 | Automated, passing | `requests.spec.ts` | User activation check enabled |
| B-18 | Automated, passing | `requests.spec.ts` | |
| B-19 | Automated, passing; partly manual | `pairing.spec.ts` | Automated: can only be started from the extension UI, the link carries `delegator=1`, nothing is announced before the SAS is confirmed. Whether a real device can scan the QR code is in M-7 |
| B-20 | Automated, passing | `bridge.spec.ts`, `test/unit/store.test.ts` | |
| B-21 | Automated, passing | `bridge.spec.ts` | |

Additional automated tests not tied to a §10 number: after a wallet prompt is handled, the requesting tab comes back to the front (`requests.spec.ts`); a pairing is discarded on SAS mismatch; cancelled invitations are no longer shown and an unreachable port is reported; web pages cannot start pairing; after the service worker is stopped, documents keep using their sessions and receive events; the full flow of the manual test page (`test-page.spec.ts`).

## 2. Running the automated tests

```bash
npm ci
npm test                 # Unit tests
npm run build:wallet     # Build the demo wallet (requires cargo)
npm run test:e2e         # Build the extension and run end-to-end tests
```

## 3. Manual tests (integration with PurityWallet)

Preparation:

1. `npm ci && npm run build`; in `chrome://extensions`, turn on Developer mode, then "Load unpacked" and select `dist/chrome`.
2. PurityWallet: Settings → PWC, turn on Enable PWC and Allow browser extensions.
3. `npm run test-page`, and open `http://localhost:8080` in the browser.

### M-1 Pairing

1. Click the extension icon to open the extension page. Keep "A wallet on this computer" checked with port 27180, and click Start pairing.
2. Wallet: Pair Remote App, paste the link (or scan the code).
3. When both sides show the same six digits, confirm in the wallet and click "Yes, the same code" in the extension.

Expected: the wallet's pairing prompt states that the app will act on behalf of websites; before confirmation, Find Providers on the test page finds no Provider; after confirmation, the wallet appears in the extension's list and Find Providers on the test page finds one Provider.

### M-2 Test page flow (UI part of B-10)

1. Test page: check `wallets:read`, `balances:read`, `addresses:read`, `messages:sign`, `events:read`, click Request permissions, and approve in the wallet.
2. Click List wallets and accounts, Balance, Receive address, Sign message in turn (any test text as the message).

Expected: every wallet prompt shows `http://localhost:8080` as the requester and "PWC Bridge" as an unverified forwarding app; no approval UI drawn by the extension appears in the page; each step shows the wallet, accounts, balance, receive address and signature; the Events panel shows events sent by the wallet.

### M-3 Restart (restart part of B-07)

1. Restart the wallet, go back to the test page and click List wallets and accounts.
2. Quit and reopen the browser, open the test page, click Find Providers, then List wallets and accounts.
3. In the extension details, allow "Allow in Incognito", open the test page in an incognito window, request `wallets:read` and approve; close all incognito windows, open a new one and repeat the read.

Expected: 1 and 2 need neither re-pairing nor re-authorization; in 3, incognito permissions are independent of normal windows, and after reopening the incognito window the read gets `PERMISSION_REQUIRED`.

### M-4 Revoking the site's permissions in the wallet

1. Revoke the permissions of `http://localhost:8080` in the wallet.
2. Click List wallets and accounts on the test page.

Expected: `PERMISSION_REQUIRED`.

### M-5 Unpairing the extension in the wallet (blocked by O-1, O-2)

1. Unpair "PWC Bridge" in the wallet.
2. Check the wallet list on the extension page; click List wallets and accounts on the test page.

Expected by the requirements: the wallet disappears from the extension's list.
**Current actual behavior**: the wallet does not notify the extension, so the extension cannot know; the wallet stays in the list, requests fail with `PROVIDER_UNAVAILABLE` after 30 seconds, and the list shows that the wallet is not answering. Clicking Unpair in the extension does not succeed either (the wallet no longer answers). This needs pwc-spec and `pwc-client-js` to cooperate; see O-1, O-2 in section 7 of `docs/requirements/product-spec.md`.

### M-6 Wallet closed (B-14)

1. Quit the wallet. Click List wallets and accounts on the test page and wait 30 seconds.
2. Reopen the wallet and click again.

Expected: 1 gets `PROVIDER_UNAVAILABLE`, the extension icon shows a "!" badge, and the extension page prompts to open the wallet; in 2 everything works again and the badge disappears.

### M-7 Wallet on another device (QR code part of B-19)

1. On the extension page, uncheck the local option, keep the default `wss://relay.bitcoinpurity.org` under Public relays (or replace it with another `wss://` relay), and click Start pairing.
2. Scan the QR code with the wallet on a phone, and compare digits as in M-1.
3. Repeat the reads of M-2 on the test page.

Expected: the QR code scans; pairing and requests complete through the public relay.

### M-8 Edge

Load `dist/chrome` in `edge://extensions` and repeat M-1, M-2, M-10. (Passed on Windows on 2026-12-11 with the wallet on another Mac connected through a public relay, which also covered the public relay part of M-7. The wallet must include the public relay among the relays it listens on: if it declares only the loopback relay `ws://127.0.0.1:27180`, requests from an extension on another device never reach the wallet and fail with `PROVIDER_UNAVAILABLE`.)

### M-9 Service worker stops on its own

1. After pairing, close the extension page and every web page that used the wallet, and wait more than a minute (`chrome://serviceworker-internals` shows the service worker has stopped).
2. Open the test page, click Find Providers, then List wallets and accounts.

Expected: no re-pairing needed; requests work.

### M-10 Returning to the browser after handling a wallet prompt

1. Click Request permissions on the test page; once the wallet prompt appears, first switch to another tab in the browser, then approve in the wallet.
2. Repeat, this time rejecting in the wallet.
3. Sign a transaction on the test page (2. Sign) and approve in the wallet.

Expected: within about 1 second after each is handled, the browser comes back to the front and the test page's tab becomes the active tab. (Verified on macOS with PurityWallet on 2026-12-11.) On Windows the taskbar icon may only flash.

### M-11 Firefox

1. `npm run build`. In Firefox 153 or later, open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on…", and select `dist/firefox/manifest.json`. Temporary add-ons are removed when Firefox restarts and must be loaded again.
2. In `about:addons`, open PWC Bridge's "Permissions" and confirm access to all websites is allowed.
3. Click the PWC Bridge toolbar icon to open the extension page, and repeat M-1, M-2, M-10.
4. In `about:addons`, allow it to run in private windows, and repeat M-3.
5. After pairing, close the extension page and web pages, wait more than a minute, then repeat the reads of M-2 (same as M-9).

Expected: same as Chrome.

### M-12 Safari (macOS)

1. Generate and run the wrapper project in Xcode as in `docs/tasks/TASK-011.md` (local builds can be unsigned: Safari Settings → Developer → Allow unsigned extensions).
2. Safari Settings → Extensions: enable PWC Bridge and allow it to access all websites.
3. Repeat M-1, M-2, M-10.

Expected: same as Chrome. In particular, confirm that the extension can reach the loopback relay at `ws://127.0.0.1` (M-1), and that Safari comes back to the front after a wallet prompt is handled (M-10). (Passed on 2026-12-17 on macOS 27.2.1 with Safari 27.2 and a wallet on the same Mac through the loopback relay.)

### M-13 Safari on iOS and iPadOS

Run on a device: the Simulator does not suspend Safari, and it reaches the Mac's loopback relay, which a device cannot. Run on iOS 26.0 if a device has it, and on the current iOS. Only a wallet on another device is supported (open item O-9).

1. `npm run build`, then in Xcode run the `PWC Bridge (iOS)` scheme on an iPhone (select your team for both iOS targets, and do not commit it); in Settings → Apps → Safari → Extensions, turn on PWC Bridge and allow it on all websites.
2. Pairing with a wallet on a Mac: on the extension page, leave the local option unchecked, keep `wss://relay.bitcoinpurity.org`, Start pairing, Copy link; paste it in the wallet on the Mac (Universal Clipboard), compare digits as in M-1. The wallet must listen on the public relay (see M-8).
3. Pairing with a wallet on another phone: scan the QR code shown on the iPhone.
4. Test page: the iPhone cannot open the Mac's `http://localhost`, and over plain http on the Mac's LAN address the extension refuses the page (only https, or http on this device, is served). `examples/test-page/serve.mjs` serves only http on `127.0.0.1`, so put an https reverse proxy or tunnel in front of it (for example `caddy reverse-proxy --from <mac-name>.local --to 127.0.0.1:8080`, with Caddy's local CA trusted on the iPhone under Settings → General → About → Certificate Trust Settings), or copy `index.html` and `page.js` to any https host. Then repeat M-2.
5. Approval while away: Request permissions, lock the iPhone or switch to another app for more than 60 seconds, approve in the wallet, come back to Safari. Expected: the test page shows the completed Operation. If its log instead shows `operation.get failed` with `PROVIDER_UNAVAILABLE` (the test page stops polling at the first error), click List wallets and accounts: it succeeds without reloading the page, which shows that the permission was granted and the extension recovered. (Clicking Request permissions again would not show it: the test page sends a new `idempotency_key` on every click, so the wallet prompts again.) In both cases the relay connection comes back without restarting Safari. Note the time to the first answer.
6. Background unloaded: close every tab that used the wallet, leave Safari for several minutes, open the test page again, then repeat the reads of M-2. Expected: no re-pairing.
7. M-10 on iOS: request permissions, switch to another tab before approving on the other device. Expected: Safari switches back to the requesting tab.
8. Same iPhone (expected to fail; record what happens): pair with a wallet on the iPhone by copying the link, then send a read and a prompting request.
9. iPad: repeat 2, 4 and 5; then repeat 8 with Safari and the wallet in Split View.

Expected: steps 2 to 7 pass; step 8 fails as described in `docs/tasks/TASK-017.md`. (On 2026-12-27 steps 1, 2, 5 and 6 passed on an iPhone 16 Pro with iOS 27.3.1 and PurityWallet 1.2.2 on a Mac; steps 3 and 7 to 9 have not been run on a device. In the iOS 27.0 Simulator on 2026-12-21, step 1 passed, a pairing with the demo wallet on the Mac passed over the Mac's loopback relay with the public relay cleared, and the Find Providers, Request permissions and List wallets and accounts parts of step 4 passed on `http://localhost`. On 2026-12-27 a pairing with the demo wallet over the public relay, and the same parts of step 4, passed in the Simulator on iPhone and iPad. Safari in an iOS 26.0 Simulator listed the extension on 2026-12-22; in an iOS 18.4 Simulator it did not, so the minimum is iOS 26.0: see TASK-017.)
