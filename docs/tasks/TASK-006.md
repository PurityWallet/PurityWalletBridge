# TASK-006 End-to-end tests

Status: done

- `test/e2e/`: Playwright loads `dist/chrome` in Chromium against the demo wallet `pwc-provider --approve auto --delegation --loopback-relay-port <port>`.
- Covers every automatable item of BROWSER §10; status in section 1 of `docs/manual-tests.md`.

Acceptance: `npm run build:wallet && npm run test:e2e` pass.
