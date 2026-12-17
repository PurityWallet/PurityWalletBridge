# TASK-013 CI/CD

Status: done (release flow to be verified at the first tag)

- `.github/workflows/ci.yaml`: executed by Buildkite through the `github-actions` plugin; type checking, unit tests, the build and end-to-end tests run on every branch push and every `v*` tag.
- When a `v<version>` tag is pushed and tests pass, `dist/chrome` is zipped and published as a GitHub Release; the tag must match the manifest's `version`. (Store listing later became its own task, TASK-015.)

Acceptance: `test` actually runs and passes on Buildkite for a PR branch; with Build tags enabled, pushing a tag produces a Release containing the zip.
