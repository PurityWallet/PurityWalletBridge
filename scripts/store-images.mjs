// Renders the store images into store/images: screenshots of the extension against the demo wallet of pwc-spec,
// the small promo tile and the store logo. Build first: npm run build && npm run build:wallet
// Then: node scripts/store-images.mjs. The results are committed; run it again when the extension's pages change.
import { chromium } from "@playwright/test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DemoWallet } from "../test/e2e/fixtures.ts";
import { ICON } from "../src/shared/icon.ts";

const OUT = "store/images";
const EXTENSION = fileURLToPath(new URL("../dist/chrome", import.meta.url));
const SITE = "https://app.example/";
const testPage = (name) => readFile(new URL(`../examples/test-page/${name}`, import.meta.url), "utf8");

await mkdir(OUT, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "pwc-bridge-store-"));
const wallet = await DemoWallet.start();
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
});
try {
  const [worker] = context.serviceWorkers();
  const id = new URL((worker ?? (await context.waitForEvent("serviceworker"))).url()).host;
  const ui = await context.newPage();
  await ui.goto(`chrome-extension://${id}/ui.html`);
  await ui.fill("#relays", "");
  await ui.fill("#port", `${wallet.port}`);
  await ui.click("#idle button");
  await ui.locator("#waiting").waitFor();
  await ui.screenshot({ path: `${OUT}/screenshot-1-pairing-link.png` });
  wallet.pair(await ui.inputValue("#uri"));
  await ui.locator("#comparing").waitFor();
  await ui.screenshot({ path: `${OUT}/screenshot-2-compare-code.png` });
  await ui.click("#same");
  await ui.locator("#wallets li").first().waitFor();
  await ui.fill("#relays", "wss://relay.bitcoinpurity.org");
  await ui.fill("#port", "27180");
  await ui.locator("#port").blur();
  await ui.screenshot({ path: `${OUT}/screenshot-3-paired-wallet.png` });

  await context.route(`${SITE}**`, async (route) =>
    route.request().url().endsWith("/page.js")
      ? route.fulfill({ contentType: "text/javascript", body: await testPage("page.js") })
      : route.fulfill({ contentType: "text/html", body: await testPage("index.html") }),
  );
  const page = await context.newPage();
  await page.goto(SITE);
  // The page's note for testers is not part of what a website shows.
  await page.locator("body > p.hint").evaluate((note) => note.remove());
  await page.click("#discover");
  await page.locator("#providers label").first().waitFor();
  await page.click("#request-permissions");
  await page.locator("#log", { hasText: '"state": "completed"' }).waitFor();
  await page.click("#list");
  await page.locator("#accounts label").first().waitFor();
  await page.screenshot({ path: `${OUT}/screenshot-4-website.png` });

  const art = await context.newPage();
  await art.setViewportSize({ width: 440, height: 280 });
  await art.setContent(
    `<body style="margin:0;height:280px;display:flex;align-items:center;justify-content:center;gap:20px;` +
      `background:#1f3a5f;color:#fff;font:600 40px system-ui,sans-serif">` +
      `<img src="${ICON}" width="104" height="104"><div>PWC Bridge` +
      `<div style="font:400 15px system-ui,sans-serif;opacity:.85;margin-top:8px">Use your PWC wallet on websites</div></div>`,
  );
  await art.screenshot({ path: `${OUT}/promo-440x280.png` });
  await art.setViewportSize({ width: 300, height: 300 });
  await art.setContent(`<body style="margin:0"><img src="${ICON}" width="300" height="300" style="display:block">`);
  await art.screenshot({ path: `${OUT}/logo-300x300.png`, omitBackground: true });
} finally {
  await context.close();
  await wallet.remove();
  await rm(profile, { recursive: true, force: true });
}
