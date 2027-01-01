# Product spec: PWC Bridge

Kept consistent with `input/requirements.md`; where the two disagree, the requirements entry point wins.

## 1. Product

PWC Bridge is a browser extension. It is not a wallet itself: it pairs once with the user's PWC wallet (such as PurityWallet) and from then on forwards web pages' requests to the wallet, which displays and approves every request.

| Role | Description |
|---|---|
| Web page | PWC Client; its identity is the origin given by the browser |
| Extension | REMOTE Client, paired with the wallet as a delegator; takes the origin from browser APIs and reports it to the wallet |
| Wallet | REMOTE Provider, implements delegated principals; displays all prompts |
| Relay | The loopback relay of a wallet on the same machine, or a public Nostr relay; an untrusted transport channel |

## 2. User-visible behavior

### 2.1 Extension UI

Clicking the toolbar icon opens the extension's own page (in a tab), containing:

- **Paired wallets**: name and `provider_id`; a wallet whose most recent request got no answer carries an "open the wallet" hint; each wallet has an Unpair button.
- **Pairing**:
  1. Choose "a wallet on this computer" (loopback relay port, default 27180) and/or public relays (one `wss://` address per line, prefilled with `wss://relay.bitcoinpurity.org` by default, editable and removable), then click Start pairing.
  2. The UI shows a `pwc-remote:` link (copyable) and its QR code, valid for 10 minutes, cancelable.
  3. After the wallet answers, a six-digit comparison code is shown with the question "does the wallet show the same code"; there are only Yes / No buttons and no default approval.
  4. Yes: the wallet joins the list and web pages can discover it. No: the pairing is discarded and the user is told to delete that pairing in the wallet.
- The toolbar icon shows a `!` badge while a wallet is not answering.

The extension displays nothing inside web pages; approval happens only in the wallet.

### 2.2 For web pages

- An eligible document (top-level, secure context, `https` or `http` on a loopback host) receives one `pwc:announceProvider` per paired wallet at document start and after each `pwc:requestProvider`. With no pairing, none.
- Results and errors of `provider.request({ method, params })` all come from the wallet; the extension itself produces only these errors:

| Error | When |
|---|---|
| `INVALID_ARGUMENT` | `method` is not a string; `params` is not an object JSON can represent (functions, circular references, `Date`, `BigInt`, etc.) |
| `UNAUTHENTICATED` | The request comes from an ineligible document (iframe, opaque origin, non-loopback `http`, non-secure context) |
| `POLICY_VIOLATION` | `session.requestPermissions`, `psbt.sign` or `message.sign` is called without user activation |
| `PROVIDER_UNAVAILABLE` | The wallet's relay is unreachable, or the wallet did not answer within 30 seconds; the wallet is no longer paired; the extension was reloaded |
| `INTERNAL_ERROR` | Internal extension failure (no details) |

- Documents holding `events:read` receive the wallet's events as `pwcevent`.
- After the user has handled a web page's request in the wallet (approved, rejected or timed out), when the page queries and sees that operation finished, the extension brings the requesting tab and its window back to the front. This relies on the page querying the operation status (`operation.get` or re-sending the same request); pages that only use events and never query do not trigger it. On macOS it brings Chrome back to the front; on Windows, the system's focus-stealing prevention may only flash the taskbar icon.
- After a document navigates, reloads or closes, its delegated session is closed; permissions belong to the origin and remain usable by the new document. A document in a private window is a separate principal whose permissions vanish when its delegated session ends.

## 3. Target browsers

| Phase | Browser | Status |
|---|---|---|
| 1 | Chrome / Edge (Manifest V3, Chromium 116 and later) | Accepted |
| 2 | Firefox 153 and later (`dist/firefox`) | Implemented, automated tests pass, awaiting manual acceptance |
| 3 | Safari 18.4 and later, macOS (`dist/safari`, Xcode wrapper project `safari/`) | Accepted (2026-12-17, macOS, M-12); submitted to the Mac App Store for review on 2026-12-17 (TASK-016) |
| 4 | Edge (uses `dist/chrome`) | Accepted (2026-12-11, Windows, through a public relay with a wallet on another computer) |
| 5 | Safari on iOS and iPadOS 26.0 and later (iOS targets of the same wrapper project); only a wallet on another device, through a public relay | Implemented; M-13 steps 1, 2, 5 and 6 passed on an iPhone (2026-12-27), the rest of M-13 and an iPad device are open; 0.1.1 listed on the App Store (recorded 2027-01-01), see `docs/tasks/TASK-017.md` |

