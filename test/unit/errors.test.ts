import { test } from "node:test";
import assert from "node:assert/strict";

import { ClientError, PwcError, RpcError } from "pwc-client-js";
import { errorData, pwcError } from "../../src/shared/errors.ts";

test("the error a page receives is an Error named PwcError with the Core members (BROWSER §4.2, B-09)", () => {
  const e = pwcError({ code: "PERMISSION_REQUIRED", message: "No grant", details: { scope: "wallets:read" }, retryable: false });
  assert.ok(e instanceof Error);
  assert.equal(e.name, "PwcError");
  assert.equal(e.message, "No grant");
  assert.deepEqual(
    { code: e.code, details: e.details, retryable: e.retryable },
    { code: "PERMISSION_REQUIRED", details: { scope: "wallets:read" }, retryable: false },
  );
});

test("members the wallet did not send are absent", () => {
  const e = pwcError({ code: "USER_REJECTED", message: "No" });
  assert.equal("details" in e, false);
  assert.equal("retryable" in e, false);
});

test("an error of the wallet or of the library keeps its code, message, details and retryable", () => {
  assert.deepEqual(errorData(new PwcError("RATE_LIMITED", "Slow down", { after: 3 }, true)), {
    code: "RATE_LIMITED",
    message: "Slow down",
    details: { after: 3 },
    retryable: true,
  });
  assert.deepEqual(errorData(new PwcError("USER_REJECTED", "No")), { code: "USER_REJECTED", message: "No" });
  assert.deepEqual(errorData(pwcError({ code: "UNAUTHENTICATED", message: "Not served" })), {
    code: "UNAUTHENTICATED",
    message: "Not served",
  });
});

test("a pairing that has ended is an unavailable Provider", () => {
  const data = errorData(new ClientError("closed", "The pairing has ended."));
  assert.equal(data.code, "PROVIDER_UNAVAILABLE");
  assert.equal(data.retryable, true);
});

test("any other failure is INTERNAL_ERROR, without its text", () => {
  for (const e of [
    new RpcError(-32600, "Invalid Request: secret"),
    new ClientError("invalid_response", "secret"),
    new Error("secret"),
    "secret",
    undefined,
  ]) {
    const data = errorData(e);
    assert.equal(data.code, "INTERNAL_ERROR");
    assert.doesNotMatch(data.message, /secret/);
  }
});
