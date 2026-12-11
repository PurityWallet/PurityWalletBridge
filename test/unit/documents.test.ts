import { test } from "node:test";
import assert from "node:assert/strict";

import { PwcError } from "pwc-client-js";
import { Documents, type Sessions, type Wallet } from "../../src/background/documents.ts";
import type { Principal } from "../../src/shared/origin.ts";

/** A wallet that records what it is asked, as the library's Pairing would. */
class FakeWallet implements Wallet {
  readonly id: string;
  readonly calls: string[] = [];
  readonly open = new Map<string, object>();
  #next = 1;
  /** Delegated sessions the wallet has ended without telling. */
  readonly ended = new Set<string>();
  answer: (delegateId: string, method: string, params: Record<string, unknown>) => unknown = () => ({ ok: true });

  constructor(id = "w1") {
    this.id = id;
  }

  get delegates() {
    return [...this.open.keys()].map((delegateId) => ({ delegateId }));
  }

  async openDelegate(principal: object) {
    await Promise.resolve();
    const delegateId = `${this.id}-d${this.#next++}`;
    this.calls.push(`open ${JSON.stringify(principal)}`);
    this.open.set(delegateId, principal);
    return { delegateId };
  }

  async delegated(delegateId: string, method: string, params: Record<string, unknown>) {
    await Promise.resolve();
    this.calls.push(`delegated ${delegateId} ${method}`);
    if (this.ended.has(delegateId) || !this.open.has(delegateId)) {
      this.open.delete(delegateId); // as the library forgets it
      throw new PwcError("UNAUTHENTICATED", "The delegated session has ended");
    }
    return this.answer(delegateId, method, params);
  }

  async closeDelegate(delegateId: string) {
    await Promise.resolve();
    this.calls.push(`close ${delegateId}`);
    this.open.delete(delegateId);
  }
}

function setup(saved: Sessions = {}, wallet = new FakeWallet()) {
  const state = { saved: structuredClone(saved), saves: 0 };
  const wallets = new Map<string, Wallet>([[wallet.id, wallet]]);
  const documents = new Documents(wallets, structuredClone(saved), async (sessions) => {
    state.saved = structuredClone(sessions);
    state.saves += 1;
  });
  return { wallet, wallets, documents, state };
}

const shop: Principal = { documentId: "D1", origin: "https://shop.example", private: false };
const shopTab: Principal = { documentId: "D2", origin: "https://shop.example", private: false };
const incognito: Principal = { documentId: "D3", origin: "https://shop.example", private: true };

test("a document's first request opens a delegated session for its origin; later requests use it (BROWSER §7.4)", async () => {
  const { wallet, documents, state } = setup();
  documents.begin(shop.documentId);
  assert.deepEqual(await documents.forward(wallet, shop, "wallet.list", {}), { ok: true });
  await documents.forward(wallet, shop, "account.list", {});
  assert.deepEqual(wallet.calls, [
    'open {"kind":"web_origin","origin":"https://shop.example","private":false}',
    "delegated w1-d1 wallet.list",
    "delegated w1-d1 account.list",
  ]);
  assert.deepEqual(state.saved, { D1: { w1: "w1-d1" } });
});

test("a private document opens its session with private: true (BROWSER §3.3)", async () => {
  const { wallet, documents } = setup();
  documents.begin(incognito.documentId);
  await documents.forward(wallet, incognito, "wallet.list", {});
  assert.equal(wallet.calls[0], 'open {"kind":"web_origin","origin":"https://shop.example","private":true}');
});

test("each document has its own session, also two of one origin", async () => {
  const { wallet, documents, state } = setup();
  documents.begin("D1");
  documents.begin("D2");
  await documents.forward(wallet, shop, "wallet.list", {});
  await documents.forward(wallet, shopTab, "wallet.list", {});
  assert.deepEqual(state.saved, { D1: { w1: "w1-d1" }, D2: { w1: "w1-d2" } });
  assert.equal(documents.documentOf("w1", "w1-d1"), "D1");
  assert.equal(documents.documentOf("w1", "w1-d2"), "D2");
  assert.equal(documents.documentOf("w1", "w1-d9"), undefined);
  assert.equal(documents.documentOf("w2", "w1-d1"), undefined);
});

test("each wallet has its own session of a document (BROWSER §7.6)", async () => {
  const { wallet, wallets, documents, state } = setup();
  const second = new FakeWallet("w2");
  wallets.set("w2", second);
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  await documents.forward(second, shop, "wallet.list", {});
  assert.deepEqual(state.saved, { D1: { w1: "w1-d1", w2: "w2-d1" } });
  assert.deepEqual(second.calls.slice(1), ["delegated w2-d1 wallet.list"]);
});

test("requests made together open one session", async () => {
  const { wallet, documents } = setup();
  documents.begin("D1");
  await Promise.all([
    documents.forward(wallet, shop, "wallet.list", {}),
    documents.forward(wallet, shop, "account.list", {}),
    documents.forward(wallet, shop, "session.getInfo", {}),
  ]);
  assert.equal(wallet.calls.filter((c) => c.startsWith("open")).length, 1);
  assert.equal(wallet.open.size, 1);
});