Release: after a `v<version>` tag is pushed and CI tests pass, `dist/chrome` and `dist/firefox` are zipped as `pwc-bridge-chrome-v<version>.zip` and `pwc-bridge-firefox-v<version>.zip` and kept as one artifact of the Buildkite build; the user downloads it and publishes the zips as a GitHub Release by hand. Chrome and Edge load it with "Load unpacked"; the Firefox zip is not signed by Mozilla, so release Firefox can only load it as a temporary add-on. The user builds the Safari version with Xcode on a Mac.

Store listing: the user manually submits the zips of the same version to the Chrome Web Store, Edge Add-ons (the same zip as Chrome) and AMO (publicly listed, with a source package). Store materials are in `store/`; submission steps are in `docs/tasks/TASK-015.md`. Safari is listed on the Mac App Store: the user archives the wrapper app in Xcode on a Mac and uploads it to App Store Connect under their individual Apple Developer account; steps are in `docs/tasks/TASK-016.md`. The iOS and iPadOS version is the iOS platform of the same App Store Connect app (`docs/tasks/TASK-017.md`). An extension installed from a store has a different ID than an unpacked one, so existing pairings do not carry over and must be redone.

## 4. Security and privacy requirements

- The origin is taken only from `MessageSender.origin`, and the top-level decision only from `frameId === 0`; no field in a message takes part in either decision.
- Transport private keys and pairing state live only in IndexedDB of the extension origin; the extension requests no `storage` permission and writes no logs.
- Pages receive only a freshly generated per-document `uuid`, the `provider_id` and name declared by the wallet, and the extension's icon; the pairing public key is not given to pages (otherwise users could be tracked across sites).
- Loading a web page does not make the extension connect to relays: it connects only when a document first makes a request or the user opens the extension UI, so relays cannot observe the user's browsing rhythm.
- Pairing can only be started from the extension's own page; the background recognizes it by whether `MessageSender.origin` is the extension itself.

## 5. Out of scope

Extension mode (the extension acting as a wallet itself), asset display, transaction-building UI, telemetry.

## 6. Acceptance

- All unit and end-to-end tests pass (`npm test`, `npm run test:e2e`).
- The status of each BROWSER §10 item is in section 1 of `docs/manual-tests.md`.
- Manual integration with PurityWallet is in section 3 of `docs/manual-tests.md`.

## 7. Open items (need pwc-spec or wallet cooperation)

| ID | Problem | Impact | Needed |
|---|---|---|---|
| O-1 | The extension cannot learn that the wallet side unpaired it: REMOTE §7 only sends `session.expired` when the Client holds `events:read`, and the delegator's own `client_id` has no permissions; the reference implementation's `unpair_client` sends nothing either | The acceptance item "after unpairing the extension in the wallet, the wallet disappears from the extension's list" cannot be met; the wallet keeps being announced and requests fail with `PROVIDER_UNAVAILABLE` | The spec requires the wallet to notify the Client unconditionally when it ends a pairing (or to answer requests from unknown Clients verifiably) |
| O-2 | `pwc-client-js` has no interface to delete a pairing locally: `Pairing.unpair()` deletes the local record only after the wallet answers | When the wallet is offline, uninstalled or has unilaterally unpaired, the user cannot remove it in the extension, and the transport private key stays in IndexedDB | The library provides a "forget pairing locally" interface |
| O-3 | No interface to cancel an unanswered invitation | The extension can only stop displaying it; the record is kept until it expires after at most 10 minutes | The library provides an interface to cancel invitations |
| O-4 | The library has no connection status query | "Please open the wallet" can only be shown after a request times out (30 seconds) | Optional: expose relay connection status |
| O-5 | `remote.paired` carries no icon | Every Provider's `icon` is the extension's icon | Optional: the spec states where `icon` comes from in bridge mode |
| O-6 | The user activation check comes before the wallet's idempotency check (Core §8 step 5) | Automatically retrying `psbt.sign` / `message.sign` with the same `idempotency_key` after a reload gets `POLICY_VIOLATION`; the retry must follow a user click (or use `operation.get`) | The spec mentions this in §5.2 |
| O-7 | In a private window each document has its own `private: true` delegated session, and permissions vanish when the document ends (a reload invalidates them) rather than with the whole private session | Conforms to §3.3, but is stricter than "valid for the private session" | The spec confirms this is the intended behavior |
| O-8 | A wallet on the same machine changes its loopback relay port while the extension is not running | The extension never receives `remote.relaysChanged`; the pairing breaks and must be redone | The spec or the wallet defines how to recover after a port change |
| O-9 | Relays do not store PWC events, and an iOS app cannot stay connected in the background; `pwc-client-js` implements none of PWC-TRANSPORT-MOBILE (`wake_url`, `return`), and BROWSER bridge mode does not use it | A wallet on the same iPhone as Safari can neither pair nor answer requests; on iPhone and iPad only a wallet on another device is supported | pwc-spec defines how a browser extension reaches a wallet on the same phone (offline delivery, or wake and return for bridge mode), and the library implements it |
