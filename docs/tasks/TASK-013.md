# TASK-013 CI/CD

状态：完成（发布流程待第一次打标签时验证）

- `.github/workflows/ci.yaml`：PR、`main` 的推送和 `v*` 标签上运行类型检查、单元测试、构建、端到端测试。
- 推送 `v<版本>` 标签时，测试通过后把 `dist/chrome` 打成 zip 发布为 GitHub Release；标签须与 manifest 的 `version` 一致。不上架商店。

验收：PR 上 `test` 通过；推送标签后 Release 里有 zip。
