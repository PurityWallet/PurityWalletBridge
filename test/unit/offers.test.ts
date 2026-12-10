import { test } from "node:test";
import assert from "node:assert/strict";

import { offers } from "../../src/background/offers.ts";
import { loopbackRelay } from "../../src/shared/relays.ts";

const wallet = (id: string, name: string, providerId = "puritywallet") => ({
  id,
  provider: { id: providerId, name, version: "1.0" },
});

test("one Provider is offered for each paired wallet, with the identity of its remote.paired (BROWSER §7.6)", () => {
  assert.deepEqual(offers([wallet("a", "PurityWallet"), wallet("b", "Other Wallet", "other")]), [
    { wallet: "a", provider_id: "puritywallet", name: "PurityWallet" },
    { wallet: "b", provider_id: "other", name: "Other Wallet" },
  ]);
  assert.deepEqual(offers([]), []);
});

test("wallets of one name are told apart by a number", () => {
  assert.deepEqual(
    offers([wallet("a", "PurityWallet"), wallet("b", "PurityWallet"), wallet("c", "Other"), wallet("d", "PurityWallet")]).map(
      (o) => o.name,
    ),
    ["PurityWallet", "PurityWallet (2)", "Other", "PurityWallet (3)"],
  );
});

test("the loopback relay is on 127.0.0.1, at the port the User chose (REMOTE §5.7)", () => {
  assert.equal(loopbackRelay("27180"), "ws://127.0.0.1:27180");
  assert.equal(loopbackRelay(" 1 "), "ws://127.0.0.1:1");
  assert.equal(loopbackRelay("65535"), "ws://127.0.0.1:65535");
  for (const port of ["", "0", "65536", "-1", "27180.5", "0x10", "abc", "27180/x"]) {
    assert.throws(() => loopbackRelay(port), RangeError, port);
  }
});
