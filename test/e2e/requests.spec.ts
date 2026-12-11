// BROWSER §10: requests, errors, events and prompts.
import { discover, expect, grant, pair, request, test, type Outcome } from "./fixtures.ts";

test("B-08: params with a function or a cycle fail with INVALID_ARGUMENT", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  const outcomes: Outcome[] = await page.evaluate(() => {
    const w = window as any;
    const cyclic: any = { a: {} };
    cyclic.a.back = cyclic;
    const { provider } = w.found[0];
    return Promise.all([
      w.settle(provider.request({ method: "wallet.list", params: { callback() {} } })),
      w.settle(provider.request({ method: "wallet.list", params: cyclic })),
      w.settle(provider.request({ method: "wallet.list", params: [1] })),
      w.settle(provider.request({ method: 5 })),
      w.settle(provider.request()),
    ]);
  });
  for (const outcome of outcomes) {
    expect(outcome.error).toMatchObject({ name: "PwcError", code: "INVALID_ARGUMENT", isError: true });
  }
  expect(wallet.log()).not.toContain('the website "');
});

test("B-09: a Core error rejects with an Error named PwcError that carries the Core code", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  const { error } = await request(page, "wallet.list");
  expect(error).toMatchObject({ name: "PwcError", code: "PERMISSION_REQUIRED", isError: true });
  expect(typeof error!.message).toBe("string");
  expect((await request(page, "no.suchMethod")).error?.code).toBe("UNSUPPORTED_METHOD");
});

test("params default to {}, and the result is the wallet's own, as a new object", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  const capabilities = await page.evaluate(async () => {
    const { provider } = (window as any).found[0];
    const [a, b] = await Promise.all([provider.request({ method: "pwc.getCapabilities" }), provider.request({ method: "pwc.getCapabilities", params: {} })]);
    return { a, same: a === b, proto: Object.getPrototypeOf(a) === Object.prototype };
  });
  expect(capabilities.a.provider.name).toBeTruthy();
  expect(capabilities.a.methods).toContain("wallet.list");
  expect([capabilities.same, capabilities.proto]).toEqual([false, true]);
});

