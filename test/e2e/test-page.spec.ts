// The manual test page of examples/test-page, driven as a User would, against the demo wallet.
import { readFileSync } from "node:fs";

import { expect, pair, test } from "./fixtures.ts";

const file = (name: string) => readFileSync(new URL(`../../examples/test-page/${name}`, import.meta.url), "utf8");

test("the test page finds the wallet, gets permissions, reads the account and signs a message", async ({ ui, wallet, context }) => {
  await pair(ui, wallet);
  await context.route("http://localhost:8080/**", (route) =>
    route.request().url().endsWith("/page.js")
      ? route.fulfill({ contentType: "text/javascript", body: file("page.js") })
      : route.fulfill({ contentType: "text/html", body: file("index.html") }),
  );
  const page = await context.newPage();
  await page.goto("http://localhost:8080/");
  const log = page.locator("#log");

  await page.click("#discover");
  await expect(page.locator("#providers label")).toHaveCount(1);
  await expect(page.locator("#providers img")).toHaveAttribute("src", /^data:image\//);

  await page.click("#request-permissions");
  await expect(log).toContainText('"state": "completed"');
  expect(wallet.log()).toContain('the website "http://localhost:8080" (reported by the application;');

  await page.click("#list");
  await expect(page.locator("#accounts label").first()).toBeVisible();
  await page.locator("#accounts label", { hasText: "regtest, p2wpkh" }).first().click();

  await page.click("#balance");
  await expect(log).toContainText('"spendable_sats"');
  await page.click("#address");
  await expect(log).toContainText('"role": "receive"');

  await page.click("#sign");
  await expect(log).toContainText('"signature"');
  await expect(page.locator("#events")).toContainText("operation.stateChanged");
});
