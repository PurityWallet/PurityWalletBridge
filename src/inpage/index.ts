// The page interface (BROWSER §4), in the page's own JavaScript environment. It holds no secret and no
// authority: it announces the Providers the extension offers and passes requests to the content script.
import { pwcError, type PwcErrorObject } from "../shared/errors.ts";
import { jsonText } from "../shared/json.ts";
import { TO_EXTENSION, TO_PAGE, type FromPage, type PwcProviderInfo, type ToPage } from "../shared/protocol.ts";

type Request = { resolve(result: unknown): void; reject(error: PwcErrorObject): void };
type Offered = { detail: Readonly<{ info: PwcProviderInfo; provider: object }>; events: EventTarget };

const offered = new Map<string, Offered>();
const requests = new Map<number, Request>();
let lastId = 0;

const origin = window.origin === "null" ? "*" : window.origin;

function send(message: FromPage) {
  window.postMessage(message, origin);
}

function request(uuid: string, args: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const { method, params = {} } = (typeof args === "object" && args !== null ? args : {}) as Record<string, unknown>;
    if (typeof method !== "string") {
      reject(pwcError({ code: "INVALID_ARGUMENT", message: "request() takes { method, params } with a method name." }));
      return;
    }
    let text: string;
    try {
      text = jsonText(params);
    } catch (e) {
      reject(pwcError({ code: "INVALID_ARGUMENT", message: (e as Error).message }));
      return;
    }
    const id = ++lastId;
    requests.set(id, { resolve, reject });
    send({ channel: TO_EXTENSION, type: "request", id, uuid, method, params: text });
  });
}

function offer(info: PwcProviderInfo): Offered {
  const events = new EventTarget();
  const provider = Object.freeze({
    request: (args: unknown) => request(info.uuid, args),
    addEventListener: (type: string, listener: EventListener) => events.addEventListener(type, listener),
    removeEventListener: (type: string, listener: EventListener) => events.removeEventListener(type, listener),
  });
  return { detail: Object.freeze({ info: Object.freeze(info), provider }), events };
}

window.addEventListener("message", (e) => {
  const m = e.data as ToPage | null;
  if (e.source !== window || typeof m !== "object" || m === null || m.channel !== TO_PAGE) {
    return;
  }
  if (m.type === "providers") {
    const uuids = new Set(m.providers.map((info) => info.uuid));
    for (const uuid of offered.keys()) {
      if (!uuids.has(uuid)) {
        offered.delete(uuid);
      }
    }
    for (const info of m.providers) {
      const o = offered.get(info.uuid) ?? offer(info);
      offered.set(info.uuid, o);
      window.dispatchEvent(new CustomEvent("pwc:announceProvider", { detail: o.detail }));
    }
  } else if (m.type === "response") {
    const pending = requests.get(m.id as number);
    requests.delete(m.id as number);
    if ("error" in m) {
      pending?.reject(pwcError(m.error));
    } else {
      pending?.resolve(m.result);
    }
  } else if (m.type === "event") {
    offered.get(m.uuid)?.events.dispatchEvent(new CustomEvent("pwcevent", { detail: m.event }));
  }
});

// On document start, and whenever a page asks (BROWSER §4.1).
window.addEventListener("pwc:requestProvider", () => send({ channel: TO_EXTENSION, type: "providers" }));
send({ channel: TO_EXTENSION, type: "providers" });
