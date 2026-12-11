import { test } from "node:test";
import assert from "node:assert/strict";

import { jsonObject, jsonText } from "../../src/shared/json.ts";

test("params that are JSON become their JSON text", () => {
  const params = { scopes: ["wallets:read"], limit: 2, nested: { ok: true, none: null }, text: "é" };
  assert.deepEqual(JSON.parse(jsonText(params)), params);
  assert.equal(jsonText({}), "{}");
  assert.equal(jsonText(Object.create(null)), "{}");
});

test("a member that is undefined is left out, as an absent one", () => {
  assert.equal(jsonText({ cursor: undefined, page_size: 5 }), '{"page_size":5}');
});

test("what JSON cannot represent is refused (BROWSER §4.2, B-08)", () => {
  const cyclic: Record<string, unknown> = { a: {} };
  (cyclic.a as Record<string, unknown>).back = cyclic;
  class Thing {
    x = 1;
  }
  for (const [name, value] of Object.entries({
    function: { f() {} },
    "nested function": { a: [{ f: () => 1 }] },
    cyclic,
    symbol: { s: Symbol("s") },
    bigint: { n: 1n },
    NaN: { n: NaN },
    Infinity: { n: Infinity },
    date: { d: new Date(0) },
    map: { m: new Map() },
    "class instance": { t: new Thing() },
    "undefined in a list": { l: [1, undefined] },
    "hole in a list": { l: [1, , 3] },
    "a list": [1, 2],
    null: null,
    "a string": "text",
    "a number": 1,
  })) {
    assert.throws(() => jsonText(value), TypeError, name);
  }
});

test("the same object twice, without a cycle, is JSON", () => {
  const shared = { n: 1 };
  assert.equal(jsonText({ a: shared, b: shared }), '{"a":{"n":1},"b":{"n":1}}');
});

test("a toJSON method is not called", () => {
  assert.throws(() => jsonText({ a: { toJSON: () => "x" } }), TypeError);
});

test("only the JSON text of an object is accepted as params", () => {
  assert.deepEqual(jsonObject('{"a":[1]}'), { a: [1] });
  for (const text of ["[1]", "null", '"s"', "1", "{", "", undefined, { a: 1 }, 5]) {
    assert.equal(jsonObject(text), undefined, String(text));
  }
});
