# TASK-010 Firefox 打包

状态：未开始（等第一阶段验收）

- `platform/firefox/manifest.json`，输出 `dist/firefox`；`src/` 共用。
- 确认 Firefox 下 `MessageSender.origin`、`documentId`、主世界内容脚本、后台脚本生命周期的差异，并相应补测试。
