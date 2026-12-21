import { discover, expect, grant, pair, request, test } from "./fixtures.ts";

test("B-19: pairing starts in the extension's page, shows the link and the code, and offers nothing before the User confirms", async ({ ui, wallet, open }) => {
  const page = await open("https://shop.example/");
  expect(await discover(page)).toEqual([]);

  expect(await ui.isChecked("#loopback")).toBe(true);
  expect(await ui.inputValue("#port")).toBe("27180");
  expect(await ui.inputValue("#relays"), "the public relay offered by default").toBe("wss://relay.bitcoinpurity.org");
  // The tests run without the network: the demo wallet's loopback relay only.
  await ui.fill("#relays", "");
  await ui.fill("#port", `${wallet.port}`);
  await ui.click("#idle button");
  await expect(ui.locator("#waiting")).toBeVisible();
  const uri = await ui.inputValue("#uri");
  expect(uri).toMatch(/^pwc-remote:\/\/[0-9a-f]{64}\?v=1&secret=[0-9a-f]{32}&relay=ws%3A%2F%2F127%2E0%2E0%2E1%3A\d+&name=PWC%20Bridge&delegator=1$/);
  expect(await ui.locator("#qr").evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(100);
  expect(await discover(page), "a page does not learn that a pairing is in progress").toEqual([]);

  wallet.pair(uri);
  await expect(ui.locator("#comparing")).toBeVisible();
  const sas = (await ui.innerText("#sas")).replace(" ", "");
  expect(sas).toMatch(/^\d{6}$/);
  expect(wallet.log()).toContain(`authentication code: ${sas}`);
  expect(wallet.log()).toContain("The application will act on behalf of websites");
  await expect(ui.locator("#same")).not.toBeFocused();
  expect(await discover(page), "no Provider before the User confirms the code").toEqual([]);

  await ui.click("#same");
  await expect(ui.locator("#wallets li")).toHaveCount(1);
  const [info] = await discover(page);
  expect(info.provider_id).toBe("pwc-provider");

  await grant(page, ["wallets:read"]);
  expect((await request(page, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
  expect(wallet.log()).toMatch(/the website "https:\/\/shop\.example" \(reported by the application;/);
});

test("on iPhone and iPad the loopback relay is offered but not chosen, and the page asks for a wallet on another device", async ({ ui }) => {
  const page = await ui.context().newPage();
  // Safari reports iPhone and iPad as "ios"; Chromium has no such platform.
  await page.addInitScript(() => {
    chrome.runtime.getPlatformInfo = (async () => ({ os: "ios" })) as unknown as typeof chrome.runtime.getPlatformInfo;
  });
  await page.goto(ui.url());
  await expect(page.locator("#loopback")).not.toBeChecked();
  await expect(page.locator("#idle .hint")).toContainText("pair a wallet on another device");
  await expect(page.locator("#idle .desktop")).toBeHidden();
  expect(await page.inputValue("#relays")).toBe("wss://relay.bitcoinpurity.org");
  await expect(ui.locator("#idle .handheld").first(), "not on a computer").toBeHidden();
});
