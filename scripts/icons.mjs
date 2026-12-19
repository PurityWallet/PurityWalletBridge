// Renders the PNG icons of the manifests, and the Safari app's icon for the Mac App Store, from the SVG in
// src/shared/icon.ts: node scripts/icons.mjs
// The results are committed; run it again only when the icon changes.
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { ICON } from "../src/shared/icon.ts";

const browser = await chromium.launch();
const page = await browser.newPage();
await mkdir("platform/icons", { recursive: true });
for (const size of [16, 48, 128]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0"><img src="${ICON}" width="${size}" height="${size}" style="display:block">`);
  await page.screenshot({ path: `platform/icons/${size}.png`, omitBackground: true });
}
// macOS app icons draw their 824-pixel body centred on a transparent 1024-pixel canvas.
await page.setViewportSize({ width: 1024, height: 1024 });
await page.setContent(`<body style="margin:0"><img src="${ICON}" width="824" height="824" style="display:block;margin:100px">`);
await page.screenshot({ path: "store/images/app-icon-1024.png", omitBackground: true });
await browser.close();
