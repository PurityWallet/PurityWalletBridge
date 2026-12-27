# Requirements entry point: PWC browser extension (bridge mode)

This file is the single entry point for requirements. New requirements are written here first, then synced to `docs/`.

## 1. Goal

A browser extension, **PWC Bridge**, that lets web pages use PWC wallets such as PurityWallet through it: web page → extension → wallet.

- The extension works in the **bridge mode** of PWC-TRANSPORT-BROWSER v0.2.0: the extension holds no wallet; it pairs with the wallet as a REMOTE Client acting as a delegator, and forwards each website's requests to the wallet as delegated requests.
- A wallet on the same computer is reached through the wallet's loopback relay `ws://127.0.0.1:27180` (port configurable); a wallet on another device is reached through a public Nostr relay. On iPhone and iPad only a wallet on another device is supported: iOS suspends a wallet app that is not in front, and relays do not store PWC messages, so a wallet on the same iPhone can neither pair nor answer (open item O-9).
- Only bridge mode is in scope, not extension mode.

## 2. Scope

- All browsers share one repository and one codebase, packaged per browser into `dist/<browser>`.
- Phases: 1. Chrome/Edge (Manifest V3); 2. Firefox; 3. Safari (Xcode wrapper, certificates kept out of the repository); 4. Edge; 5. Safari on iOS and iPadOS (iOS targets in the same Xcode wrapper). Phase 1 has passed acceptance; phases 2, 3 and 4 proceed in parallel; phase 5 was added on 2026-12-21.
- Minimum versions: Chrome / Edge 116, Firefox 153, Safari 18.4 (macOS 13 and later), and iOS and iPadOS 26.0 for Safari on iPhone and iPad. Edge uses the Chrome build directly.
- Do not modify pwc-spec or `pwc-client-js`. If the spec or the library lacks an interface or has a defect, stop and report it; do not work around it in the extension.
- No features beyond the requirements (own wallet, asset display, transaction-building UI, etc.).

## 3. References

Spec: `specs/` of <https://github.com/BitcoinPurity/pwc-spec>, pinned at commit `015a81eae7f5eceaa33ff14b133d5ce16f65d5b2` (submodule `vendor/pwc-spec`).

| Document | Sections |
|---|---|
| PWC-Transport-Browser v0.2.0 | §3 Origin is identity; §4 Page interface; §5 Sessions and message paths; §6 Prompts; §7 Bridge mode; §10 Conformance tests B-01 to B-21 (B-16 deprecated) |
| PWC-Transport-Remote v0.2.0 | §4.4 SAS; §4.6 Delegator pairing; §5.7 Loopback relay; §6.2 Delegated principals; §8 Timeouts |
| PWC-Client-Guide v0.2.0 | §5.2 Browser extension example |
| PWC-UX-Guidelines v0.1.1 | §7 Pairing UI |

The REMOTE protocol is implemented with pwc-spec's `pwc-client-js`, not rewritten.

## 4. Mandatory requirements

Every MUST in the spec is met. Key points:

