# Store listing: PWC Bridge

The same text serves the Chrome Web Store, Microsoft Edge Add-ons and addons.mozilla.org (AMO). Each section names the store field it fills. The Mac App Store (Safari) has its own section at the end.

## Name

PWC Bridge

## Summary

Chrome "Summary" (132 characters at most), Edge "Short description", AMO "Summary" (250 characters at most):

> Lets websites use the PWC wallets you pair, such as PurityWallet. Every request is approved in your wallet.

## Description

> PWC Bridge connects websites to the Bitcoin wallets you pair with it, such as PurityWallet. It holds no keys and no coins: it passes each website's requests to your wallet, and your wallet shows them to you for approval.
>
> **How it works**
>
> 1. Click the toolbar icon and pair a wallet. A wallet on this computer connects through its loopback relay. A wallet on another device, such as your phone, connects through a public relay. To pair, paste the link into the wallet or scan the QR code with it. Then check that the extension and the wallet show the same six digits.
> 2. Websites that support PWC (Purity Wallet Connect) can now find your wallet. A website asks for permission first, for example to read balances or to sign a transaction, and every request appears in your wallet, which names the website that sent it.
>
> **What the extension does not do**
>
> - It never sees your wallet's keys, and it approves nothing on its own.
> - It does not show balances or build transactions: that is the wallet's job and the website's.
> - It collects no data and sends nothing to its developers. Messages between the extension and your wallet are encrypted end to end; relays only carry them.
>
> **Privacy by design**
>
> - Each website is identified by the origin the browser reports, never by what the website claims.
> - Only top-level pages on https (or http on this computer) can use your wallet, not frames embedded in them.
> - Each website gets a new identifier for your wallet on every page load, so websites cannot track you by it.
> - In private windows, websites get separate permissions that end with the page.
>
> Open source: https://github.com/PurityWallet/PurityWalletBridge

## Category

- Chrome: Tools
- Edge: Productivity
- AMO: Other

## Links

- Homepage and support: https://github.com/PurityWallet/PurityWalletBridge
- Support for issues: https://github.com/PurityWallet/PurityWalletBridge/issues
- Privacy policy: https://downloads.bitcoinpurity.org/pwc-bridge/privacy-policy.html (upload `store/privacy-policy.html` there)

## Images

`store/images`, rendered by `node scripts/store-images.mjs`:

| File | Use |
|---|---|
| `screenshot-1-pairing-link.png` … `screenshot-4-website.png` | Screenshots, 1280×800, for all three stores |
| `promo-440x280.png` | Chrome "Small promo tile"; Edge "Small promotional tile" |
| `logo-300x300.png` | Edge "Store logo" |
| `platform/icons/128.png` | Chrome "Store icon" |
| `app-icon-1024.png` | Safari app icon (Xcode `AppIcon`), rendered by `node scripts/icons.mjs` |
| `screenshot-ios-iphone-1-pairing-link.png` … `screenshot-ios-iphone-4-website.png` | App Store screenshots, iPhone 6.9", taken by hand in the Simulator |
| `screenshot-ios-iphone-medium-1-pairing-link.png` … `screenshot-ios-iphone-medium-4-website.png` | App Store screenshots, iPhone 6.3": the 6.9" ones scaled to 1206×2622 |
| `screenshot-ios-ipad-1-pairing-link.png` … `screenshot-ios-ipad-4-website.png` | App Store screenshots, iPad 13", taken by hand in the Simulator |

The screenshots show the demo wallet of pwc-spec ("PWC Provider") and the test page of this repository.

## Chrome: Privacy practices tab

**Single purpose**

> Lets web pages use the PWC Bitcoin wallets the user paired with the extension: it passes each page's requests to the user's wallet, where the user approves or rejects them.

**Host permission justification** (the content scripts run on `http://*/*` and `https://*/*`)

> Websites discover a paired wallet through a page interface that the extension adds to each page (the PWC-TRANSPORT-BROWSER protocol). Which websites a user will use with the wallet is not known in advance, so the scripts run on every http and https page. They hold no secrets and do nothing until the page calls them. Requests from frames, from non-secure pages and from http hosts other than this computer are refused.

**Remote code:** No, I am not using remote code. All code is in the package.

**Data usage.** Declare:

- Financial and payment information: the transactions and addresses a website asks the user's wallet about.
- Website content: the requests a website sends to the wallet.

Both are sent only to the user's own wallet, end to end encrypted, through the relays the user chose, and only when the user uses a website with the wallet.

Certify all three:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

## Edge: certification notes

> PWC Bridge connects web pages to a Bitcoin wallet the user pairs with it. To test it you need a PWC wallet: see the reviewer notes at https://github.com/PurityWallet/PurityWalletBridge/blob/main/store/review-notes.md

## AMO

- License: MIT.
- Source code: upload the source archive built as in `docs/tasks/TASK-015.md`, and paste `store/review-notes.md` into "Notes to reviewer".

## Mac App Store (App Store Connect)

The Safari version. Steps are in `docs/tasks/TASK-016.md`.

**App information**

| Field | Value |
|---|---|
| Name (30 characters at most) | PWC Bridge |
| Subtitle (30 characters at most) | Bridge websites to your wallet |
| Bundle ID | `au.com.bitcoininstitute.pwcbridge` (the extension inside it: `au.com.bitcoininstitute.pwcbridge.Extension`) |
| SKU | `pwc-bridge-safari` |
| Primary category | Utilities |
| Content rights | Does not contain, show or access third-party content |
| Age rating | Answer "None" or "No" to every question (4+) |
| Price | Free |
| Availability | All countries and regions except France and China mainland; the iOS app is not offered on Apple silicon Macs or on Apple Vision Pro |
| Copyright | `2026 Bitcoin Purity contributors` |

