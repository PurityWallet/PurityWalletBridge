// The manual test page of examples/test-page, driven as a User would, against the demo wallet.
import { readFileSync } from "node:fs";

import type { BrowserContext, Page } from "@playwright/test";

import { expect, pair, test } from "./fixtures.ts";

const file = (name: string) => readFileSync(new URL(`../../examples/test-page/${name}`, import.meta.url), "utf8");

async function testPage(context: BrowserContext): Promise<Page> {
  await context.route("http://localhost:8080/**", (route) =>
    route.request().url().endsWith("/page.js")
      ? route.fulfill({ contentType: "text/javascript", body: file("page.js") })
      : route.fulfill({ contentType: "text/html", body: file("index.html") }),
  );
  const page = await context.newPage();
  await page.goto("http://localhost:8080/");
  return page;
}

/** Finds the wallet, asks for the checked scopes and selects the regtest p2wpkh account. */
async function selectAccount(page: Page): Promise<void> {
  const log = page.locator("#log");
  await page.click("#discover");
  await expect(page.locator("#providers label")).toHaveCount(1);
  await page.click("#request-permissions");
  await expect(log).toContainText('"state": "completed"');
  await page.click("#list");
  await page.locator("#accounts label", { hasText: "regtest, p2wpkh" }).first().click();
}

/** Fills in the wallet's own address, and waits for it: the page asks the wallet for it. */
async function useOwnAddress(page: Page): Promise<void> {
  await page.click("#use-own-address");
  await expect(page.locator("#to")).not.toHaveValue("");
}

test("the test page finds the wallet, gets permissions, reads the account and signs a message", async ({ ui, wallet, context }) => {
  await pair(ui, wallet);
  const page = await testPage(context);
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

test("the test page creates, signs and broadcasts a transaction, after the User confirms on the page", async ({ ui, wallet, context }) => {
  await pair(ui, wallet);
  const page = await testPage(context);
  const tx = page.locator("#tx");
  for (const scope of ["psbt:create", "psbt:sign", "transactions:broadcast"]) {
    await page.check(`#scopes input[value="${scope}"]`);
  }
  await selectAccount(page);
  await page.click("#discover");
  await expect(page.locator("#providers label")).toHaveCount(1);
  await page.fill("#amount", "10000");
  await page.fill("#fee-rate", "2000");
  await useOwnAddress(page);
  await page.click("#create");
  await expect(tx).toContainText("Network: regtest");
  const log = (await page.locator("#log").textContent())!;
  expect(log.match(/ {2}psbt\.create\n/g)).toHaveLength(1);
  await expect(tx).toContainText("Fee:");
  await expect(page.locator("#sign-psbt")).toBeEnabled();

  await page.click("#sign-psbt");
  await expect(tx).toContainText("Signing: complete");
  expect(wallet.log()).toContain("Transaction signing request from");

  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    void dialog.accept();
  });
  await page.click("#broadcast");
  await expect(tx).toContainText("Broadcast: ");
  expect(question).toContain("regtest");
  expect(question).toContain("10000 sat");
  await expect(page.locator("#log")).toContainText('"txid"');
});

test("a signed transaction is not broadcast when the User declines on the page, and its reservation can be released", async ({ ui, wallet, context }) => {
  await pair(ui, wallet);
  const page = await testPage(context);
  const tx = page.locator("#tx");
  for (const scope of ["psbt:create", "psbt:sign", "transactions:broadcast"]) {
    await page.check(`#scopes input[value="${scope}"]`);
  }
  await selectAccount(page);
  await useOwnAddress(page);
  await page.fill("#amount", "10000");
  await page.click("#create");
  await page.click("#sign-psbt");
  await expect(tx).toContainText("Signing: complete");

  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.click("#broadcast");
  await expect(page.locator("#log")).toContainText("Not broadcast");
  await expect(page.locator("#log")).not.toContainText(/ {2}transaction\.broadcast( failed)?\n/);
  await expect(tx).not.toContainText("Broadcast:");

  await page.click("#release");
  await expect(page.locator("#log")).toContainText('"released": true');
});

test("a step that does not complete shows its error in the transaction box", async ({ ui, wallet, context }) => {
  await pair(ui, wallet);
  const page = await testPage(context);
  const tx = page.locator("#tx");
  await page.check('#scopes input[value="psbt:create"]');
  await selectAccount(page);
  await useOwnAddress(page);
  await page.fill("#amount", "2100000000000000");
  await page.click("#create");
  await expect(tx).toContainText("Create failed");
  await expect(tx).toContainText("INSUFFICIENT_FUNDS");
  await expect(page.locator("#sign-psbt")).toBeDisabled();

  await page.fill("#amount", "10000");
  await page.click("#create");
  await expect(tx).toContainText("Fee:");
  await page.click("#sign-psbt");
  await expect(tx).toContainText("Sign failed");
  await expect(tx).toContainText("PERMISSION_REQUIRED");
  await expect(tx).toContainText("Fee:");
});

test("declining the broadcast on the page shows in the transaction box", async ({ ui, wallet, context }) => {
  await pair(ui, wallet);
  const page = await testPage(context);
  for (const scope of ["psbt:create", "psbt:sign", "transactions:broadcast"]) {
    await page.check(`#scopes input[value="${scope}"]`);
  }
  await selectAccount(page);
  await useOwnAddress(page);
  await page.fill("#amount", "10000");
  await page.click("#create");
  await page.click("#sign-psbt");
  await expect(page.locator("#tx")).toContainText("Signing: complete");
  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.click("#broadcast");
  await expect(page.locator("#tx")).toContainText("Not broadcast: declined on the page");
});
