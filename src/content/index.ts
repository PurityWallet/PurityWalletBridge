// The content script: carries messages between the page interface of its own document and the service worker.
// It decides nothing about authorization; the service worker takes the origin from the browser (BROWSER §5.3).
import { ICON } from "../shared/icon.ts";
import {
  DOCUMENT,
  PING_INTERVAL,
  TO_EXTENSION,
  TO_PAGE,
  type Answer,
  type FromDocument,
  type ToDocument,
  type ToPageBody,
} from "../shared/protocol.ts";
import type { Offer } from "../background/offers.ts";

type Id = number | string;

/** The Providers of this document: each paired wallet under a UUID that is new for the document. */
const uuids = new Map<string, string>();
const wallets = new Map<string, string>();
/** Requests the service worker has not answered. */
const waiting = new Set<Id>();
let port: chrome.runtime.Port | undefined;
let pinging = false;

function toPage(message: ToPageBody) {
  window.postMessage({ channel: TO_PAGE, ...message }, window.origin === "null" ? "*" : window.origin);
}

function respond(id: Id, answer: Answer) {
  toPage({ type: "response", id, ...answer });
}

function unreachable(id: Id) {
  respond(id, {
    error: { code: "PROVIDER_UNAVAILABLE", message: "The extension cannot be reached. Reload the page.", retryable: true },
  });
}

/** The port of this document's session. Throws once the extension was reloaded or removed. */
function connect(): chrome.runtime.Port {
  if (port) {
    return port;
  }
  const opened = chrome.runtime.connect({ name: DOCUMENT });
  port = opened;
  opened.onMessage.addListener((m: ToDocument) => {
    if (m.type === "response") {
      waiting.delete(m.id);
      toPage(m);
    } else if (m.type === "event") {
      const uuid = uuids.get(m.wallet);
      if (uuid) {
        toPage({ type: "event", uuid, event: m.event });
      }
    }
  });
  opened.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    port = undefined;
    for (const id of waiting) {
      unreachable(id);
    }
    waiting.clear();
    // The browser stopped the service worker. Connecting again starts it, and it finds this document's sessions.
    setTimeout(() => {
      try {
        connect();
      } catch {
        // The extension is gone.
      }
    }, 1_000);
  });
  if (!pinging) {
    pinging = true;
    setInterval(() => {
      try {
        port?.postMessage({ type: "ping" } satisfies FromDocument);
      } catch {
        // Disconnected; onDisconnect connects again.
      }
    }, PING_INTERVAL);
  }
  return opened;
}

async function providers() {
  let list: Offer[] = [];
  if (window.isSecureContext) {
    try {
      list = (await chrome.runtime.sendMessage({ type: "providers" })) ?? [];
    } catch {
      // The extension is gone: no Provider.
    }
  }
  toPage({
    type: "providers",
    providers: list.map(({ wallet, provider_id, name }) => {
      const uuid = uuids.get(wallet) ?? crypto.randomUUID();
      uuids.set(wallet, uuid);
      wallets.set(uuid, wallet);
      return { uuid, provider_id, name, icon: ICON, protocol: "pwc-browser/1" as const };
    }),
  });
}

function request(m: Record<string, unknown>) {
  const id = m.id as Id;
  if (!window.isSecureContext) {
    respond(id, { error: { code: "UNAUTHENTICATED", message: "Only documents in a secure context can use a wallet." } });
    return;
  }
  try {
    connect().postMessage({
      type: "request",
      id,
      wallet: typeof m.uuid === "string" ? wallets.get(m.uuid) : undefined,
      method: typeof m.method === "string" ? m.method : undefined,
      params: typeof m.params === "string" ? m.params : undefined,
      activation: navigator.userActivation.isActive,
    } satisfies FromDocument);
    waiting.add(id);
  } catch {
    unreachable(id);
  }
}

window.addEventListener("message", (e) => {
  const m = e.data as Record<string, unknown> | null;
  // Only messages of this document itself: a frame or another window has another source.
  if (e.source !== window || typeof m !== "object" || m === null || m.channel !== TO_EXTENSION) {
    return;
  }
  if (m.type === "providers") {
    void providers();
  } else if (m.type === "request" && (typeof m.id === "number" || typeof m.id === "string")) {
    request(m);
  }
});
