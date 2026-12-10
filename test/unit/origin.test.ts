import { test } from "node:test";
import assert from "node:assert/strict";

import { principalOf, servedOrigin } from "../../src/shared/origin.ts";

test("https origins and http origins of localhost or a loopback address are served (BROWSER §3.2)", () => {
  for (const origin of [
    "https://shop.example",
    "https://shop.example:8443",
    "http://localhost",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://127.8.9.10",
    "http://[::1]:3000",
  ]) {
    assert.equal(servedOrigin(origin), true, origin);
  }
});

test("every other origin is refused", () => {
  for (const origin of [
    "null",
    "",
    "http://shop.example",
    "http://localhost.evil.example",
    "http://127.0.0.1.evil.example",
    "http://128.0.0.1",
    "http://[::2]",
    "file://",
    "file:///home/user/page.html",
    "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
    "ws://localhost",
    "https://shop.example/",
    "https://shop.example/path",
    "https://user@shop.example",
    "HTTPS://SHOP.EXAMPLE",
  ]) {
    assert.equal(servedOrigin(origin), false, origin);
  }
});

const sender = (over: object = {}) =>
  ({
    id: "ext",
    frameId: 0,
    documentId: "D1",
    origin: "https://shop.example",
    url: "https://shop.example/cart",
    tab: { id: 7, incognito: false },
    ...over,
  }) as chrome.runtime.MessageSender;

test("the principal is the origin the browser reports for a top-level document", () => {
  assert.deepEqual(principalOf(sender()), { documentId: "D1", origin: "https://shop.example", private: false });
});

test("a document in private browsing is a private principal (BROWSER §3.3)", () => {
  assert.equal(principalOf(sender({ tab: { id: 7, incognito: true } }))?.private, true);
});

test("frames, opaque origins and senders the browser does not describe are not served", () => {
  assert.equal(principalOf(sender({ frameId: 3 })), undefined);
  assert.equal(principalOf(sender({ frameId: undefined })), undefined);
  assert.equal(principalOf(sender({ origin: "null" })), undefined);
  assert.equal(principalOf(sender({ origin: undefined })), undefined);
  assert.equal(principalOf(sender({ origin: "http://shop.example" })), undefined);
  assert.equal(principalOf(sender({ documentId: undefined })), undefined);
  assert.equal(principalOf(sender({ tab: undefined })), undefined);
  assert.equal(principalOf(undefined), undefined);
});

test("the url of the sender never stands in for its origin", () => {
  assert.equal(principalOf(sender({ origin: "null", url: "https://shop.example/" })), undefined);
  assert.equal(
    principalOf(sender({ origin: "https://shop.example", url: "https://bank.example/" }))?.origin,
    "https://shop.example",
  );
});
