// Builds the unpacked extension of each browser named into dist/<browser>: node scripts/build.mjs chrome firefox
import { build } from "esbuild";
import { existsSync, readFileSync } from "node:fs";
import { cp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** The oldest release of each browser that its manifest allows. Edge runs the build of Chrome. */
const BROWSERS = {
  chrome: { target: "chrome116", platform: "chrome" },
  firefox: { target: "firefox153", platform: "firefox" },
  safari: { target: "safari18", platform: "safari" },
};

const ROOT = dirname(import.meta.dirname);

/** The directory of the package a bundled file belongs to: the nearest package.json with a name. */
function packageOf(file) {
  let dir = dirname(join(ROOT, file));
  while (!existsSync(join(dir, "package.json")) || !JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).name) {
    dir = dirname(dir);
  }
  return dir;
}

/**
 * A package's name, version, license and license text. The text is the nearest LICENSE file at or above the
 * package, below this repository's own; for a package that ships none, the copy in scripts/licenses.
 */
function notice(dir) {
  const { name, version, license } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  let at = dir;
  while (at !== ROOT && !existsSync(join(at, "LICENSE"))) {
    at = dirname(at);
  }
  const text = readFileSync(at === ROOT ? join(ROOT, "scripts/licenses", `${name}.txt`) : join(at, "LICENSE"), "utf8");
  return `${name} ${version} (${license})\n\n${text.trim()}\n`;
}

for (const browser of process.argv.slice(2)) {
  const { target, platform } = BROWSERS[browser];
  const outdir = `dist/${browser}`;
  const options = { bundle: true, target, outdir, logLevel: "warning", metafile: true };

  await rm(outdir, { recursive: true, force: true });
  // The background and the extension's page are modules; the scripts injected into pages define no global.
  const modules = await build({ ...options, format: "esm", entryPoints: { background: "src/background/index.ts", ui: "src/ui/ui.ts" } });
  const scripts = await build({ ...options, format: "iife", entryPoints: { content: "src/content/index.ts", inpage: "src/inpage/index.ts" } });
  await cp(`platform/${platform}`, outdir, { recursive: true });
  await cp("platform/icons", `${outdir}/icons`, { recursive: true });
  await cp("src/ui/ui.html", `${outdir}/ui.html`);
  await cp("src/ui/ui.css", `${outdir}/ui.css`);

  const inputs = [...Object.keys(modules.metafile.inputs), ...Object.keys(scripts.metafile.inputs)];
  const packages = [...new Set(inputs.map(packageOf))].filter((dir) => dir !== ROOT).sort();
  await writeFile(
    `${outdir}/THIRD_PARTY_LICENSES.txt`,
    ["PWC Bridge includes the following third-party software.\n", ...packages.map(notice)].join("\n" + "-".repeat(72) + "\n\n"),
  );
}
