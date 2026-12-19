# TASK-013 CI/CD

Status: done (packaging to be verified at the next tag)

- `.github/workflows/ci.yaml`: executed by Buildkite through the `github-actions` plugin; type checking, unit tests, the build and end-to-end tests run on every branch push and every `v*` tag.
- When a `v<version>` tag is pushed and tests pass, `dist/chrome` and `dist/firefox` are zipped and kept as an artifact of the Buildkite build; the tag must match the manifests' `version`. The user creates the GitHub Release by hand, because GitHub declines a `contents: write` token for Buildkite's GitHub App. (Store listing later became its own task, TASK-015.)
- Tag `v0.1.1` was pushed before the packaging step existed, so its Release was made from zips built locally (see TASK-015); packaging in CI is still unverified.

Acceptance: `test` actually runs and passes on Buildkite for a PR branch; with Build tags enabled, pushing a tag produces a build artifact containing both zips.