1. **Page interface (§4)**: respond to `pwc:requestProvider` and dispatch `pwc:announceProvider`, with `detail` passed through `Object.freeze` first; one Provider per paired and confirmed wallet, each with a fresh `uuid`, and no announcement when nothing is paired; define no global variables; `request({ method, params })` converts `params` to JSON and fails with `INVALID_ARGUMENT` if it contains functions or circular references; on error, reject with an `Error` whose `name` is `"PwcError"` and that carries the Core `code`; pages holding `events:read` receive notifications as `pwcevent`.
2. **Serve only eligible documents (§3.2)**: top-level documents in a secure context whose origin is `https`, or `http` with host `localhost`/a loopback address; do not serve iframes, `file:` or opaque origins; requests from ineligible documents fail with `UNAUTHENTICATED`.
3. **Origin comes only from browser APIs**: decide using `MessageSender.origin` and `frameId === 0`, never any value supplied by the page; private windows open delegated sessions with `private: true`.
4. **Message paths (§5.3)**: the page interface lives in the main world and holds no secrets; the content script accepts only messages from its own document and replies only to the document that made the request; when a document navigates, reloads or closes, its delegated session is closed and no further responses or events are delivered.
5. **Pairing (§7.2)**: can only be started from the extension UI; show a `pwc-remote:` link with `delegator=1` (copyable) and a QR code; relays default to the loopback relay `ws://127.0.0.1:27180` (port configurable) and the public relay `wss://relay.bitcoinpurity.org` (prefilled, editable, removable, more can be added); after `remote.paired`, show the six-digit SAS and ask whether it matches, and forward no requests before confirmation; do not use pairings without `delegator: true`; list paired wallets and allow unpairing each one. On iPhone and iPad the loopback relay is offered but not selected by default, and the pairing page says that the wallet must be on another device.
6. **Key storage (§7.3)**: transport private keys and pairing state are stored only in IndexedDB of the extension's own origin; do not use `storage.local` or `storage.sync`; never log them or pass them to pages; delete them on unpair.
7. **Unavailability (§7.5)**: when the relay is unreachable or the wallet does not respond within 30 seconds, fail with `PROVIDER_UNAVAILABLE` and prompt the user in the extension UI to open the wallet.
8. **Prompts (§6)**: all approvals happen in the wallet; the extension renders no prompts in the page and never presents forwarding as "approved".
9. **User activation (§5.2)**: **enabled** (decided 2026-12-10). `session.requestPermissions`, `psbt.sign` and `message.sign` must be called while the page has transient user activation; otherwise they are rejected with `POLICY_VIOLATION`.
10. **An MV3 service worker can be stopped at any time**: restore with `resume(storage)` on every wake-up; when a delegated session is lost, reopen it per §7.4 step 5 and retry once.
11. **Return to the browser after handling a wallet prompt**: after a web page's request has waited for the user in the wallet (Operation in an `awaiting_*` state), when that document learns the Operation has reached a terminal state, the extension makes the requesting tab the active tab and brings its window to the front. Requests on which the wallet did not make the user wait do not switch. On iPhone and iPad the extension only makes the requesting tab the active tab: Safari there cannot bring itself to the front, and with the wallet on another device it never left it.

## 5. Testing

- Unit tests: origin decisions, document eligibility, JSON conversion, error shape, document-to-delegated-session mapping, storage location.
- End-to-end tests: Playwright loads the unpacked extension (Chromium); the peer is pwc-spec's demo wallet (`--approve auto --delegation --loopback-relay-port <port>`); cover every automatable item of §10; items that cannot be automated are listed as manual tests with clear steps.
- Manual test page `examples/test-page/`: discover Providers; request `wallets:read`, `balances:read`, `addresses:read`, `messages:sign`, and optionally `psbt:create`, `psbt:sign`, `transactions:broadcast`; list wallets and accounts, query balances and receive addresses, sign a message; build (`psbt.create`), sign (`psbt.sign`), finalize and broadcast (`psbt.finalize`, `transaction.broadcast`) a transaction step by step, with an extra confirmation on the page before broadcasting, the option to not broadcast after signing and release the reserved UTXOs, and the status and error shown in the transaction box whenever a step does not complete successfully; display `pwcevent`; run on `http://localhost`. The test page does not restrict the network, so it can verify real usability of the extension on mainnet.

## 6. CI/CD

- CI: the workflow is written in GitHub Actions format (`.github/workflows/ci.yaml`) and executed by a Buildkite pipeline through the `github-actions` plugin. Every branch push and every `v*` tag runs type checking, unit tests, the build and end-to-end tests.
- CD: when a `v<version>` tag is pushed and tests pass, CI zips `dist/chrome` (for Chrome and Edge) and `dist/firefox` as `pwc-bridge-chrome-v<version>.zip` and `pwc-bridge-firefox-v<version>.zip` and keeps them as one artifact of that Buildkite build. The user downloads it and creates the GitHub Release by hand; CI needs no GitHub token. The Safari version must be built with Xcode on a Mac and is not released by CI. The tag must match the `version` of every manifest.
- Store listing: Chrome Web Store, Edge Add-ons, and Firefox Add-ons (AMO, publicly listed). The user uploads the zips from the Release in each store's dashboard (Chrome and Edge use the same zip); CI does not submit automatically for now. Safari is listed on the Mac App Store: the user archives the Xcode wrapper app on a Mac and uploads it to App Store Connect under their individual Apple Developer account; the iOS and iPadOS version is the iOS platform of the same app record, with the same bundle identifier, archived and uploaded the same way. Store materials (copy, permission justifications, privacy policy, images, AMO source package and build instructions, App Store Connect fields and app icon) live in `store/`.

## 7. Integration with PurityWallet (manual acceptance)

Steps are in `docs/manual-tests.md`.

## 8. Decisions made