test("B-10: the prompt is the wallet's, names the origin and the extension as unverified; the page gets no prompt", async ({ ui, wallet, context, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  const before = { elements: await page.locator("*").count(), pages: context.pages().length };
  await grant(page, ["wallets:read"]);
  expect(wallet.log()).toMatch(/the website "https:\/\/shop\.example" \(reported by the application; \S+; via "PWC Bridge" \(claimed by the application, unverified;/);
  expect({ elements: await page.locator("*").count(), pages: context.pages().length }).toEqual(before);
});

test("B-12: pwcevent reaches a page that holds events:read, and no other", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const shop = await open("https://shop.example/");
  const news = await open("https://news.example/");
  await discover(shop);
  await discover(news);
  await grant(shop, ["wallets:read", "events:read"]);
  await grant(news, ["wallets:read"]);

  // Each page asks for a second grant: its Operation changes state when the wallet approves.
  await grant(shop, ["balances:read"]);
  await grant(news, ["balances:read"]);
  await expect
    .poll(() => shop.evaluate(() => (window as any).events.map((e: any) => e.event_type)))
    .toContain("operation.stateChanged");
  const event = await shop.evaluate(() => (window as any).events[0]);
  expect(Object.keys(event)).toEqual(expect.arrayContaining(["event_id", "event_type", "occurred_at", "payload"]));
  await news.waitForTimeout(500);
  expect(await news.evaluate(() => (window as any).events)).toEqual([]);
});

test("B-13: a response goes to the document that asked, not to another tab of its origin", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const asking = await open("https://shop.example/");
  const other = await open("https://shop.example/");
  for (const page of [asking, other]) {
    await discover(page);
    await page.evaluate(() => {
      (window as any).responses = [];
      window.addEventListener("message", (e) => {
        if (e.data?.channel === "pwc-bridge:to-page" && e.data.type === "response") {
          (window as any).responses.push(e.data);
        }
      });
    });
  }
  await grant(asking, ["wallets:read"]);
  expect((await request(asking, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
  expect(await asking.evaluate(() => (window as any).responses.length)).toBeGreaterThan(1);
  expect(await other.evaluate(() => (window as any).responses)).toEqual([]);
  // The other tab has the origin's grant, in a session of its own.
  expect((await request(other, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
});

test("B-17: requests that make the wallet prompt are refused without user activation, and no prompt appears", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const prompts = () => wallet.log().split("[auto-approve]").length;
  const before = prompts();
  for (const method of ["session.requestPermissions", "psbt.sign", "message.sign"]) {
    const page = await open(`https://shop.example/?auto=${method}`);
    await page.waitForTimeout(1_000);
    const outcome: Outcome = await page.evaluate(() => (window as any).outcome);
    expect(outcome.error, method).toMatchObject({ name: "PwcError", code: "POLICY_VIOLATION" });
  }
  expect(prompts()).toBe(before);

  // A request that makes no prompt needs no activation, and a click gives it to one that does.
  const page = await open("https://shop.example/?auto=session.getPermissions");
  await page.waitForTimeout(1_000);
  expect(await page.evaluate(() => (window as any).outcome)).toEqual({ value: { grants: [] } });
  const clicked = await request(page, "session.requestPermissions", { scopes: ["wallets:read"], idempotency_key: "b17" }, { click: true });
  expect(clicked.value.operation_id).toBeTruthy();
  await expect.poll(prompts).toBe(before + 1);
});

test("B-18: the extension defines no global variable", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/empty");
  await page.waitForTimeout(300);
  const added = await page.evaluate(() => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const pristine = new Set(Object.getOwnPropertyNames(frame.contentWindow));
    return Object.getOwnPropertyNames(window).filter((name) => !pristine.has(name) && !/^\d+$/.test(name));
  });
  expect(added).toEqual([]);
  expect(await page.evaluate(() => Object.getOwnPropertyNames(window).filter((n) => /pwc|wallet|bitcoin/i.test(n)))).toEqual([]);
});

test.describe("with a wallet that takes 3 seconds to approve", () => {
  test.use({ walletOptions: ["--approve-delay-ms", "3000"] });

  test("when the User has answered the wallet's prompt, the tab that asked comes back to the front", async ({ ui, wallet, open, context }) => {
    const [worker] = context.serviceWorkers();
    const active = () => worker!.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id);
    await pair(ui, wallet);
    const page = await open("https://shop.example/");
    await discover(page);
    await page.bringToFront();
    const asker = await active();
    const first = await request(page, "session.requestPermissions", { scopes: ["wallets:read"], idempotency_key: "refocus" }, { click: true });
    expect(first.value.state).toBe("awaiting_approval");

    const other = await open("https://news.example/");
    await other.bringToFront();
    await expect.poll(active).not.toBe(asker);

    let op = first.value;
    while (op.state === "awaiting_approval") {
      await page.waitForTimeout(200);
      op = (await request(page, "operation.get", { operation_id: op.operation_id })).value;
    }
    expect(op.state).toBe("completed");
    await expect.poll(active).toBe(asker);

    await other.bringToFront();
    const elsewhere = await active();
    expect((await request(page, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
    expect((await request(page, "operation.get", { operation_id: op.operation_id })).value.state).toBe("completed");
    expect(await active()).toBe(elsewhere);
  });

  test("B-11: after a reload while psbt.sign is pending, a retry with the same key gives the same Operation", async ({ ui, wallet, open }) => {
    await pair(ui, wallet);
    const page = await open("https://shop.example/");
    await discover(page);
    await grant(page, ["wallets:read", "addresses:read", "psbt:create", "psbt:sign"]);
    const account_id = "a-regtest-wpkh";
    const { address } = (await request(page, "address.getReceiveAddress", { account_id })).value;
    let created = (
      await request(page, "psbt.create", {
        account_id,
        outputs: [{ address, amount_sats: "10000" }],
        fee_policy: { type: "rate", sat_per_kvb: "2000" },
        idempotency_key: "b11-create",
      })
    ).value;
    while (created.state !== "completed") {
      await page.waitForTimeout(50);
      created = (await request(page, "operation.get", { operation_id: created.operation_id })).value;
    }
    const sign = { account_id, psbt: created.result.psbt, idempotency_key: "b11-sign" };
    const first = (await request(page, "psbt.sign", sign, { click: true })).value;
    expect(first.state).toBe("awaiting_approval");

    await page.reload();
    await discover(page);
    const again = (await request(page, "psbt.sign", sign, { click: true })).value;
    expect(again.operation_id).toBe(first.operation_id);
  });
});
