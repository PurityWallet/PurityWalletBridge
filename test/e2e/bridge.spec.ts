// BROWSER §10: bridge mode.
import { delegates, discover, expect, grant, pair, request, stored, test, DemoWallet } from "./fixtures.ts";

test("B-14: when the wallet does not answer, the request fails with PROVIDER_UNAVAILABLE and the extension says to open the wallet", async ({ ui, wallet, context, open }) => {
  test.setTimeout(120_000);
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  await grant(page, ["wallets:read"]);
  await wallet.stop();

  const started = Date.now();
  const { error } = await request(page, "wallet.list");
  expect(error).toMatchObject({ name: "PwcError", code: "PROVIDER_UNAVAILABLE", retryable: true });
  expect(Date.now() - started).toBeLessThan(35_000);
  await expect(ui.locator("#wallets .warning")).toContainText("Open the wallet");
  const [worker] = context.serviceWorkers();
  expect(await worker!.evaluate(() => chrome.action.getBadgeText({}))).toBe("!");
});

test("B-15: when a document's session ends, its delegated session is closed", async ({ ui, wallet, context, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  expect(await delegates(context), "no session before the first request").toEqual([]);
  await request(page, "session.getInfo");
  const [first] = await delegates(context);
  expect(first).toBeTruthy();
  const [pairingId] = (await stored(context, "pwc/index")).pairing;
  expect(Object.values(await stored(context, "bridge/sessions"))).toEqual([{ [pairingId]: first }]);

  await page.reload();
  await expect.poll(() => delegates(context), { message: "after a reload" }).toEqual([]);
  await discover(page);
  await request(page, "session.getInfo");
  const [second] = await delegates(context);
  expect(second).not.toBe(first);

  await page.goto("https://news.example/");
  await expect.poll(() => delegates(context), { message: "after a navigation" }).toEqual([]);
  await discover(page);
  await request(page, "session.getInfo");
  expect(await delegates(context)).toHaveLength(1);

  await page.close();
  await expect.poll(() => delegates(context), { message: "after the tab was closed" }).toEqual([]);
  expect(await stored(context, "bridge/sessions")).toEqual({});
});

test("B-20: the transport key is in the extension's own IndexedDB only, and deleted after unpairing", async ({ ui, wallet, context, open }) => {
  await pair(ui, wallet);
  const [id] = (await stored(context, "pwc/index")).pairing;
  expect((await stored(context, `pwc/pairing/${id}`)).secret_key).toMatch(/^[0-9a-f]{64}$/);
  const [worker] = context.serviceWorkers();
  expect(await worker!.evaluate(() => typeof chrome.storage), "the extension has no storage permission").toBe("undefined");

  const page = await open("https://shop.example/");
  await discover(page);
  await request(page, "session.getInfo");
  const seen = await page.evaluate(async (key) => {
    const text = JSON.stringify([
      await indexedDB.databases(),
      { ...localStorage },
      { ...sessionStorage },
      document.cookie,
      (window as any).found[0].info,
    ]);
    return { databases: (await indexedDB.databases()).length, leaked: text.includes(key) };
  }, id);
  expect(seen).toEqual({ databases: 0, leaked: false });

  await ui.click("#wallets li button");
  await expect(ui.locator("#wallets li")).toHaveCount(0);
  await expect(ui.locator("#notice")).toContainText("no longer paired");
  expect(await stored(context, "pwc/index")).toEqual({ invitation: [], pairing: [] });
  expect(await stored(context, `pwc/pairing/${id}`)).toBeUndefined();
  expect(await stored(context, "bridge/providers")).toEqual([]);
  await page.evaluate(() => ((window as any).unpaired = (window as any).found[0].provider));
  expect(await discover(page), "no Provider is announced any more").toEqual([]);
  const late = await page.evaluate(() => (window as any).settle((window as any).unpaired.request({ method: "session.getInfo" })));
  expect(late.error.code, "the Provider a page still holds").toBe("PROVIDER_UNAVAILABLE");
});

test("B-21: two paired wallets are two Providers, and a request goes to the wallet of its Provider", async ({ ui, wallet, open }) => {
  const second = await DemoWallet.start();
  try {
    await pair(ui, wallet);
    await pair(ui, second);
    await expect(ui.locator("#wallets .name")).toHaveCount(2);
    const page = await open("https://shop.example/");
    const infos = await discover(page);
    expect(infos).toHaveLength(2);
    expect(infos[0].uuid).not.toBe(infos[1].uuid);
    expect(infos[1].name, "wallets of one name are told apart").toBe(`${infos[0].name} (2)`);

    await grant(page, ["wallets:read"], 0);
    expect((await request(page, "wallet.list", {}, { index: 0 })).value.wallets.length).toBeGreaterThan(0);
    expect((await request(page, "wallet.list", {}, { index: 1 })).error?.code).toBe("PERMISSION_REQUIRED");
    expect(wallet.log()).toContain('the website "https://shop.example"');
    expect(second.log()).not.toContain('the website "');

    await grant(page, ["balances:read"], 1);
    expect(second.log()).toContain('the website "https://shop.example"');
    expect((await request(page, "session.getPermissions", {}, { index: 0 })).value.grants[0].scopes).toEqual(["wallets:read"]);
    expect((await request(page, "session.getPermissions", {}, { index: 1 })).value.grants[0].scopes).toEqual(["balances:read"]);
  } finally {
    await second.remove();
  }
});

test("the User's answer that the codes differ discards the pairing", async ({ ui, wallet, context, open }) => {
  await ui.fill("#relays", "");
  await ui.fill("#port", `${wallet.port}`);
  await ui.click("#idle button");
  await expect(ui.locator("#waiting")).toBeVisible();
  wallet.pair(await ui.inputValue("#uri"));
  await expect(ui.locator("#comparing")).toBeVisible();
  await ui.click("#differs");
  await expect(ui.locator("#notice")).toContainText("The codes differ");
  await expect(ui.locator("#wallets li")).toHaveCount(0);
  expect(await stored(context, "pwc/index")).toEqual({ invitation: [], pairing: [] });
  expect(await discover(await open("https://shop.example/"))).toEqual([]);
});

test("a cancelled invitation is not shown again, and a wrong port is reported", async ({ ui, wallet, context }) => {
  await ui.fill("#port", "70000");
  await ui.click("#idle button");
  await expect(ui.locator("#notice")).toContainText("1 to 65535");

  await ui.fill("#relays", "");
  await ui.fill("#port", `${wallet.port}`);
  await ui.click("#idle button");
  await expect(ui.locator("#waiting")).toBeVisible();
  const uri = await ui.inputValue("#uri");
  await ui.click("#cancel");
  await expect(ui.locator("#idle")).toBeVisible();
  await ui.reload();
  await expect(ui.locator("#idle")).toBeVisible();

  // The wallet answers the cancelled link: nothing is paired here.
  wallet.pair(uri);
  await ui.waitForTimeout(1_000);
  await expect(ui.locator("#idle")).toBeVisible();
  expect((await stored(context, "pwc/index")).pairing).toEqual([]);
});

test("a web page cannot start a pairing or reach the extension's page interface", async ({ ui, wallet, context, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  // A page has no extension API, and the content script passes on requests only.
  expect(await page.evaluate(() => typeof (globalThis as any).chrome?.runtime?.connect)).toBe("undefined");
  await page.evaluate(() => {
    for (const type of ["start", "confirm", "unpair", "cancel"]) {
      window.postMessage({ channel: "pwc-bridge:to-extension", type, relays: ["ws://127.0.0.1:1"], matches: true }, "*");
    }
  });
  await page.waitForTimeout(500);
  await expect(ui.locator("#idle")).toBeVisible();
  await expect(ui.locator("#wallets li")).toHaveCount(1);
  expect((await stored(context, "pwc/index")).invitation).toEqual([]);
});

test("after the browser stops the service worker, a document goes on in its session and receives events", async ({ ui, wallet, context, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await discover(page);
  await grant(page, ["wallets:read", "events:read"]);
  const before = await delegates(context);
  expect(before).toHaveLength(1);
  await ui.close();

  const [worker] = context.serviceWorkers();
  await worker!.evaluate(() => ((self as any).instance = "first"));
  const cdp = await context.newCDPSession(page);
  const statuses: string[] = [];
  cdp.on("ServiceWorker.workerVersionUpdated", (e) => statuses.push(...e.versions.map((v) => v.runningStatus)));
  await cdp.send("ServiceWorker.enable");
  await expect.poll(() => statuses).toContain("running");
  statuses.length = 0;
  await cdp.send("ServiceWorker.stopWorker", { versionId: "0" });

  // The content script connects again, which starts the service worker; resume() finds the pairing.
  await expect.poll(() => statuses.join(" "), { timeout: 10_000 }).toMatch(/stopped.* running/);
  expect(await context.serviceWorkers()[0]!.evaluate(() => (self as any).instance), "a new instance").toBeUndefined();
  expect((await request(page, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
  expect(await delegates(context), "the same delegated session").toEqual(before);

  await page.evaluate(() => ((window as any).events.length = 0));
  await grant(page, ["balances:read"]);
  await expect
    .poll(() => page.evaluate(() => (window as any).events.map((e: any) => e.event_type)))
    .toContain("operation.stateChanged");
});
