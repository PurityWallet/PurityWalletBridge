# TASK-017 Safari on iOS and iPadOS

Status: implemented and checked in the iOS 27.0 Simulator on iPhone and iPad, with a pairing over the public relay (2026-12-27); minimum iOS 26.0 (2026-12-22); store screenshots taken; M-13 steps 1, 2, 5 and 6 passed on an iPhone and the screen recording is made (2026-12-27); not run on an iPad device; version 0.1.1 (build 1) submitted for App Review on 2026-12-27, approved and listed on the App Store (recorded 2027-01-01). Decision of 2026-12-21 in `input/requirements.md`, superseding "Safari is macOS only".

## What was done

- **Xcode project.** `safari/PWC Bridge/PWC Bridge.xcodeproj` gains the targets `PWC Bridge (iOS)` and `PWC Bridge Extension (iOS)`, written by hand after the converter's multiplatform output. The macOS targets, their settings and their files are unchanged, except that every target now names its product by id, because two products share each name. `--rebuild-project` was not used: with Xcode 27.3 it does nothing without `--force`, and with `--force` it regenerates the whole project in another layout and resets every edit of TASK-011 and TASK-016 (versions, deployment target, category, icons).
- **iOS targets.** Bundle identifiers as on macOS (`au.com.bitcoininstitute.pwcbridge`, `….Extension`); `IPHONEOS_DEPLOYMENT_TARGET` 26.0 (see below); iPhone and iPad; `MARKETING_VERSION` 0.1.1, `CURRENT_PROJECT_VERSION` 1 (build numbers count per platform). The extension target shares `SafariWebExtensionHandler.swift`, `PWC Bridge Extension/Info.plist` and the files of `dist/safari` with the macOS one. The app's own files are in `safari/PWC Bridge/iOS (App)/`; it shares `Icon.png` and `Style.css` with the macOS app.
- **App icon.** `node scripts/icons.mjs` renders `store/images/app-icon-ios-1024.png` (opaque, full square, no alpha channel) and copies it into the iOS `AppIcon`.
- **Container app.** One page that says how to turn the extension on (Settings → Apps → Safari → Extensions, allow on all websites) and that the wallet must be on another device.
- **Pairing page** (`src/ui/`). Where `runtime.getPlatformInfo()` reports `ios`, as Safari does on iPhone and iPad: the loopback relay is offered but not chosen, the page says to pair a wallet on another device, fields use 16px text so that Safari does not zoom the page, and the loopback option wraps beside its checkbox. Covered by an end-to-end test in `test/e2e/pairing.spec.ts`.
- No change to the manifest, the background or the protocol code.

## Checked in the Simulator

