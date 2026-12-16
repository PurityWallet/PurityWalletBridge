import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("each package carries the license of every third-party package bundled into it", () => {
  execFileSync(process.execPath, ["scripts/build.mjs", "firefox"], { cwd: new URL("../..", import.meta.url) });
  const notices = read("dist/firefox/THIRD_PARTY_LICENSES.txt");
  const dependency = (name: string) => JSON.parse(read(`node_modules/${name}/package.json`));
  for (const name of ["@noble/ciphers", "@noble/curves", "@noble/hashes", "qrcode-generator"]) {
    assert.ok(notices.includes(`${name} ${dependency(name).version} (MIT)`), name);
  }
  assert.ok(notices.includes(`pwc-client-js ${dependency("pwc-client-js").version} (MIT)`));
  assert.ok(notices.includes(read("node_modules/@noble/curves/LICENSE").trim()));
  assert.ok(notices.includes(read("vendor/pwc-spec/LICENSE").trim()), "pwc-client-js takes the license of pwc-spec");
  assert.ok(notices.includes("Copyright (c) 2009 Kazuhiko Arase"), "qrcode-generator, whose package has no LICENSE file");
  assert.ok(!notices.includes("pwc-browser-extension"), "not the extension itself");
});
