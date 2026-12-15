// BROWSER §10: which documents are served, and as which principal.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { Page } from "@playwright/test";

import { discover, expect, forced, grant, pair, request, test } from "./fixtures.ts";

test("B-01: a top-level https page gets one frozen announcement for the paired wallet", async ({ ui, wallet, context, open }) => {
  await pair(ui, wallet);
  await context.addInitScript(() => {
    (window as any).early = [];
    window.addEventListener("pwc:announceProvider", (e) => (window as any).early.push((e as CustomEvent).detail));
  });
  const page = await open("https://shop.example/");
  await expect.poll(() => page.evaluate(() => (window as any).early.length), { message: "on document start" }).toBe(1);

  const infos = await discover(page);
  expect(infos).toHaveLength(1);
  const [info] = infos;
  expect(Object.keys(info).sort()).toEqual(["icon", "name", "protocol", "provider_id", "uuid"]);
  expect(info.uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(info.provider_id).toBe("pwc-provider");
  expect(info.protocol).toBe("pwc-browser/1");
  expect(info.icon).toMatch(/^data:image\/svg\+xml,/);
  expect(typeof info.name).toBe("string");
  expect(
    await page.evaluate(() => {
      const [detail] = (window as any).found;
      return [Object.isFrozen(detail), Object.isFrozen(detail.info), Object.isFrozen(detail.provider), Object.keys(detail).sort()];
    }),
  ).toEqual([true, true, true, ["info", "provider"]]);
  expect(
    await page.evaluate(() => (window as any).early.every((d: unknown) => d === (window as any).found[0])),
    "every announcement of a document carries the same Provider",
  ).toBe(true);

  const tab = await open("https://shop.example/");
  expect((await discover(tab))[0].uuid, "the uuid is new for each document").not.toBe(info.uuid);
  await page.reload();
  expect((await discover(page))[0].uuid).not.toBe(info.uuid);
});

test("http pages of localhost and of loopback addresses are served", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  for (const origin of ["http://localhost:8088", "http://127.0.0.1:8088", "http://127.9.9.9:8088", "http://[::1]:8088"]) {
    const page = await open(`${origin}/`);
    expect(await discover(page), origin).toHaveLength(1);
    await grant(page, ["wallets:read"]);
    expect(wallet.log()).toContain(`the website "${origin}" (reported by the application;`);
  }
});

test("B-02: a frame gets no announcement, and a request forced from it fails with UNAUTHENTICATED", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await grant(page, ["wallets:read"]);
  for (const src of ["https://frame.example/", "https://shop.example/"]) {
    const frame = await (
      await page.evaluateHandle(
        (url) =>
          new Promise<HTMLIFrameElement>((resolve) => {
            const f = document.createElement("iframe");
            f.src = url;
            f.addEventListener("load", () => resolve(f));
            document.body.append(f);
          }),
        src,
      )
    ).contentFrame();
    await frame!.evaluate(() => window.dispatchEvent(new Event("pwc:requestProvider")));
    await page.waitForTimeout(300);
    expect(await frame!.evaluate(() => (window as any).found.length), src).toBe(0);
    expect((await forced(frame!)).error.code, src).toBe("UNAUTHENTICATED");

  }
});

test("a frame's message to the top-level window is not a request of the top-level document", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const page = await open("https://shop.example/");
  await grant(page, ["wallets:read"]);
  const uuid = (await discover(page))[0].uuid;
  await page.evaluate(() => {
    (window as any).responses = [];
    window.addEventListener("message", (e) => {
      if (e.data?.channel === "pwc-bridge:to-page" && e.data.type === "response") {
        (window as any).responses.push(e.data);
      }
    });
    const f = document.createElement("iframe");
    f.src = "https://frame.example/";
    document.body.append(f);
    return new Promise((resolve) => f.addEventListener("load", resolve));
  });
  await page.frames()[1]!.evaluate((u) => {
    parent.postMessage({ channel: "pwc-bridge:to-extension", type: "request", id: 5, uuid: u, method: "wallet.list", params: "{}" }, "*");
  }, uuid);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).responses)).toEqual([]);
  expect((await request(page, "wallet.list")).value.wallets.length).toBeGreaterThan(0);
});

test("B-03: a file: page and a document with an opaque origin get no announcement", async ({ ui, wallet, context, open }) => {
  await pair(ui, wallet);
  const file = join(tmpdir(), `pwc-bridge-${Date.now()}.html`);
  writeFileSync(file, '<!doctype html><script>window.found = []; addEventListener("pwc:announceProvider", (e) => found.push(e.detail));</script>');
  const local = await context.newPage();
  await local.goto(pathToFileURL(file).href);
  expect(await discover(local)).toEqual([]);

  const page = await open("https://shop.example/");
  await page.evaluate(() => {
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts");
    f.src = "https://frame.example/";
    document.body.append(f);
    return new Promise((resolve) => f.addEventListener("load", resolve));
  });
  const sandboxed = page.frames()[1]!;
  expect(await sandboxed.evaluate(() => window.origin)).toBe("null");
  await sandboxed.evaluate(() => window.dispatchEvent(new Event("pwc:requestProvider")));
  await page.waitForTimeout(300);
  expect(await sandboxed.evaluate(() => (window as any).found.length)).toBe(0);
  expect((await forced(sandboxed)).error.code).toBe("UNAUTHENTICATED");
});

test("B-04: an http page on a host that is not loopback gets no announcement", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const page = await open("http://plain.example/");
  expect(await discover(page)).toEqual([]);
  expect((await forced(page)).error.code).toBe("UNAUTHENTICATED");
});

test("B-05, B-06: a grant belongs to the origin the browser reports, whatever a request claims", async ({ ui, wallet, open }) => {
  await pair(ui, wallet);
  const announced = (page: Page) => expect.poll(() => page.evaluate(() => (window as any).found.length)).toBe(1);
  const shop = await open("https://shop.example/");
  await announced(shop);
  await grant(shop, ["wallets:read"]);
  expect((await request(shop, "wallet.list")).value.wallets.length).toBeGreaterThan(0);

  const news = await open("https://news.example/");
  await announced(news);
  expect((await request(news, "wallet.list")).error?.code, "B-06").toBe("PERMISSION_REQUIRED");
  const claimed = await request(news, "wallet.list", {
    origin: "https://shop.example",
    principal: { kind: "web_origin", origin: "https://shop.example", private: false },
  });
  expect(["PERMISSION_REQUIRED", "INVALID_ARGUMENT"], "B-05").toContain(claimed.error?.code);
  expect((await request(news, "session.getPermissions")).value.grants).toEqual([]);

  await grant(news, ["balances:read"]);
  expect(wallet.log()).toContain('the website "https://news.example" (reported by the application;');
  expect((await request(news, "wallet.list")).error?.code).toBe("PERMISSION_REQUIRED");
  expect((await request(shop, "session.getPermissions")).value.grants).toHaveLength(1);
});
