// The params of a request as JSON (BROWSER §4.2).

function plain(value: unknown, ancestors: object[]): unknown {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError("params contain a number that JSON cannot represent");
    }
    return value;
  }
  if (typeof value !== "object") {
    throw new TypeError(`params contain a value of type ${typeof value}`);
  }
  if (ancestors.includes(value)) {
    throw new TypeError("params contain a cycle");
  }
  const within = [...ancestors, value];
  if (Array.isArray(value)) {
    return Array.from(value, (item) => plain(item, within));
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== null && prototype !== Object.prototype) {
    throw new TypeError("params contain an object that is not a plain object");
  }
  const copy: Record<string, unknown> = {};
  for (const [key, member] of Object.entries(value)) {
    if (member !== undefined) {
      copy[key] = plain(member, within);
    }
  }
  return copy;
}

/** The JSON text of `params`, which must be an object; throws a TypeError for what JSON cannot represent. */
export function jsonText(params: unknown): string {
  if (typeof params !== "object" || params === null || Array.isArray(params)) {
    throw new TypeError("params must be an object");
  }
  return JSON.stringify(plain(params, []));
}

/** The object of a JSON text; undefined if `text` is not the JSON text of an object. */
export function jsonObject(text: unknown): Record<string, unknown> | undefined {
  if (typeof text !== "string") {
    return undefined;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
