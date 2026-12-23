# TASK-011 Safari packaging

Status: done. Wrapper project `safari/` committed; M-12 passed on 2026-12-17 (macOS 27.2.1, Safari 27.2, Xcode 27.3)

- `platform/safari/manifest.json`, output `dist/safari`; minimum Safari 18.4 (`MessageSender.documentId`). This task covers macOS; the iOS targets of the same project are TASK-017.
- The wrapper project lives in `safari/PWC Bridge/` and references `dist/safari` without copying the extension files, so run `npm run build` before building in Xcode. Signing certificates and team IDs stay out of the repository. It was generated from the repository root with:

```bash
npm run build
```

```bash
xcrun safari-web-extension-converter dist/safari --project-location safari --app-name "PWC Bridge" --bundle-identifier au.com.bitcoininstitute.pwcbridge --macos-only --no-open
```

- Xcode 27 writes the project as `PWC Bridge.xcodeproj/project.xcproj` (not `project.pbxproj`). Changed after conversion:
  - the app's bundle identifier: the converter replaces the last component of `--bundle-identifier` with the app name (`…PWC-Bridge`) for the app but not for the extension; set to `au.com.bitcoininstitute.pwcbridge`, with the extension `au.com.bitcoininstitute.pwcbridge.Extension`, which must start with the app's identifier (the project was first generated with `com.puritywallet.bridge`, replaced on 2026-12-17 before the app was created in App Store Connect);
  - `MACOSX_DEPLOYMENT_TARGET`: the converter wrote 27.2 for the project and 12.0 for the extension; both are now 13.0 from the project, the oldest macOS that runs Safari 18.4;
  - `MARKETING_VERSION` of both targets equals the manifest's `version`; `CURRENT_PROJECT_VERSION` started at 1 and grows with every App Store upload (now `0.1.1`, build 2);
  - `AppIcon` is rendered from `store/images/app-icon-1024.png` (all ten macOS sizes).
  - the app's `LSApplicationCategoryType` is `public.app-category.utilities` (`INFOPLIST_KEY_LSApplicationCategoryType`), the category in App Store Connect; without it the upload is refused.
- The converter warns that Safari does not support `world`, `type` and `incognito`; in practice the `MAIN` world page script and the module background work (M-12).
- The background is a non-persistent `scripts` page, not a `service_worker`: in Safari 27.2, `new WebSocket()` in an extension service worker deadlocks its WebContent process.
- Verified in M-12: the background reaches the loopback relay at `ws://127.0.0.1`; the Promise form of the `chrome.*` APIs works; Safari comes back to the front after a wallet prompt is handled.
