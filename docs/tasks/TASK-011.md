# TASK-011 Safari packaging

Status: in progress. `dist/safari` builds; the wrapper project must be generated on a Mac with Xcode

- `platform/safari/manifest.json`, output `dist/safari`; minimum Safari 18.4 (`MessageSender.documentId`), macOS only.
- The wrapper project lives in `safari/` and references `dist/safari` without copying the extension files; signing certificates and team IDs stay out of the repository. Generate it from the repository root:

```bash
npm run build
```

```bash
xcrun safari-web-extension-converter dist/safari --project-location safari --app-name "PWC Bridge" --bundle-identifier com.puritywallet.bridge --macos-only --no-open
```

- To be verified in practice: whether the Safari extension background can connect to `ws://127.0.0.1`; the Promise form of the `chrome.*` APIs; returning to the front (M-12).
