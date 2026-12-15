import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { IDBFactory } from "fake-indexeddb";

import { Invitation, resume } from "pwc-client-js";
import { Store } from "../../src/background/store.ts";

test("values are kept in IndexedDB and found again by another instance (BROWSER §7.3)", async () => {
  const idb = new IDBFactory();
  const store = new Store(idb);
  assert.equal(await store.get("pwc/index"), undefined);
  await store.set("pwc/index", "one");
  await store.set("pwc/index", "two");
  await store.set("pwc/pairing/ab", "{}");
  assert.equal(await store.get("pwc/index"), "two");
  assert.equal(await new Store(idb).get("pwc/pairing/ab"), "{}");
  await store.delete("pwc/pairing/ab");
  assert.equal(await new Store(idb).get("pwc/pairing/ab"), undefined);
  assert.deepEqual(
    (await idb.databases()).map((d) => d.name),
    ["pwc-bridge"],
  );
});

test("the extension's own records are JSON values under their own keys", async () => {
  const store = new Store(new IDBFactory());
  assert.equal(await store.read("bridge/sessions"), undefined);
  await store.write("bridge/sessions", { D1: { w: "d" } });
  assert.deepEqual(await store.read("bridge/sessions"), { D1: { w: "d" } });
});

test("the library keeps an invitation's transport key there and nowhere else", async (t) => {
  const idb = new IDBFactory();
  const store = new Store(idb);
  // No relay listens on this port: the invitation is saved first, and starting it then fails.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const started = Invitation.start(store, { name: "PWC Bridge", relays: ["ws://127.0.0.1:9"], delegator: true });
  const saved = async () => JSON.parse((await store.get("pwc/index")) ?? '{"invitation":[]}').invitation as string[];
  while ((await saved()).length === 0) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  const [id] = await saved();
  const record = JSON.parse((await store.get(`pwc/invitation/${id}`))!);
  assert.match(record.secret_key, /^[0-9a-f]{64}$/);
  assert.equal(record.delegator, true);
  t.mock.timers.tick(30_000);
  await assert.rejects(started, { code: "PROVIDER_UNAVAILABLE" });
  assert.deepEqual(await resume(store), { invitations: [], pairings: [] });
});

const sources = (dir: string): { name: string; text: string }[] =>
  readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(`${dir}${entry.name}/`)
      : [{ name: `${dir}${entry.name}`, text: readFileSync(new URL(`${dir}${entry.name}`, import.meta.url), "utf8") }],
  );

test("no source uses storage that content scripts, pages or other devices can read, and none logs (B-20)", () => {
  const files = sources("../../src/");
  assert.ok(files.length > 5);
  for (const { name, text } of files) {
    assert.doesNotMatch(text, /\b(chrome|browser)\s*\.\s*storage\b|\b(local|session)Storage\b|document\.cookie/, name);
    assert.doesNotMatch(text, /\bconsole\b/, name);
  }
  for (const browser of ["chrome", "firefox", "safari"]) {
    const manifest = JSON.parse(readFileSync(new URL(`../../platform/${browser}/manifest.json`, import.meta.url), "utf8"));
    assert.equal((manifest.permissions ?? []).includes("storage"), false, browser);
  }
});
