# TASK-016 List Safari on the Mac App Store

Status: wrapper project committed and M-12 passed (2026-12-17); waiting for the user to create the app in App Store Connect, archive and submit (steps 5–8)

The Safari version is the wrapper app of TASK-011, distributed through the Mac App Store under the user's individual Apple Developer account. CI does not build or submit it.

## Materials

| File | Content |
|---|---|
| `store/listing.md`, section "Mac App Store" | App Store Connect fields: name, subtitle, description, keywords, URLs, category, age rating, App Privacy, export compliance, App Review notes |
| `store/images/app-icon-1024.png` | App icon, 1024×1024, rendered by `node scripts/icons.mjs` |
| `store/images/screenshot-*.png` | Screenshots, 1280×800 (a Mac size, 16:10) |
| `store/privacy-policy.html` | Privacy policy, the same URL as the other stores |

## Steps on a Mac

1. Generate the wrapper project and pass M-12 in `docs/manual-tests.md` first (TASK-011). In particular, the loopback relay `ws://127.0.0.1` must work from Safari; if it does not, stop and do not submit. (Done 2026-12-17.)
2. In Xcode, put `store/images/app-icon-1024.png` into the app target's `AppIcon`. (Done: `AppIcon` holds all ten macOS sizes rendered from it.)
3. Set the version: the app's and the extension's `MARKETING_VERSION` equal the manifest's `version`; `CURRENT_PROJECT_VERSION` (build number) grows with every upload. (Done for the first upload: `0.1.0`, build 1.)
4. Commit `safari/` without the signing team: select the team in Xcode for archiving, but do not commit the `DEVELOPMENT_TEAM` lines it writes into `PWC Bridge.xcodeproj/project.xcproj`. (Done.)
5. In App Store Connect: Apps → "+" → New App, platform macOS, name `PWC Bridge`, bundle ID `au.com.bitcoininstitute.pwcbridge` (register it under Certificates, Identifiers & Profiles if it is not listed), SKU `pwc-bridge-safari`.
6. Fill in the fields from `store/listing.md`, upload the screenshots, and attach a screen recording that shows pairing with a wallet and a website using it (App Review information → Attachment).
7. `npm run build`, then in Xcode: Product → Archive → Distribute App → App Store Connect → Upload.
8. Select the uploaded build in the version, answer export compliance as in `store/listing.md`, and Submit for Review.

## Open decisions and risks

- **Account type.** App Review Guideline 3.1.5 allows apps that facilitate virtual currency storage only from developers enrolled as an organization. PWC Bridge stores no keys and no currency, and the App Review notes say so, but a reviewer may still apply that rule. If it is rejected for this reason, the options are to explain in App Review's Resolution Center, or to enroll as an organization.
- **Availability in France.** For apps with non-exempt encryption, App Store Connect requires a French encryption declaration before distributing in France. Decide whether to file it or to leave France out of the availability list.
- **The name.** `PWC Bridge` must still be free in the App Store; App Store Connect says so when creating the app.
- **Screenshots** are rendered in Chromium without browser chrome (decision of 2026-12-17). Safari screenshots can replace them later.
- An extension installed from the App Store has a different origin than a locally built one, so existing pairings do not carry over and must be redone.
