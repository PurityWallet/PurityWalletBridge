# TASK-007 Manual test page

Status: done

- `examples/test-page/`: discover Providers, request permissions, list wallets and accounts, show balances and receive addresses, sign a message, build, sign and broadcast a transaction step by step (page confirmation before broadcasting, reserved UTXOs can be released), display `pwcevent`. Does not restrict the network, so it can be used for real usability tests on mainnet. `npm run test-page` serves it at `http://localhost:8080`.

Acceptance: `test/e2e/test-page.spec.ts` passes.
