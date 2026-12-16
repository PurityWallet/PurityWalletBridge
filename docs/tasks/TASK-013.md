# TASK-013 CI/CD

状态：完成（发布流程待第一次打标签时验证）

- `.github/workflows/ci.yaml`：由 Buildkite 通过 `github-actions` 插件执行；每个分支的推送和 `v*` 标签上运行类型检查、单元测试、构建、端到端测试。
- 推送 `v<版本>` 标签时，测试通过后把 `dist/chrome` 打成 zip 发布为 GitHub Release；标签须与 manifest 的 `version` 一致。（上架商店后来另立 TASK-015。）

验收：PR 分支上 `test` 在 Buildkite 实际运行并通过；开启 Build tags 后推送标签，Release 里有 zip。
