# Store listing: PWC Bridge

The same text serves the Chrome Web Store, Microsoft Edge Add-ons and addons.mozilla.org (AMO). Each section names the store field it fills.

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
