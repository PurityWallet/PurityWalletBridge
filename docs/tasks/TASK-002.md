# TASK-002 Core logic

Status: done

Write the unit tests (`test/unit/`) first, then implement:

- `src/shared/origin.ts`: document eligibility and principal determination, using only `MessageSender`.
- `src/shared/json.ts`: strict JSON conversion of `params`.
- `src/shared/errors.ts`: shape of `PwcError`; mapping from library errors to Core error codes.
- `src/background/store.ts`: `Storage` on IndexedDB.
- `src/background/documents.ts`: document-to-delegated-session mapping, reopen and retry once, closing, cleanup.
- `src/background/requests.ts`: the extension-side check order.
- `src/background/offers.ts`: labeling wallets with duplicate names.

Acceptance: `npm test` passes.
