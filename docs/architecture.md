# Architecture

## 1. Components

```text
Web page (main world)        Content script (isolated)     Service worker                     Wallet
┌──────────────┐  window     ┌──────────────┐  runtime     ┌──────────────────────────┐  REMOTE  ┌──────────┐
│ inpage.js    │◄─message──►│ content.js   │◄──Port─────►│ background.js            │◄─relay─►│ Provider │
│ page API     │ (this doc)  │ relay only   │ (this doc)   │ pwc-client-js + policy   │          └──────────┘
└──────────────┘             └──────────────┘              └────────────┬─────────────┘
                                                                         │ runtime Port
                                                            ┌────────────▼─────────────┐
                                                            │ ui.html, extension page  │
                                                            │ pairing, wallet list     │
                                                            └──────────────────────────┘
```

| Component | Source | Runs in | Responsibility |
|---|---|---|---|
| Page interface | `src/inpage/` | Page main world, top-level documents only | Announces Providers; `request()` converts `params` to JSON text; dispatches `pwcevent`. Holds no secrets |
| Content script | `src/content/` | Isolated world, all `http(s)` documents and frames | Accepts only messages from its own document's `window`; generates this document's `uuid` for each wallet; reads `navigator.userActivation`; holds this document's Port |
| Service worker | `src/background/` | Extension origin | Determines the principal from `MessageSender`, runs checks, talks to the wallet with `pwc-client-js`, manages the document-to-delegated-session mapping |
| Extension page | `src/ui/` | Tab on the extension origin | Pairing flow, wallet list, unpairing |
| Shared | `src/shared/` | — | Origin decisions, JSON conversion, error shape, message types |

The content script is injected into all frames so that requests forced through by ineligible documents get `UNAUTHENTICATED` (BROWSER §3.2); the page interface is injected only into top-level documents, and there are Providers to announce only after the background has confirmed the document is eligible.

## 2. Principal determination

`principalOf(sender)` in `src/shared/origin.ts` is the single decision point:

- `sender.frameId === 0`, with a `documentId` and a `tab`;
- `sender.origin` is an `https` origin, or an `http` origin whose host is `localhost`, `127.0.0.0/8` or `[::1]`;
- `private` is taken from `sender.tab.incognito`.

No field in the message body takes part in the decision. The secure context is checked by the content script with `window.isSecureContext` (requests from non-secure contexts end with `UNAUTHENTICATED` right in the content script).

## 3. Request path and check order

1. Page interface: `method` must be a string and `params` is strictly converted by `jsonText()`; otherwise `INVALID_ARGUMENT`.
2. Content script: attaches the wallet identifier matching that `uuid` in this document and `navigator.userActivation.isActive`, and sends it to the background over the Port.
3. Background `perform()` (`src/background/requests.ts`) checks in order:
   1. Ineligible document → `UNAUTHENTICATED` (the wallet is not contacted);
   2. `method` is not a name, or `params` is not JSON object text → `INVALID_ARGUMENT`;
   3. Wallet not paired → `PROVIDER_UNAVAILABLE`;
   4. One of the three prompting methods without user activation → `POLICY_VIOLATION`;
   5. Forward: `Documents.forward()`.
4. The remaining checks (Core §8) are done by the wallet, and its result or error is returned as is.
5. Back to the front: `served()` records, per document, the Operations in an `awaiting_*` state in responses; when a later response to that document reports the same Operation in a terminal state, `refocus()` calls `chrome.tabs.update(…, { active: true })` and `chrome.windows.update(…, { focused: true })`. No extra permissions are needed.

## 4. Documents and delegated sessions

`Documents` in `src/background/documents.ts`:

- The mapping `documentId → wallet → delegateId` is written to IndexedDB (key `bridge/sessions`) on every change.
- The first time a document makes a request to a wallet, `remote.openDelegate` is called with principal `{ kind: "web_origin", origin, private }`; concurrent requests from the same document share one open.
- When the wallet signals with `UNAUTHENTICATED` that the session is no longer valid, reopen once and resend once (BROWSER §7.4 step 5).
- When a document's Port disconnects (navigation, reload, close, entering bfcache), its session ends: the mapping is deleted and `remote.closeDelegate` is called; later responses have nowhere to be delivered.
- `remote.delegatedEvent` finds the document by `delegateId` and is sent only to that document's Port.

## 5. Service worker lifecycle

- The browser may stop the service worker at any time; everything in memory can be rebuilt from IndexedDB. Firefox does not support background service workers, so the same `background.js` runs as a non-persistent background script (event page) that is suspended when idle and restored the same way as below.
- **Lazy connection**: `resume(storage)` is called once, only when a document first makes a request or the extension page is opened (`started()`). Provider queries during page load read only the `bridge/providers` cache and do not connect to relays.
- **Keep-alive**: documents with sessions and open extension pages send a message over their Port every 20 seconds, so the service worker is not stopped for being idle and events are not lost.
- **Recovery**: after the service worker is stopped, the content script reconnects after 1 second, which starts the service worker; `resume()` restores pairings, `bridge/sessions` restores sessions, and documents keep using their existing delegated sessions.
- **Cleanup**: 10 seconds after startup, sessions of documents that have not reconnected are closed; delegated sessions that exist in the library but have no matching document are closed too (for example, those left over from before a browser restart).

