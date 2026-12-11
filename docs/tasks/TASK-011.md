# TASK-011 Safari 打包

状态：进行中。`dist/safari` 已能构建；外壳工程须在装有 Xcode 的 Mac 上生成

- `platform/safari/manifest.json`，输出 `dist/safari`；最低 Safari 18.4（`MessageSender.documentId`），只做 macOS。
- 外壳工程放在 `safari/`，引用 `dist/safari`，不复制扩展文件；签名证书、团队 ID 不进仓库。在仓库根目录生成：

```bash
npm run build
```

```bash
xcrun safari-web-extension-converter dist/safari --project-location safari --app-name "PWC Bridge" --bundle-identifier <待定> --macos-only --no-open
```

- 待定：bundle identifier。
- 待实测：Safari 扩展的后台能否连接 `ws://127.0.0.1`；`chrome.*` 接口的 Promise 形式；切回前台（M-12）。
