// BROWSER §3.3 and B-07: a document in private browsing is a principal of its own, gone with its session.
// Playwright does not drive incognito windows, so the test speaks the DevTools protocol to that page itself.
import { createServer } from "node:http";
import type { CDPSession } from "@playwright/test";

import { PAGE, delegates, discover, expect, grant, pair, request, test } from "./fixtures.ts";

/** Evaluates expressions in the page of an incognito window. */
async function attach(browser: CDPSession, url: string, known: Set<string>) {
  let targetId: string | undefined;
  await expect
    .poll(async () => {
      const { targetInfos } = await browser.send("Target.getTargets");
      targetId = targetInfos.find((t) => t.type === "page" && t.url === url && !known.has(t.targetId))?.targetId;
      return targetId;
    })
    .toBeTruthy();
  known.add(targetId!);
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId: targetId!, flatten: false });
  const waiting = new Map<number, (result: any) => void>();
  browser.on("Target.receivedMessageFromTarget", (e) => {
    const message = JSON.parse(e.message);
    if (e.sessionId === sessionId && waiting.has(message.id)) {
      waiting.get(message.id)!(message.result);
    }
  });
  let last = 0;
  const evaluate = async (expression: string): Promise<any> => {
    const id = ++last;
    const answered = new Promise<any>((resolve) => waiting.set(id, resolve));
    const params = { expression, awaitPromise: true, returnByValue: true, userGesture: true };
    await browser.send("Target.sendMessageToTarget", { sessionId, message: JSON.stringify({ id, method: "Runtime.evaluate", params }) });
    return (await answered).result.value;
  };
  await expect.poll(() => evaluate("typeof perform"), { message: "the page has loaded" }).toBe("function");
  return evaluate;
}

const DISCOVER = `(async () => {
  found.length = 0;
  dispatchEvent(new Event("pwc:requestProvider"));
  await new Promise((resolve) => setTimeout(resolve, 300));
  return found.length;
})()`;

const GRANT = `(async () => {
  let op = (await perform(0, "session.requestPermissions", { scopes: ["wallets:read"], idempotency_key: "private-" + Date.now() })).value;
  while (op.state === "awaiting_approval") {
    await new Promise((resolve) => setTimeout(resolve, 50));
    op = (await perform(0, "operation.get", { operation_id: op.operation_id })).value;
  }
  return op.state;
})()`;

test("B-07: an origin has separate grants in private browsing, and they end with the private session", async ({ context, extensionId, wallet }) => {
  const server = createServer((_, response) => response.setHeader("content-type", "text/html").end(PAGE));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    // As the User allows the extension in private windows; unpacked extensions also need developer mode.
    const settings = await context.newPage();
    await settings.goto("chrome://extensions/");
    await settings.evaluate(async (id) => {
      const { developerPrivate } = (globalThis as any).chrome;
      await new Promise((resolve) => developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }, resolve));
      await new Promise((resolve) => developerPrivate.updateExtensionConfiguration({ extensionId: id, incognitoAccess: true }, resolve));
    }, extensionId);
    const ui = await context.newPage();
    await expect(async () => {
      await ui.goto(`chrome-extension://${extensionId}/ui.html`);
    }, "the extension is loaded again").toPass();
    await pair(ui, wallet);

    const normal = await context.newPage();
    await normal.goto(`${origin}/`);
    await discover(normal);
    await grant(normal, ["wallets:read"]);
    expect((await request(normal, "wallet.list")).value.wallets.length).toBeGreaterThan(0);

    const [worker] = context.serviceWorkers();
    const browser = await context.browser()!.newBrowserCDPSession();
    const known = new Set<string>();
    const openPrivate = async () => {
      const windowId = await worker!.evaluate((url) => chrome.windows.create({ url, incognito: true }).then((w) => w!.id!), `${origin}/`);
      return { windowId, evaluate: await attach(browser, `${origin}/`, known) };
    };
    known.add((await browser.send("Target.getTargets")).targetInfos.find((t) => t.url === `${origin}/`)!.targetId);

    const first = await openPrivate();
    expect(await first.evaluate(DISCOVER)).toBe(1);
    expect((await first.evaluate(`perform(0, "wallet.list", {})`)).error.code, "no grant of the normal window").toBe("PERMISSION_REQUIRED");
    expect(await first.evaluate(GRANT)).toBe("completed");
    expect(wallet.log()).toContain(`the website "${origin}" (reported by the application, private browsing;`);
    expect((await first.evaluate(`perform(0, "wallet.list", {})`)).value.wallets.length).toBeGreaterThan(0);
    expect(await delegates(context)).toHaveLength(2);

    await worker!.evaluate((id) => chrome.windows.remove(id), first.windowId);
    await expect.poll(() => delegates(context), { message: "the private session ended" }).toHaveLength(1);

    const second = await openPrivate();
    expect(await second.evaluate(DISCOVER)).toBe(1);
    expect((await second.evaluate(`perform(0, "wallet.list", {})`)).error.code, "the private grant is gone").toBe("PERMISSION_REQUIRED");
    expect((await request(normal, "wallet.list")).value.wallets.length, "the normal grant is still there").toBeGreaterThan(0);
  } finally {
    server.close();
  }
});