## 6. Storage

The only storage is the IndexedDB database `pwc-bridge` of the extension origin (object store `values`, string keys and values), wrapped by `src/background/store.ts`:

| Key | Writer | Content |
|---|---|---|
| `pwc/index`, `pwc/invitation/<id>`, `pwc/pairing/<id>` | `pwc-client-js` | Invitations, pairings (including transport private keys), open delegated sessions |
| `bridge/sessions` | Extension | Document-to-delegated-session mapping |
| `bridge/providers` | Extension | Wallet list announced to web pages (identifier, `provider_id`, name) |
| `bridge/cancelled` | Extension | Identifiers of invitations the user cancelled that have not yet expired |

The extension requests no `storage` permission and uses no `localStorage` or cookies; `console` does not appear in the source (checked by a unit test).

## 7. Build

- `scripts/build.mjs <browser>…` bundles with esbuild into `dist/<browser>` (`npm run build` builds `chrome`, `firefox`, `safari`): the background and the extension page are ES modules, the content script and the page interface are IIFEs (no globals), and the syntax target is the browser's minimum version; then `platform/<browser>/manifest.json` and the shared `platform/icons/` are copied.
- Each package contains `THIRD_PARTY_LICENSES.txt`: the third-party packages actually bundled are found from esbuild's metafile, and their name, version, license and license text are written. The license text is taken from the nearest `LICENSE` in the package directory or its parents (excluding this repository's root); for packages without one (`qrcode-generator`), it is taken from `scripts/licenses/<package>.txt`.
- Edge uses `dist/chrome`: the build for Edge 116 is byte-for-byte identical to Chrome's.
- Manifest differences:

| | Chrome / Edge | Firefox | Safari |
|---|---|---|---|
| Background | `service_worker` (module) | `scripts` (module, event page) | `scripts` (module, non-persistent page): in Safari 27.2, `new WebSocket()` in an extension service worker deadlocks its WebContent process |
| Minimum version | `minimum_chrome_version: 116` | `gecko.strict_min_version: 153.0` | `safari.strict_min_version: 18.4` |
| Other | — | Fixed extension ID `pwc-bridge@puritywallet` (IndexedDB is kept per ID); `data_collection_permissions: none`; extension page CSP is `script-src 'self'` without the default `upgrade-insecure-requests`, so the loopback relay at `ws://127.0.0.1` can be reached | Xcode wrapper project `safari/` wraps `dist/safari`, with targets for macOS and for iOS and iPadOS; on iPhone and iPad the pairing page does not choose the loopback relay (`runtime.getPlatformInfo()` reports `ios`), and `windows.update` is not supported, so returning to the browser only switches tabs; signing certificates stay out of the repository |
- `pwc-client-js` is referenced from the submodule source via `file:vendor/pwc-spec/pwc-client-js` in `package.json`; its `@noble/*` dependencies are installed at the library's own versions.
- Browser differences live only in `platform/<browser>/`; `src/` is shared.

## 8. Testing

| Layer | Location | Run |
|---|---|---|
| Unit | `test/unit/` (`node:test`, `fake-indexeddb`) | `npm test` |
| End-to-end | `test/e2e/` (Playwright + Chromium + demo wallet); `test/firefox/` (Playwright test runner + Puppeteer driving Firefox ESR 153 over WebDriver BiDi, with the extension installed as a temporary add-on) | `npm run test:e2e` after `npm run build:wallet` (downloads Firefox to `.cache/browsers` automatically) |
| Manual | `docs/manual-tests.md`, `examples/test-page/` | — |

## 9. CI/CD

`.github/workflows/ci.yaml` (GitHub Actions format), executed by a Buildkite pipeline through the `github-actions` plugin. The plugin treats every build as a push event and decides which jobs to run from the branch and tag rules in `on.push`.

- `test`: runs on every branch push and every `v*` tag. Check out with `git` from the public URL (including submodules) → download Node.js 22.23.5 and verify its SHA-256 → `npm ci` → type check → unit tests → build the demo wallet → install the system libraries Playwright's Chromium and Firefox need (skipped on an agent without passwordless `sudo`, which must have them already) → end-to-end tests (Chromium and Firefox). On a `v*` tag it first checks that the tag matches the `version` of every `platform/*/manifest.json`, and after the tests zips the `dist/chrome` and `dist/firefox` it built and tested into `pwc-bridge-chrome-<tag>.zip` and `pwc-bridge-firefox-<tag>.zip` (with Python's `zipfile`), uploaded as the build artifact `pwc-bridge-<tag>`.

The workflow declares `permissions: {}` at the top level, no job reads `github.token`, and no secrets are used. GitHub declines to issue a `contents: write` token to Buildkite's GitHub App (build 37 of `v0.1.1`), so CI does not create the GitHub Release; the user creates it by hand from the artifact. Packaging a tag requires the Buildkite pipeline to enable Build tags.
