// Builds the unpacked extension of one browser into dist/<browser>: node scripts/build.mjs chrome
import { build } from "esbuild";
import { cp, rm } from "node:fs/promises";

const browser = process.argv[2] ?? "chrome";
const outdir = `dist/${browser}`;
const options = { bundle: true, target: "chrome116", outdir, logLevel: "warning" };

await rm(outdir, { recursive: true, force: true });
// The service worker and the extension's page are modules; the scripts injected into pages define no global.
await build({ ...options, format: "esm", entryPoints: { background: "src/background/index.ts", ui: "src/ui/ui.ts" } });
await build({ ...options, format: "iife", entryPoints: { content: "src/content/index.ts", inpage: "src/inpage/index.ts" } });
await cp(`platform/${browser}`, outdir, { recursive: true });
await cp("src/ui/ui.html", `${outdir}/ui.html`);
await cp("src/ui/ui.css", `${outdir}/ui.css`);
