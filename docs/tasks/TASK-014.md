# TASK-014 Return to the browser after handling a wallet prompt

Status: done

- `src/background/index.ts`: after a document's request has waited for the user in the wallet (`awaiting_*`), when that document learns the Operation has reached a terminal state, bring its tab and window to the front (`chrome.tabs.update`, `chrome.windows.update`).

Acceptance: "the tab that asked comes back to the front" in `test/e2e/requests.spec.ts` passes; manual test M-10 (verified on macOS with PurityWallet on 2026-12-11).
