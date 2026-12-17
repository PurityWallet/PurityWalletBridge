# TASK-003 Page interface and content script

Status: done

- `src/inpage/index.ts`: `pwc:requestProvider` / `pwc:announceProvider`, frozen `detail`, `request()`, `pwcevent`; defines no global variables.
- `src/content/index.ts`: accepts only messages from its own document, one `uuid` per document per wallet, reads user activation, holds this document's Port, reconnects after disconnection.

Acceptance: end-to-end B-01 – B-04, B-08, B-09, B-13, B-17, B-18.
