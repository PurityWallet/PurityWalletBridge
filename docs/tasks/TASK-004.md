# TASK-004 Service worker

Status: done

- `src/background/index.ts`: lazy `resume(storage)`, uses only pairings with `delegator: true`, forwards requests and events per document, closes delegated sessions when documents end, shows a hint on the icon and the extension page when the wallet does not answer.

Acceptance: end-to-end B-05 – B-07, B-11, B-12, B-14, B-15, B-20, B-21, and recovery after the service worker is stopped.
