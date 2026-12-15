// Builds the unpacked extension of each browser named into dist/<browser>: node scripts/build.mjs chrome firefox
import { build } from "esbuild";
import { cp, rm } from "node:fs/promises";

/** The oldest release of each browser that its manifest allows. Edge runs the build of Chrome. */
const BROWSERS = {
  chrome: { target: "chrome116", platform: "chrome" },
  firefox: { target: "firefox153", platform: "firefox" },
  safari: { target: "safari18", platform: "safari" },
};

for (const browser of process.argv.slice(2)) {
  const { target, platform } = BROWSERS[browser];
  const outdir = `dist/${browser}`;
  const options = { bundle: true, target, outdir, logLevel: "warning" };

  await rm(outdir, { recursive: true, force: true });
  // The background and the extension's page are modules; the scripts injected into pages define no global.
  await build({ ...options, format: "esm", entryPoints: { background: "src/background/index.ts", ui: "src/ui/ui.ts" } });
  await build({ ...options, format: "iife", entryPoints: { content: "src/content/index.ts", inpage: "src/inpage/index.ts" } });
  await cp(`platform/${platform}`, outdir, { recursive: true });
  await cp("platform/icons", `${outdir}/icons`, { recursive: true });
  await cp("src/ui/ui.html", `${outdir}/ui.html`);
  await cp("src/ui/ui.css", `${outdir}/ui.css`);
}
