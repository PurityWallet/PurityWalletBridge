// Chromium with the unpacked extension, the demo wallet of pwc-spec with its loopback relay, and test pages.
// Build both first: npm run build && npm run build:wallet
import { test as base, chromium, expect, type BrowserContext, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXTENSION = fileURLToPath(new URL("../../dist/chrome", import.meta.url));
const WALLET = fileURLToPath(new URL("../../vendor/pwc-spec/pwc-provider/target/debug/pwc-provider", import.meta.url));

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

/** The demo wallet: approves every prompt and prints each to its log. */
export class DemoWallet {
  readonly port: number;
  readonly #dir = mkdtempSync(join(tmpdir(), "pwc-bridge-wallet-"));
  readonly #options: string[];
  #child: ChildProcess | undefined;
  #log = "";

  static async start(options: string[] = []): Promise<DemoWallet> {
    expect(existsSync(WALLET), `${WALLET} is missing: run npm run build:wallet`).toBe(true);
    const wallet = new DemoWallet(await freePort(), options);
    await wallet.run();
    return wallet;
  }

  private constructor(port: number, options: string[]) {
    this.port = port;
    this.#options = options;
  }

  /** Starts the wallet, again with the state it saved. */
  async run() {
    const args = ["--dir", this.#dir, "--approve", "auto", "--delegation", "--loopback-relay-port", `${this.port}`];
    const child = spawn(WALLET, [...args, ...this.#options], { stdio: ["pipe", "ignore", "pipe"] });
    this.#child = child;
    const from = this.#log.length;
    child.stderr!.on("data", (d) => (this.#log += d));
    await expect.poll(() => this.#log.slice(from), { message: "the loopback relay" }).toMatch(/loopback relay at ws:/);
  }

  /** Stops the wallet and its loopback relay. */
  async stop() {
    const child = this.#child;
    this.#child = undefined;
    if (child) {
      // The demo reads standard input until it ends, also after SIGTERM.
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.stdin!.end();
      child.kill();
      await exited;
    }
  }

  async remove() {
    await this.stop();
    rmSync(this.#dir, { recursive: true, force: true });
  }

  /** What the wallet printed: its prompts, among other things. */
  log(): string {
    return this.#log;
  }

  /** As the User pastes the link into the wallet. */
  pair(uri: string) {
    this.#child!.stdin!.write(`${uri}\n`);
  }
}

/** A page for tests: collects announcements, and performs requests in a click or without one. */
export const PAGE = `<!doctype html>
<title>test page</title>
<button id="act">act</button>
<script>
  window.found = [];
  window.events = [];
  const record = (event) => events.push(event.detail);
  window.addEventListener("pwc:announceProvider", (e) => {
    if (!found.includes(e.detail)) {
      found.push(e.detail);
      e.detail.provider.addEventListener("pwcevent", record);
    }
  });
  window.settle = (promise) => promise.then(
    (value) => ({ value }),
    (e) => ({ error: { name: e.name, code: e.code, message: e.message, details: e.details, retryable: e.retryable, isError: e instanceof Error } }),
  );
  window.perform = (index, method, params) => settle(found[index].provider.request({ method, params }));
  document.getElementById("act").addEventListener("click", () => {
    window.outcome = window.perform(...window.next);
  });
  // ?auto=<method> performs a request as soon as a Provider is announced, without any user activation.
  const auto = new URLSearchParams(location.search).get("auto");
  if (auto) {
    window.addEventListener("pwc:announceProvider", () => {
      window.outcome ??= window.perform(0, auto, {});
    });
    window.dispatchEvent(new Event("pwc:requestProvider"));
  }
</script>`;

/** Hosts that route to the test page without any network. */
const HOSTS = ["shop.example", "news.example", "plain.example", "frame.example"];
/** Loopback origins that route to the test page too. */
const LOOPBACK = ["localhost:8088", "127.0.0.1:8088", "127.9.9.9:8088", "[::1]:8088"];
/** A page without any script, at /empty of every host. */
const EMPTY = "<!doctype html><title>empty</title>";

export type Outcome = { value?: any; error?: { name: string; code: string; message: string; details?: unknown; retryable?: boolean; isError: boolean } };

/** Asks for the Providers and returns their announcements' info. */
export async function discover(page: Page): Promise<any[]> {
  await page.evaluate(() => {
    (window as any).found.length = 0;
    window.dispatchEvent(new Event("pwc:requestProvider"));
  });
  await page.waitForTimeout(300);
  return page.evaluate(() => (window as any).found.map((d: any) => d.info));
}

/**
 * A request on the Provider `index`, made in a click handler or by a script. Both have user activation, since
 * Playwright evaluates scripts as a user gesture; the test page's ?auto= makes a request without one.
 */
export async function request(
  page: Page,
  method: string,
  params: object = {},
  { click = false, index = 0 } = {},
): Promise<Outcome> {
  if (!click) {
    return page.evaluate(([i, m, p]) => (window as any).perform(i, m, p), [index, method, params] as const);
  }
  await page.evaluate((next) => ((window as any).next = next), [index, method, params] as const);
  await page.click("#act");
  return page.evaluate(() => (window as any).outcome);
}

let keys = 0;

/** Requests permissions in a click and waits for the wallet's approval. */
export async function grant(page: Page, scopes: string[], index = 0): Promise<any> {
  const first = await request(page, "session.requestPermissions", { scopes, idempotency_key: `e2e-${Date.now()}-${keys++}` }, { click: true, index });
  expect(first.error).toBeUndefined();
  let op = first.value;
  while (!["completed", "rejected", "expired", "canceled", "failed"].includes(op.state)) {
    await page.waitForTimeout(50);
    op = (await request(page, "operation.get", { operation_id: op.operation_id }, { index })).value;
  }
  expect(op.state).toBe("completed");
  return op;
}

/** Pairs the wallet in the extension's page, as the User does. */
export async function pair(ui: Page, wallet: DemoWallet) {
  const paired = await ui.locator("#wallets li").count();
  await ui.fill("#relays", "");
  await ui.fill("#port", `${wallet.port}`);
  await ui.click("#idle button");
  await expect(ui.locator("#waiting")).toBeVisible();
  wallet.pair(await ui.inputValue("#uri"));
  await expect(ui.locator("#comparing")).toBeVisible();
  const sas = (await ui.innerText("#sas")).replace(" ", "");
  expect(wallet.log()).toContain(`authentication code: ${sas}`);
  await ui.click("#same");
  await expect(ui.locator("#wallets li")).toHaveCount(paired + 1);
}

/** What the extension keeps under `key` in its IndexedDB, read in its service worker. */
export async function stored(context: BrowserContext, key: string): Promise<any> {
  const [worker] = context.serviceWorkers();
  const text = await (worker ?? (await context.waitForEvent("serviceworker"))).evaluate(
    (k) =>
      new Promise<string | undefined>((resolve, reject) => {
        const open = indexedDB.open("pwc-bridge");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction("values").objectStore("values").get(k);
          get.onerror = () => reject(get.error);
          get.onsuccess = () => resolve(get.result);
        };
      }),
    key,
  );
  return text === undefined ? undefined : JSON.parse(text);
}

/** The delegated sessions the library holds open, of all pairings. */
export async function delegates(context: BrowserContext): Promise<string[]> {
  const index = await stored(context, "pwc/index");
  const ids: string[] = [];
  for (const id of index?.pairing ?? []) {
    ids.push(...Object.keys((await stored(context, `pwc/pairing/${id}`)).delegates));
  }
  return ids;
}

/** A request forged in a document without the page interface, as the content script would receive it. */
export function forced(target: Page | import("@playwright/test").Frame, method = "wallet.list"): Promise<any> {
  return target.evaluate(
    (m) =>
      new Promise((resolve) => {
        window.addEventListener("message", (e) => {
          if (e.data?.channel === "pwc-bridge:to-page" && e.data.type === "response") {
            resolve(e.data);
          }
        });
        window.postMessage({ channel: "pwc-bridge:to-extension", type: "request", id: 1, uuid: "none", method: m, params: "{}" }, "*");
      }),
    method,
  );
}

type Fixtures = {
  /** Further options of the demo wallet. */
  walletOptions: string[];
  context: BrowserContext;
  extensionId: string;
  wallet: DemoWallet;
  /** The extension's own page. */
  ui: Page;
  /** A new tab at `url`, which may be on one of HOSTS. */
  open: (url: string) => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  context: async ({}, use) => {
    const profile = mkdtempSync(join(tmpdir(), "pwc-bridge-profile-"));
    const context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    });
    await context.route(
      (url) => HOSTS.includes(url.hostname) || LOOPBACK.includes(url.host),
      (route) => route.fulfill({ contentType: "text/html", body: route.request().url().endsWith("/empty") ? EMPTY : PAGE }),
    );
    await use(context);
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  },
  extensionId: async ({ context }, use) => {
    const [worker] = context.serviceWorkers();
    await use(new URL((worker ?? (await context.waitForEvent("serviceworker"))).url()).host);
  },
  walletOptions: [[], { option: true }],
  wallet: async ({ walletOptions }, use) => {
    const wallet = await DemoWallet.start(walletOptions);
    await use(wallet);
    await wallet.remove();
  },
  ui: async ({ context, extensionId }, use) => {
    const ui = await context.newPage();
    await ui.goto(`chrome-extension://${extensionId}/ui.html`);
    await use(ui);
  },
  open: async ({ context }, use) => {
    await use(async (url) => {
      const page = await context.newPage();
      await page.goto(url);
      return page;
    });
  },
});

export { expect };