**Version information**

Promotional text (170 characters at most):

> Lets websites use the PWC wallets you pair, such as PurityWallet. Every request is approved in your wallet.

Description (plain text: App Store Connect shows no Markdown):

> PWC Bridge is a Safari extension that connects websites to the Bitcoin wallets you pair with it, such as PurityWallet. It holds no keys and no coins: it passes each website's requests to your wallet, and your wallet shows them to you for approval.
>
> HOW IT WORKS
>
> 1. Open the PWC Bridge app, then turn on the extension in Safari Settings > Extensions and allow it on all websites.
> 2. Click the toolbar icon and pair a wallet. A wallet on this Mac connects through its loopback relay. A wallet on another device, such as your phone, connects through a public relay. To pair, paste the link into the wallet or scan the QR code with it. Then check that the extension and the wallet show the same six digits.
> 3. Websites that support PWC (Purity Wallet Connect) can now find your wallet. A website asks for permission first, for example to read balances or to sign a transaction, and every request appears in your wallet, which names the website that sent it.
>
> WHAT THE EXTENSION DOES NOT DO
>
> - It never sees your wallet's keys, and it approves nothing on its own.
> - It does not store, send or receive coins, show balances or build transactions: that is the wallet's job and the website's.
> - It collects no data and sends nothing to its developers. Messages between the extension and your wallet are encrypted end to end; relays only carry them.
>
> PRIVACY BY DESIGN
>
> - Each website is identified by the origin Safari reports, never by what the website claims.
> - Only top-level pages on https (or http on this Mac) can use your wallet, not frames embedded in them.
> - Each website gets a new identifier for your wallet on every page load, so websites cannot track you by it.
> - In private windows, websites get separate permissions that end with the page.
>
> Open source: https://github.com/PurityWallet/PurityWalletBridge

Keywords (100 characters at most, comma separated):

> bitcoin,wallet,pwc,puritywallet,psbt,sign,extension,nostr,relay,connect

| Field | Value |
|---|---|
| Support URL | https://github.com/PurityWallet/PurityWalletBridge/issues |
| Marketing URL | https://github.com/PurityWallet/PurityWalletBridge |
| Privacy Policy URL | https://downloads.bitcoinpurity.org/pwc-bridge/privacy-policy.html |
| Screenshots (Mac, 16:10) | `screenshot-1-pairing-link.png` … `screenshot-4-website.png` (1280×800, no alpha channel) |

**App Privacy:** "Data Not Collected". The extension sends the requests of websites only to the user's own wallet, end to end encrypted; neither the developer nor the relays can read them, and nothing is kept beyond delivering each message.

**Export compliance** (encryption): the app uses encryption, with standard algorithms only (secp256k1 key agreement, ChaCha20, SHA-256 and HMAC, from the `@noble` packages), to encrypt its messages to the user's wallet. It is not proprietary encryption. App Store Connect then asks about distribution in France: see the open decisions in `docs/tasks/TASK-016.md`.

**iOS and iPadOS** (the iOS platform of the same app record; steps in `docs/tasks/TASK-017.md`). The fields above carry over, except:

Promotional text:

> Lets websites in Safari use the PWC wallet you pair on another device, such as PurityWallet on your computer. Every request is approved in your wallet.

Description: as above, with "HOW IT WORKS" replaced by:

> 1. Open the PWC Bridge app, then turn on the extension in Settings > Apps > Safari > Extensions and allow it on all websites.
> 2. In Safari, open the page menu, tap PWC Bridge and pair a wallet. The wallet must be on another device, such as your computer or another phone, and connects through a public relay: a wallet app on the same iPhone or iPad cannot answer while Safari is in front. To pair, scan the QR code with the wallet, or copy the link and paste it into the wallet. Then check that the extension and the wallet show the same six digits.
> 3. Websites that support PWC (Purity Wallet Connect) can now find your wallet. A website asks for permission first, for example to read balances or to sign a transaction, and every request appears in your wallet, which names the website that sent it.

and "(or http on this Mac)" replaced by "(or http on this device)".

| Field | Value |
|---|---|
| App icon | `store/images/app-icon-ios-1024.png` (already in the iOS `AppIcon`) |
| Screenshots, iPhone 6.1" or 6.3" (required) | `screenshot-ios-iphone-medium-1-pairing-link.png` … `screenshot-ios-iphone-medium-4-website.png` (1206×2622, no alpha channel) |
| Screenshots, iPhone 6.9" (optional, in Media Manager) | `screenshot-ios-iphone-1-pairing-link.png` … `screenshot-ios-iphone-4-website.png` (1320×2868, no alpha channel) |
| Screenshots, iPad 13" (required) | `screenshot-ios-ipad-1-pairing-link.png` … `screenshot-ios-ipad-4-website.png` (2064×2752, no alpha channel) |

App Review notes for iOS: as below, with the way to enable it replaced by "open the app, then Settings > Apps > Safari > Extensions > PWC Bridge, and allow it on all websites", and add: "On iPhone and iPad the wallet must run on another device; to test, run the demo wallet on a Mac with a public relay, as the testing instructions describe."

**App Review information**

- Sign-in required: No.
- Notes:

> PWC Bridge is a Safari web extension. It is not a wallet: it stores no keys and no virtual currency, and it cannot send or receive coins. It pairs with a PWC wallet the user already runs (on this Mac or another device) and forwards websites' requests to that wallet, where the user approves or rejects each one. To enable it: open the app, then Safari Settings > Extensions > PWC Bridge, and allow it on all websites. The attached video shows pairing with a wallet and a website using it. Source code and testing instructions with a demo wallet: https://github.com/PurityWallet/PurityWalletBridge/blob/main/store/review-notes.md
