// Firefox, the oldest release the manifest allows, with the extension of dist/firefox installed as a temporary
// add-on, against the demo wallet. The checks of test/e2e that depend on how the browser runs the extension.
import { Browser as Release, computeExecutablePath } from "@puppeteer/browsers";
import { createServer, type Server } from "node:http";
import { fileURLToPath } from "node:url";
import puppeteer, { type Browser, type Frame, type Page } from "puppeteer-core";

import { test as base, expect } from "@playwright/test";

import { DemoWallet, PAGE } from "../e2e/fixtures.ts";

const EXTENSION = fileURLToPath(new URL("../../dist/firefox", import.meta.url));
const FIREFOX = computeExecutablePath({
  browser: Release.FIREFOX,
  buildId: "esr_153.9.0esr",
  cacheDir: fileURLToPath(new URL("../../.cache/browsers", import.meta.url)),
});
const ID = "pwc-bridge@puritywallet";
const UUID = "6a1c7e0e-5b7e-4d43-9a43-3d2f3f1b6f10";

type Fixtures = {
  /** The test page on http://localhost:<port>/, and on 127.0.0.1 for frames of another origin. */
  site: number;
  /** Firefox's background idle timeout, in milliseconds. */
  idle: number;
  firefox: Browser;
  wallet: DemoWallet;
  ui: Page;
  open: (url: string) => Promise<Page>;
};

const test = base.extend<Fixtures>({
  site: async ({}, use) => {
    const server: Server = createServer((_, response) => response.writeHead(200, { "content-type": "text/html" }).end(PAGE));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    await use((server.address() as { port: number }).port);
    server.close();
  },
  idle: [30_000, { option: true }],
  firefox: async ({ idle }, use) => {
    const browser = await puppeteer.launch({
      browser: "firefox",
      executablePath: FIREFOX,
      // Lets the tests open the extension's page, as the User does from the toolbar.
      args: ["--remote-allow-system-access"],
      extraPrefsFirefox: {
        "extensions.webextensions.uuids": JSON.stringify({ [ID]: UUID }),
        "extensions.background.idle.timeout": idle,
      },
    });
    await browser.installExtension(EXTENSION);
    await use(browser);
    await browser.close();
  },
  wallet: async ({}, use) => {
    const wallet = await DemoWallet.start();
    await use(wallet);
    await wallet.remove();
  },
  ui: async ({ firefox }, use) => {
    const ui = await firefox.newPage();
    // Puppeteer does not see the navigation finish in the extension's process; the page loads all the same.
    ui.goto(`moz-extension://${UUID}/ui.html`).catch(() => undefined);
    // An evaluation fails while Firefox moves the page to the extension's process, so ask again.
    await expect
      .poll(() => ui.evaluate(() => location.protocol === "moz-extension:" && document.readyState === "complete").catch(() => false), { timeout: 30_000 })
      .toBe(true);
    await use(ui);
  },
  open: async ({ firefox }, use) => {
    await use(async (url) => {
      const page = await firefox.newPage();
      await page.goto(url);
      return page;
    });
  },
});

async function pair(ui: Page, wallet: DemoWallet) {
  await ui.locator("#relays").fill("");
  await ui.locator("#port").fill(`${wallet.port}`);
  await ui.locator("#idle button").click();
  await ui.waitForSelector("#waiting", { visible: true });
  wallet.pair(await ui.$eval("#uri", (e) => (e as HTMLInputElement).value));
  await ui.waitForSelector("#comparing", { visible: true });
  const sas = (await ui.$eval("#sas", (e) => (e as HTMLElement).innerText)).replace(" ", "");
  expect(wallet.log()).toContain(`authentication code: ${sas}`);
  await ui.locator("#same").click();
  await ui.waitForSelector("#wallets li");
}

async function discover(page: Page | Frame): Promise<any[]> {
  await page.evaluate(() => {
    (window as any).found.length = 0;
    window.dispatchEvent(new Event("pwc:requestProvider"));
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  return page.evaluate(() => (window as any).found.map((d: any) => d.info));
}

/** A request made in a click handler, which gives it user activation. */
async function request(page: Page, method: string, params: object = {}): Promise<any> {
  await page.evaluate((next) => ((window as any).next = next), [0, method, params]);
  await page.locator("#act").click();
  return page.evaluate(() => (window as any).outcome);
}

async function grant(page: Page, scopes: string[]) {
  let op = (await request(page, "session.requestPermissions", { scopes, idempotency_key: `ff-${Date.now()}` })).value;
  while (!["completed", "rejected", "expired", "canceled", "failed"].includes(op.state)) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    op = (await request(page, "operation.get", { operation_id: op.operation_id })).value;
  }
  expect(op.state).toBe("completed");
}

test("a top-level page gets the paired wallet's Provider, and its requests reach the wallet as its own origin", async ({ ui, wallet, open, site }) => {
  await pair(ui, wallet);
  const page = await open(`http://localhost:${site}/`);
  const infos = await discover(page);
  expect(infos).toHaveLength(1);
  expect(infos[0]).toMatchObject({ provider_id: "pwc-provider", protocol: "pwc-browser/1" });
  expect(await page.evaluate(() => Object.isFrozen((window as any).found[0]))).toBe(true);

  expect((await request(page, "wallet.list")).error).toMatchObject({ name: "PwcError", code: "PERMISSION_REQUIRED", isError: true });
  await grant(page, ["wallets:read"]);
  expect(wallet.log()).toContain(`the website "http://localhost:${site}" (reported by the application;`);
  expect((await request(page, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
});

test("a frame gets no announcement, and a request forced from it fails with UNAUTHENTICATED", async ({ ui, wallet, open, site }) => {
  await pair(ui, wallet);
  const page = await open(`http://localhost:${site}/`);
  await page.evaluate((src) => {
    const frame = document.createElement("iframe");
    frame.src = src;
    document.body.append(frame);
    return new Promise((resolve) => frame.addEventListener("load", resolve));
  }, `http://127.0.0.1:${site}/`);
  const frame = page.frames().find((f) => f !== page.mainFrame())!;
  expect(await discover(frame)).toEqual([]);
  const response = await frame.evaluate(
    () =>
      new Promise((resolve) => {
        window.addEventListener("message", (e) => {
          if (e.data?.channel === "pwc-bridge:to-page" && e.data.type === "response") {
            resolve(e.data);
          }
        });
        window.postMessage({ channel: "pwc-bridge:to-extension", type: "request", id: 1, uuid: "none", method: "wallet.list", params: "{}" }, "*");
      }),
  );
  expect(response).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
});

// Long enough for the pairing on a slow machine: while it waits on the relay, nothing keeps the background awake.
test.describe("when Firefox suspends the background after 5 seconds idle", () => {
  test.use({ idle: 5_000 });

  test("a document goes on in its session", async ({ ui, wallet, open, site }) => {
    await pair(ui, wallet);
    await ui.close();
    const page = await open(`http://localhost:${site}/`);
    await discover(page);
    await grant(page, ["wallets:read"]);
    await new Promise((resolve) => setTimeout(resolve, 8_000));
    expect((await request(page, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
  });
});