test("when the wallet no longer knows the session, a new one is opened and the request sent again, once (§7.4 step 5)", async () => {
  const { wallet, documents, state } = setup();
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  wallet.ended.add("w1-d1");
  wallet.calls.length = 0;
  assert.deepEqual(await documents.forward(wallet, shop, "wallet.list", {}), { ok: true });
  assert.deepEqual(wallet.calls, [
    "delegated w1-d1 wallet.list",
    'open {"kind":"web_origin","origin":"https://shop.example","private":false}',
    "delegated w1-d2 wallet.list",
  ]);
  assert.deepEqual(state.saved, { D1: { w1: "w1-d2" } });
});

test("requests that lose the session together open one new session", async () => {
  const { wallet, documents } = setup();
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  wallet.ended.add("w1-d1");
  wallet.calls.length = 0;
  await Promise.all([documents.forward(wallet, shop, "wallet.list", {}), documents.forward(wallet, shop, "account.list", {})]);
  assert.equal(wallet.calls.filter((c) => c.startsWith("open")).length, 1);
});

test("UNAUTHENTICATED from a session just opened, or a second time, is the answer", async () => {
  const { wallet, documents } = setup();
  documents.begin("D1");
  wallet.answer = () => {
    throw new PwcError("UNAUTHENTICATED", "no");
  };
  await assert.rejects(documents.forward(wallet, shop, "wallet.list", {}), { code: "UNAUTHENTICATED" });
  assert.equal(wallet.calls.filter((c) => c.startsWith("open")).length, 1);
  await assert.rejects(documents.forward(wallet, shop, "wallet.list", {}), { code: "UNAUTHENTICATED" });
  assert.equal(wallet.calls.filter((c) => c.startsWith("open")).length, 2);
  assert.equal(wallet.calls.filter((c) => c.startsWith("delegated")).length, 3);
});

test("every other error of the wallet is passed on without a retry", async () => {
  const { wallet, documents } = setup();
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  wallet.answer = () => {
    throw new PwcError("PERMISSION_REQUIRED", "No grant");
  };
  wallet.calls.length = 0;
  await assert.rejects(documents.forward(wallet, shop, "wallet.list", {}), { code: "PERMISSION_REQUIRED" });
  assert.deepEqual(wallet.calls, ["delegated w1-d1 wallet.list"]);
});

test("when a document ends, its sessions are closed and no longer its own (BROWSER §5.1, B-15)", async () => {
  const { wallet, documents, state } = setup();
  documents.begin("D1");
  documents.begin("D2");
  await documents.forward(wallet, shop, "wallet.list", {});
  await documents.forward(wallet, shopTab, "wallet.list", {});
  await documents.end("D1");
  assert.equal(wallet.calls.at(-1), "close w1-d1");
  assert.deepEqual(state.saved, { D2: { w1: "w1-d2" } });
  assert.equal(documents.documentOf("w1", "w1-d1"), undefined);
  assert.equal(documents.documentOf("w1", "w1-d2"), "D2");
});

test("a session that opens after its document ended is closed at once, and the request fails", async () => {
  const { wallet, documents, state } = setup();
  documents.begin("D1");
  const pending = documents.forward(wallet, shop, "wallet.list", {});
  await documents.end("D1");
  await assert.rejects(pending);
  assert.deepEqual(wallet.calls.filter((c) => !c.startsWith("open")), ["close w1-d1"]);
  assert.deepEqual(state.saved, {});
  assert.equal(wallet.open.size, 0);
});

test("a document that never began has no session", async () => {
  const { wallet, documents } = setup();
  await assert.rejects(documents.forward(wallet, shop, "wallet.list", {}));
  assert.deepEqual(wallet.calls, []);
});

test("a wallet that cannot be reached does not keep a document from ending", async () => {
  const { wallet, documents, state } = setup();
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  wallet.closeDelegate = async () => {
    throw new PwcError("PROVIDER_UNAVAILABLE", "closed", undefined, true);
  };
  await documents.end("D1");
  assert.deepEqual(state.saved, {});
});

test("after a restart of the service worker a document goes on in its saved session", async () => {
  const wallet = new FakeWallet();
  wallet.open.set("w1-d7", {});
  const { documents } = setup({ D1: { w1: "w1-d7" } }, wallet);
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  assert.deepEqual(wallet.calls, ["delegated w1-d7 wallet.list"]);
});

test("a saved session that the library no longer holds is opened anew", async () => {
  const { wallet, documents, state } = setup({ D1: { w1: "w1-d7" } });
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  assert.deepEqual(wallet.calls.map((c) => c.split(" ")[0]), ["open", "delegated"]);
  assert.deepEqual(state.saved, { D1: { w1: "w1-d1" } });
});

test("sessions of documents that did not come back, and sessions without a document, are closed", async () => {
  const wallet = new FakeWallet();
  for (const id of ["w1-d1", "w1-d2", "w1-d3"]) {
    wallet.open.set(id, {});
  }
  const { documents, state } = setup({ D1: { w1: "w1-d1" }, D2: { w1: "w1-d2" } }, wallet);
  documents.begin("D2");
  await documents.reconcile();
  assert.deepEqual(wallet.calls.sort(), ["close w1-d1", "close w1-d3"]);
  assert.deepEqual(state.saved, { D2: { w1: "w1-d2" } });
});

test("the sessions of a wallet that was unpaired are forgotten without closing them", async () => {
  const { wallet, wallets, documents, state } = setup();
  documents.begin("D1");
  await documents.forward(wallet, shop, "wallet.list", {});
  wallets.delete("w1");
  wallet.calls.length = 0;
  await documents.forget("w1");
  assert.deepEqual(state.saved, {});
  assert.deepEqual(wallet.calls, []);
});
