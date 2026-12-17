# TASK-010 Firefox packaging

Status: implemented, automated tests pass, awaiting manual acceptance (M-11)

- `platform/firefox/manifest.json`, output `dist/firefox`; `src/` is shared.
- The background uses `background.scripts` (module) as an event page; minimum version 153 (`MessageSender.documentId`); fixed extension ID `pwc-bridge@puritywallet`.
- The extension page CSP is explicitly `script-src 'self'`: Firefox MV3 adds `upgrade-insecure-requests` by default, which upgrades the loopback relay's `ws://127.0.0.1` to `wss://`, and pairing stalls at "Connecting".
- Tests: `test/firefox/firefox.spec.ts`, Puppeteer drives Firefox ESR 153 over WebDriver BiDi (`npm run install:firefox` downloads it to `.cache/browsers`).
- Not done: Mozilla signing (release Firefox can load unsigned extensions only temporarily). Whether to get "unlisted" signing through AMO is undecided.