| Date | Decision |
|---|---|
| 2026-12-10 | The extension is named **PWC Bridge** (also the name declared to the wallet during pairing) |
| 2026-12-10 | Enable the user activation check (section 4, item 9 above) |
| 2026-12-10 | Use this repository; pwc-spec is pinned as a git submodule at `015a81e` |
| 2026-12-10 | The UI is in English; no public relay is built in, the user fills one in |
| 2026-12-10 | The two gaps in pwc-spec (see section 7 of `docs/requirements/product-spec.md`) are recorded as open; phase 1 continues without working around them in the extension |
| 2026-12-10 | CI/CD uses a GitHub Actions-format workflow; releases go only as far as a GitHub Release, no store listing |
| 2026-12-11 | The workflow is executed by Buildkite; the plugin treats builds as push events, so tests now run on every branch push |
| 2026-12-11 | The repository is public and tests request no GitHub token from Buildkite: check out the code, download and verify Node.js ourselves, without `actions/checkout` or `actions/setup-node`; only releasing needs a token |
| 2026-12-11 | The test page gains transaction building, signing and broadcasting (step-by-step buttons, page confirmation before broadcasting, no amount limit), to test real usability of the extension on mainnet |
| 2026-12-11 | After a wallet prompt is handled, the extension brings the browser back to the front (section 4, item 11); verified on macOS with PurityWallet |
| 2026-12-11 | Phase 1 acceptance passed (M-5 still limited by open items O-1, O-2); Firefox, Safari and Edge proceed in parallel |
| 2026-12-11 | Minimum versions are set by `MessageSender.documentId`: Firefox 153 (current ESR), Safari 18.4; the Edge build is byte-for-byte identical to Chrome's and is not packaged separately |
| 2026-12-11 | Firefox's extension page CSP is written explicitly as `script-src 'self'`, dropping Firefox MV3's default `upgrade-insecure-requests`; otherwise `ws://127.0.0.1` to the loopback relay is upgraded to `wss://` and fails |
| 2026-12-11 | Safari is macOS only; the wrapper app's bundle identifier is `com.puritywallet.bridge` |
| 2026-12-11 | Edge acceptance passed: Edge on Windows integrated with PurityWallet on macOS through the public relay |
| 2026-12-15 | The public relay is prefilled with `wss://relay.bitcoinpurity.org` by default and written into the pairing link together with the loopback relay; the user can edit or remove it; supersedes 2026-12-10 "no public relay is built in" |
| 2026-12-16 | List on the Chrome Web Store, Edge Add-ons and AMO (publicly listed), superseding 2026-12-10 "no store listing"; upload manually first, no CI auto-submission; Safari not listed for now |
| 2026-12-16 | License is MIT; the privacy policy is published at `https://downloads.bitcoinpurity.org/pwc-bridge/privacy-policy.html` |
| 2026-12-16 | Each extension package includes `THIRD_PARTY_LICENSES.txt`, listing the bundled third-party packages and their license texts |
| 2026-12-17 | Store screenshots keep using the demo wallet and test page rather than real PurityWallet shots; the Firefox extension ID stays `pwc-bridge@puritywallet`; the LICENSE copyright holder stays "Bitcoin Purity contributors" |
| 2026-12-17 | List Safari on the Mac App Store (macOS only) under the user's individual Apple Developer account, superseding 2026-12-16 "Safari not listed for now"; the user archives and uploads from Xcode on a Mac |
| 2026-12-17 | Manual acceptance is no longer restricted to testnet or regtest wallets |
| 2026-12-17 | The Safari wrapper app's bundle identifier is `au.com.bitcoininstitute.pwcbridge` (the extension: `au.com.bitcoininstitute.pwcbridge.Extension`), superseding `com.puritywallet.bridge` of 2026-12-11 |
| 2026-12-17 | The Mac App Store version is not distributed in France or China mainland |
| 2026-12-17 | CI does not create the GitHub Release: on a tag it only zips the packages as an artifact of the Buildkite build, and the user creates the Release by hand. GitHub declines a `contents: write` token for Buildkite's GitHub App, and CI keeps no personal access token |
| 2026-12-21 | Safari also ships on iOS and iPadOS, superseding 2026-12-11 "Safari is macOS only": the same wrapper project gains iOS targets with the same bundle identifiers, listed as the iOS platform of the same App Store Connect app. Only a wallet on another device, through a public relay, is supported there; a wallet on the same iPhone waits for pwc-spec (open item O-9). See `docs/tasks/TASK-017.md` |
| 2026-12-22 | The minimum for Safari on iPhone and iPad is iOS and iPadOS 26.0: Safari on iOS 18.4 did not list the extension in the Simulator, also with a minimal manifest, and Safari on iOS 26.0 did. iOS 18.5 and later 18.x were not tried. The manifest's `strict_min_version` stays 18.4, which macOS uses |
