import { test } from "node:test";
import assert from "node:assert/strict";

import { PwcError } from "pwc-client-js";
import { Documents, type Wallet } from "../../src/background/documents.ts";
import { perform } from "../../src/background/requests.ts";
import type { Principal } from "../../src/shared/origin.ts";

function setup() {
  const calls: string[] = [];
  const wallet: Wallet & { answer: () => unknown } = {
    id: "w1",
    delegates: [],
    answer: () => ({ wallets: [] }),
    async openDelegate(principal) {
      calls.push(`open ${principal.origin} ${principal.private}`);
      return { delegateId: "d1" };
    },
    async delegated(_delegateId, method, params) {
      calls.push(`delegated ${method} ${JSON.stringify(params)}`);
      return this.answer();
    },
    async closeDelegate() {},
  };
  const wallets = new Map<string, Wallet>([["w1", wallet]]);
  const documents = new Documents(wallets, {}, async () => {});
  documents.begin("D1");
  let starts = 0;
  const started = async () => {
    starts += 1;
    return { wallets, documents };
  };
  return { calls, wallet, started, starts: () => starts };
}

const shop: Principal = { documentId: "D1", origin: "https://shop.example", private: false };
const request = (over: object = {}) => ({ wallet: "w1", method: "wallet.list", params: "{}", activation: false, ...over });

test("a request is performed in the wallet as the origin the browser reported", async () => {
  const { calls, started } = setup();
  assert.deepEqual(await perform(started, shop, request()), { result: { wallets: [] } });
  assert.deepEqual(calls, ["open https://shop.example false", "delegated wallet.list {}"]);
});

test("a request of a document that is not served fails with UNAUTHENTICATED before anything else (BROWSER §3.2)", async () => {
  const { calls, started, starts } = setup();
  for (const message of [request(), request({ method: 5 }), request({ params: "[" }), request({ wallet: "none" }), null]) {
    const outcome = await perform(started, undefined, message);
    assert.equal("error" in outcome && outcome.error.code, "UNAUTHENTICATED");
  }
  assert.deepEqual(calls, []);
  assert.equal(starts(), 0);
});

test("an origin claimed inside the request changes nothing (B-05)", async () => {
  const { calls, started } = setup();
  const params = JSON.stringify({ origin: "https://bank.example", client: { origin: "https://bank.example" } });
  await perform(started, shop, request({ params, origin: "https://bank.example", private: true }));
  assert.deepEqual(calls, ["open https://shop.example false", `delegated wallet.list ${params}`]);
});

test("a method that is not a name, and params that are not the JSON text of an object, fail with INVALID_ARGUMENT", async () => {
  const { calls, started } = setup();
  for (const over of [{ method: undefined }, { method: 5 }, { method: "" }, { params: undefined }, { params: "[1]" }, { params: {} }, { params: "{" }]) {
    const outcome = await perform(started, shop, request(over));
    assert.equal("error" in outcome && outcome.error.code, "INVALID_ARGUMENT", JSON.stringify(over));
  }
  const outcome = await perform(started, shop, "request");
  assert.equal("error" in outcome && outcome.error.code, "INVALID_ARGUMENT");
  assert.deepEqual(calls, []);
});

test("a wallet that is not paired, or no longer, is an unavailable Provider", async () => {
  const { calls, started } = setup();
  for (const wallet of ["w2", undefined, 7]) {
    const outcome = await perform(started, shop, request({ wallet }));
    assert.equal("error" in outcome && outcome.error.code, "PROVIDER_UNAVAILABLE");
  }
  assert.deepEqual(calls, []);
});

test("requests that make the wallet prompt need user activation, else POLICY_VIOLATION and nothing is sent (BROWSER §5.2, B-17)", async () => {
  const { calls, started } = setup();
  for (const method of ["session.requestPermissions", "psbt.sign", "message.sign"]) {
    for (const activation of [false, undefined, "true", 1]) {
      const outcome = await perform(started, shop, request({ method, activation }));
      assert.equal("error" in outcome && outcome.error.code, "POLICY_VIOLATION", method);
    }
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(await perform(started, shop, request({ method: "message.sign", activation: true })), {
    result: { wallets: [] },
  });
  assert.equal(calls.at(-1), "delegated message.sign {}");
});

test("the wallet's error is the outcome, with its Core members", async () => {
  const { wallet, started } = setup();
  wallet.answer = () => {
    throw new PwcError("PERMISSION_REQUIRED", "No grant holds wallets:read", { scope: "wallets:read" });
  };
  assert.deepEqual(await perform(started, shop, request()), {
    error: { code: "PERMISSION_REQUIRED", message: "No grant holds wallets:read", details: { scope: "wallets:read" } },
  });
});
