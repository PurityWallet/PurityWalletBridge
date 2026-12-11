// Renders the PNG icons of the manifests from the SVG in src/shared/icon.ts: node scripts/icons.mjs
// The results are committed; run it again only when the icon changes.
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { ICON } from "../src/shared/icon.ts";

const browser = await chromium.launch();
const page = await browser.newPage();
await mkdir("platform/chrome/icons", { recursive: true });
for (const size of [16, 48, 128]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0"><img src="${ICON}" width="${size}" height="${size}" style="display:block">`);
  await page.screenshot({ path: `platform/chrome/icons/${size}.png`, omitBackground: true });
}
await browser.close();
