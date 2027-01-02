# TASK-016 List Safari on the Mac App Store

Status: version 0.1.0 (build 1) submitted for App Review on 2026-12-17, approved and listed on the Mac App Store (recorded 2027-01-01). 0.1.1 (build 2) is ready to archive and is the next upload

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
3. Set the version: the app's and the extension's `MARKETING_VERSION` equal the manifest's `version`; `CURRENT_PROJECT_VERSION` (build number) grows with every upload. (Done for the first upload: `0.1.0`, build 1. The project now carries `0.1.1`, build 2, for the next upload: in App Store Connect add a macOS version `0.1.1` before uploading it. On 2026-12-27 an unsigned archive of `main` built, with the extension files of `dist/safari`. On a Mac, 0.1.1 changes only one error text of the pairing page and stops the native message handler from logging, so 0.1.0 stays in review instead of being withdrawn for 0.1.1.)
4. Commit `safari/` without the signing team: select the team in Xcode for archiving, but do not commit the `DEVELOPMENT_TEAM` lines it writes into `PWC Bridge.xcodeproj/project.xcproj`. (Done.)
5. In App Store Connect: Apps → "+" → New App, platform macOS, name `PWC Bridge`, bundle ID `au.com.bitcoininstitute.pwcbridge` (register it under Certificates, Identifiers & Profiles if it is not listed), SKU `pwc-bridge-safari`. (Done 2026-12-17.)
6. Fill in the fields from `store/listing.md`, upload the screenshots, and attach a screen recording that shows pairing with a wallet and a website using it (App Review information → Attachment). Change the version App Store Connect creates (`1.0`) to the manifest's `version`. (Done: version `0.1.0`.)
7. `npm run build`, then in Xcode: Product → Archive → Distribute App → App Store Connect → Upload. Archive locally: Xcode Cloud clones the repository, which has no `dist/safari`. Open Xcode from the Dock or Spotlight, not with `open` in a terminal: Xcode then inherits the shell's `PATH`, and with Homebrew's `rsync` in front the export stops with "Copy failed" (seen on 2026-12-27). (Done: build 1 uploaded.)
8. Select the uploaded build in the version, answer export compliance as in `store/listing.md`, and Submit for Review. (Done 2026-12-17.)

## Open decisions and risks

- **Account type.** App Review Guideline 3.1.5 allows apps that facilitate virtual currency storage only from developers enrolled as an organization. PWC Bridge stores no keys and no currency, and the App Review notes say so, but a reviewer may still apply that rule. If it is rejected for this reason, the options are to explain in App Review's Resolution Center, or to enroll as an organization.
- **Availability.** France and China mainland are left out of the availability list (decision of 2026-12-17). France would need a French encryption declaration for an app with non-exempt encryption; adding either later is a change in Pricing and Availability.
- **The name.** `PWC Bridge` was free: App Store Connect accepted it when the app was created.
- **Screenshots** are rendered in Chromium without browser chrome (decision of 2026-12-17). Safari screenshots can replace them later.
- An extension installed from the App Store has a different origin than a locally built one, so existing pairings do not carry over and must be redone.