iPhone 18 Pro, iOS 27.0, Xcode 27.3, with the demo wallet of pwc-spec on the Mac (the Simulator shares the Mac's loopback interface, so the loopback relay stands in for a relay both sides reach):

- the app installs and shows its page; Settings → Apps → Safari → Extensions lists PWC Bridge, with "Allow Extension" and "All Websites: Allow";
- PWC Bridge appears in Safari's page menu, and tapping it opens the extension page in a tab (`action.onClicked`, `tabs.create`);
- the pairing page shows the iPhone wording, with the loopback relay not chosen;
- pairing: the link and QR code appear, "Copy link" fills the clipboard, the six digits match the wallet's, and the wallet is listed after confirming;
- test page (`http://localhost`): Find Providers announces the wallet (`world: "MAIN"` and the module background work), Request permissions reaches the wallet as a request of the website, List wallets and accounts returns the accounts.

iPhone 18 Pro Max and iPad Pro 13-inch (M5), iOS 27.0, on 2026-12-27, with a Release build and the demo wallet listening only on `wss://relay.bitcoinpurity.org`:

- pairing over the public relay completes on both, with the loopback relay left unchecked and the same six digits on both sides;
- the test page finds the wallet, gets its permissions and lists the accounts through the public relay;
- Safari on iPad reports `ios`: the page shows the wording for iPhone and iPad;
- on the iPad the pairing is still there after Safari restarts and after the app is installed over itself. One extension page that Safari restored after the Simulator had restarted and the app had been installed again did not react to "Start pairing"; opening the page again from the toolbar helped. In a second try Safari closed that page by itself.

iPhone 16 Pro, iOS 27.3.1, on 2026-12-27, run by the user with PurityWallet 1.2.2 on a Mac, the public relay and the test page behind an https tunnel (M-13):

- the app installs from Xcode, the extension turns on, and pairing completes;
- a permission request approved in the wallet while the iPhone was locked for more than 60 seconds reaches the page after the return (step 5);
- after every tab was closed and Safari left for several minutes, the wallet answers again without a new pairing (step 6).

So the two steps that could have stopped this task pass. The time to the first answer was not noted.

Also: the macOS scheme still builds, with the same bundle identifier, version 0.1.1 (2) and minimum macOS 13.0; type checking, 49 unit tests and the 33 Chromium end-to-end tests pass.

## Not done, and open

- **Safari on iOS 18.4 does not list the extension, so the minimum is iOS 26.0.** On an iOS 18.4 Simulator (22E238) the app runs and the system registers the extension (`pluginkit` lists it), but Settings → Apps → Safari → Extensions says "No extensions installed", also with a manifest reduced to name, version and action. So the cause is not a manifest key; whether it is the Simulator, the Xcode 27.3 build or iOS 18.4 itself is not known. On an iOS 26.0 Simulator (23A343) the same build is listed (only that was checked there; the whole flow ran on 27.0). `IPHONEOS_DEPLOYMENT_TARGET` is therefore 26.0. iOS 18.5 and later 18.x were not tried; lowering the minimum needs a device or simulator of that version that lists the extension.
- **Rest of M-13 on a device**: a wallet on another phone (step 3), returning to the requesting tab (step 7), a wallet on the same iPhone (step 8, expected to fail) and iPad (step 9) have not been run on a device. iPad ran in the Simulator only.
- **Store**: on 2026-12-27 the iOS platform was added in App Store Connect and version 0.1.1 filled in with the texts and screenshots; build 1 was uploaded and selected the same day, with export compliance answered as for the Mac (standard algorithms, not distributed in France); submitted for App Review the same day, with manual release. App Review approved it and it is listed on the App Store (the user's report of 2027-01-01, the day Apple's email arrived). The iOS app is not offered on Apple silicon Macs or on Apple Vision Pro, where it has not been tested (Pricing and Availability; both can be turned on later). The screen recording made on 2026-12-27 is attached for App Review, shortened and compressed, and is not in the repository. The screenshots are in `store/images` and the listing text is in `store/listing.md`. An unsigned iOS archive of `main` built on 2026-12-27 (0.1.1, build 1).
- Open item O-9 (a wallet on the same iPhone) is recorded in `docs/requirements/product-spec.md`.

The rest of this file is the assessment of 2026-12-17 that led to the decision.

## Conclusion

**Partly feasible.** PWC Bridge can ship as a Safari Web Extension on iPhone and iPad with no change to the protocol code, but only for **a wallet on another device** (a Mac, a PC, another phone), reached through the public relay `wss://relay.bitcoinpurity.org`. Safari on the iPhone stays in the foreground while the User approves on the other device, so the flow is the one Edge on Windows already passed (M-8).

**A wallet on the same iPhone does not work** with pwc-spec at `015a81e` and its `pwc-client-js`:

- The loopback relay cannot be used: a wallet app's relay stops when iOS suspends the app, which happens as soon as the User is back in Safari.
- The public relay does not help either: PWC events are ephemeral (kind `27180`) and relays do not store them; requests to an offline Provider are lost (REMOTE §8, RA-03). On one iPhone, one of the two apps is always in the background and suspended.
- pwc-spec has a profile for this case, PWC-TRANSPORT-MOBILE v0.1.0 (wake link, return link), but `pwc-client-js` implements none of it, BROWSER bridge mode does not use it, and its "open the wake link, then ping, then send" sequence assumes the Client keeps running after it sends the User to the wallet, which a Safari extension on iOS cannot count on. Section 2 of `input/requirements.md` forbids working around the library, so this is an open item for pwc-spec (proposed O-9 below), not work for this task.

On iPad, Split View or Stage Manager keeps Safari and the wallet in the foreground together, so a wallet on the same iPad may work; only a device test can tell.

## Answers

### 1. Loopback relay `ws://127.0.0.1:27180`

Not usable on iPhone. A third-party iOS app gets no background execution for a server socket: once the wallet is in the background, iOS suspends it within seconds and its listener stops. Safari is in the foreground whenever a website calls the extension, so the wallet is in the background, and its loopback relay is gone. The loopback relay could work only while both apps are on screen (iPad Split View or Stage Manager), and only if the wallet has an iOS version that runs one; whether PurityWallet does is to be confirmed with the wallet.

A same-iPhone wallet would also fail on the public relay, as explained above. So on iOS the extension works only with the public relay, and only with a wallet on another device.

What to change: the pairing page defaults to "A wallet on this computer" with port 27180 (`src/ui/ui.html`). On iOS it should be unchecked by default and worded for a phone. A loopback relay left in an iOS pairing does no harm (`RelayConnection` keeps retrying it with a backoff up to 60 s), but offering it by default is misleading.

### 2. Background page and WebSocket while the User is in the wallet

iOS requires a non-persistent background (Apple, WWDC21 "Meet Safari Web Extensions on iOS"; "Optimizing your web extension for Safari"). `platform/safari/manifest.json` already declares `"background": { "scripts": [...], "persistent": false }`, so the manifest needs no change. The service worker deadlock of TASK-011 was seen on macOS; with a `scripts` background it does not matter on iOS either.

What happens when the User leaves Safari:

- iOS suspends Safari and its web content soon after it goes to the background. The extension background is unloaded when the User is not interacting with the extension (Apple's optimization guide), and developer forums report background scripts that stop answering after about 30 seconds on iOS 17.4 to 26. WebKit bug 308073 (iOS 26.3) reports a new `WebSocket` stuck in `CONNECTING` after returning from the background. These are reports, not documentation, so they must be checked on a device (M-13).
- The extension does not need its WebSocket while the User approves. Prompting methods return an Operation in an `awaiting_*` state at once (Core §9); the page then polls `operation.get` (the test page does so every second, `examples/test-page/page.js`, `finished`). A suspended page polls nothing; on return it polls again.
- If the background was unloaded, the next request goes through the recovery already built for MV3 (`input/requirements.md`, section 4, item 10): the content script's port disconnects, the content script reconnects after 1 s (`src/content/index.ts`), the background runs `resume(store)` and finds the document's delegated session in `bridge/sessions` (`src/background/documents.ts`). A request in flight at that moment fails with `PROVIDER_UNAVAILABLE`, `retryable: true` ("The extension cannot be reached. Reload the page."). The page may retry a read with the same `idempotency_key`, and Core idempotency makes that safe. A prompting request (`session.requestPermissions`, `psbt.sign`, `message.sign`) cannot be retried automatically: without a new click the extension rejects it with `POLICY_VIOLATION` before the wallet sees the key (open item O-6). The page recovers its Operation with `operation.get` instead, or retries from the User's next click.
- If only the WebSocket was closed, `RelayConnection` (`pwc-client-js/src/relay.ts`) reconnects with a backoff that starts at 1 s and doubles up to 60 s, and resubscribes. Events sent while it was down are not replayed (REMOTE §8). A request has a 30 s window (`RESPONSE_WINDOW` in `pairing.ts`), counted by a `setTimeout` that may fire right on resume if Safari was suspended longer than that.

So, with the wallet on another device, the result reaches the page: either the poll after the User returns gets it, or one poll fails with `PROVIDER_UNAVAILABLE` and a later `operation.get` gets it. That later call is the page's job: the test page's `finished` stops polling at the first error, so on the test page the User checks the outcome with another request. What remains to measure on a device: how long the first request after a return takes when the background was unloaded, and whether WebKit bug 308073 hits extension backgrounds (if it does, the relay connection never comes back until Safari is restarted, and that is a blocker to report to Apple).

With a wallet on the same iPhone, this does not hold: the wallet is suspended when Safari polls, so `operation.get` fails until the User opens the wallet again.

### 3. Returning to the browser (TASK-014)

Not possible on iOS; the User returns by hand.

- An app in the background cannot bring itself to the foreground on iOS, and the extension's background is suspended with Safari anyway.
- `windows.update` is not supported on iOS (Apple, "Assessing your Safari web extension's browser compatibility"). `tabs.update(..., { active: true })` is supported. `refocus` in `src/background/index.ts` calls `tabs.update` first and `windows.update` after it, and catches the rejection, so it needs no change: on iOS it switches to the requesting tab if the User changed tabs, which is correct.
- With a wallet on another device, Safari never left the foreground, so there is nothing to return from.
- With a wallet on the same iPhone, the User taps the "◀ Safari" back button in the status bar (shown only when Safari opened the wallet by a link) or uses the app switcher. MOBILE §5 has the wallet open a `return` URL, but a `return` URL bound at pairing opens a new Safari tab or the container app, not the requesting tab, and `pwc-client-js` cannot put `return` in the pairing link.

M-10 on iOS therefore covers only the tab switch.

### 4. Pairing on the same device

- **Wallet on another device** (the supported case): the extension page shows the QR code and the link. A phone wallet scans the code from the iPhone or iPad screen. A wallet on a Mac pastes the link, which reaches the Mac through Universal Clipboard after "Copy link". Both should work; M-13 checks them.
- **Wallet on the same iPhone**: the QR code cannot be scanned, but "Copy link" and pasting in the wallet works if the wallet accepts a pasted link; an "Open in wallet" link (`pwc-remote://…`, MOBILE §4.1) would be a small addition to `src/ui/`. The pairing itself then fails for the reason in the conclusion: the wallet sends `remote.paired` while Safari is in the background, the extension is not listening, and the ephemeral event is lost; the invitation expires after 10 minutes. M-13 records this so that the listing does not promise it.

### 5. Project and App Store

**Project.** Two ways; the first keeps the TASK-011 edits:

- Add iOS to the existing project: `xcrun safari-web-extension-converter --rebuild-project "safari/PWC Bridge/PWC Bridge.xcodeproj"`. Apple's current "Packaging a web extension for Safari" page gives this option under `xcrun safari-web-extension-packager`, WWDC21 under the converter's name; check which tool Xcode 27 has (`xcrun --find safari-web-extension-packager`) before the spike. Apple documents that it writes a new project with macOS and iOS targets; check whether it accepts Xcode 27's `project.xcproj` and where it writes. Then reapply the edits listed in `docs/tasks/TASK-011.md` to the new targets.
- Or convert again without `--macos-only` (multiplatform is the default; `--ios-only` also exists) into a scratch folder, and reapply every TASK-011 edit.

Settings for the iOS targets:

| Setting | Value |
|---|---|
| App bundle ID | `au.com.bitcoininstitute.pwcbridge`, the same as macOS (needed for universal purchase) |
| Extension bundle ID | `au.com.bitcoininstitute.pwcbridge.Extension` |
| `IPHONEOS_DEPLOYMENT_TARGET` | 18.4: Safari's version follows iOS, and `MessageSender.documentId` needs Safari 18.4 (set to 26.0 on 2026-12-22, see "Not done, and open") |
| Devices | iPhone and iPad |
| `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` | As TASK-016 step 3: equal to the manifest's `version`; the build number grows with every upload |
| `AppIcon` | iOS takes a single 1024×1024 image, which must be opaque, with no alpha channel, and fill the whole square (iOS applies the rounded mask). `store/images/app-icon-1024.png` cannot be used: it is the macOS icon, an 824-pixel body on a transparent canvas. Add a second render to `scripts/icons.mjs`, e.g. `store/images/app-icon-ios-1024.png`, with a solid background and no margin |
| Signing | Team selected in Xcode only, `DEVELOPMENT_TEAM` not committed (TASK-016 step 4) |

The container app's page (`Resources/Base.lproj/Main.html`, `Script.js`) needs iOS wording: on iOS the extension is turned on in Settings → Apps → Safari → Extensions (or from the "aA" menu), not in Safari Settings.

The extension needs no new manifest. To check on a device: the `action.onClicked` page opening (the action lives in Safari's extensions menu on iOS), `world: "MAIN"` and `"type": "module"` on iOS 18.4, which M-12 tested only on macOS Safari 27.2.

**App Store Connect.** Open the existing PWC Bridge app record (TASK-016 step 5), App Information → Add Platform → iOS. The iOS version gets its own description, promotional text and screenshots; the other fields carry over. Archive and upload the iOS scheme separately from the macOS one. Once App Review approves both platforms, the app becomes a universal purchase, and a platform can no longer be removed from the record. Guideline 3.1.5 (account type) and the French encryption declaration apply exactly as in TASK-016.

**Screenshots** (PNG or JPEG, no alpha channel; App Store Connect scales the largest set down):

| Set | Size, portrait |
|---|---|
| iPhone 6.1" or 6.3" (required, seen in App Store Connect on 2026-12-27) | 1206×2622, also accepted 1179×2556 |
| iPhone 6.9" (optional) | 1320×2868, also accepted 1290×2796 |
| iPad 13" (required because the app runs on iPad) | 2064×2752, also accepted 2048×2732 |

Check the sizes on Apple's "Screenshot specifications" page when uploading, as they change with new devices. `scripts/store-images.mjs` renders 1280×800 Chromium shots; iPhone and iPad shots should come from the Simulator or a device, showing the extension page in Safari, a website using the wallet, and the wallet on another device.

**`store/listing.md`**, section "Mac App Store":

- Add an "iOS" subsection with its own promotional text and description: replace "Click the toolbar icon" with the extensions menu ("aA" or the puzzle icon); replace step 1 with turning the extension on in Settings → Apps → Safari → Extensions and allowing it on all websites; say that the wallet must be on another device, through the public relay, and drop "A wallet on this Mac connects through its loopback relay".
- Screenshots row for iPhone 6.9" and iPad 13".
- App Review notes: how to enable the extension on iOS; that the reviewer needs the demo wallet on a Mac or PC (`store/review-notes.md` should get an iOS section); a screen recording made on an iPhone.
- The section header "Mac App Store (App Store Connect)" becomes "App Store (App Store Connect): macOS and iOS".

## Open item

Recorded in section 7 of `docs/requirements/product-spec.md`:

| ID | Problem | Impact | Needed |
|---|---|---|---|
| O-9 | Relays do not store PWC events, and an iOS app cannot stay connected in the background; `pwc-client-js` implements none of PWC-TRANSPORT-MOBILE (`wake_url`, `return`), and BROWSER bridge mode does not use it | A wallet on the same iPhone as Safari can neither pair nor answer requests | pwc-spec defines how a browser extension reaches a wallet on the same phone (offline delivery, or wake and return for bridge mode), and the library implements it |

## Manual test

M-13 in `docs/manual-tests.md`.

## Steps and effort

| Step | Content | Effort |
|---|---|---|
| 1 | Decide: start this task, accept "wallet on another device only" for iOS, and amend the 2026-12-11 decision | User |
| 2 | Spike: add the iOS targets (above), run M-13 steps 1–7 on an iPhone. Stop if step 5 or 6 fails (WebKit bug, background never recovering) | 1 day |
| 3 | Code: on iOS, the loopback option unchecked by default and worded for a device (detect the platform at runtime, e.g. `runtime.getPlatformInfo()`, since all browsers share one build); optional "Open in wallet" link; container app page wording; unit and end-to-end tests stay green | 1–2 days |
| 4 | Docs: `input/requirements.md` (minimum iOS 18.4, iOS limited to a wallet on another device, decision row), `docs/manual-tests.md` (M-13), product-spec O-9, README, TASK-011 | 0.5 day |
| 5 | Store: opaque iOS app icon (`scripts/icons.mjs`), iPhone and iPad screenshots, `store/listing.md` and `store/review-notes.md` as above, screen recording on an iPhone | 1 day |
| 6 | App Store Connect: Add Platform iOS, archive and upload the iOS build, submit | User, plus App Review |

About 3.5–4.5 working days after the decision, plus App Review. Support for a wallet on the same iPhone is not estimated: it waits for O-9.

## Sources

- Apple: "Packaging a web extension for Safari" and WWDC21 10104 "Meet Safari Web Extensions on iOS" (converter, `--rebuild-project`, iOS windows); "Optimizing your web extension for Safari" (non-persistent background on iOS); "Assessing your Safari web extension's browser compatibility" (`windows.update` unsupported on iOS); App Store Connect Help, "Add platforms", "Universal purchase", "Screenshot specifications".
- Reports, to confirm on a device: Apple Developer Forums threads 756309, 758346, 764594 (background unresponsive after about 30 s on iOS); WebKit bug 308073 (WebSocket stuck after returning from the background, iOS 26.3).
- pwc-spec at `015a81e`: REMOTE §5.7, §8, RA-03; MOBILE v0.1.0 §4–§6; `pwc-client-js/src/relay.ts`, `pairing.ts`.
