// The messages inside the extension. The path from page to extension is not standardized (BROWSER §5.3).
import type { PwcErrorData } from "./errors.ts";

/** BROWSER §4.1. */
export type PwcProviderInfo = {
  uuid: string;
  provider_id: string;
  name: string;
  icon: string;
  protocol: "pwc-browser/1";
};

// Page interface and content script talk through window messages of their own document.
export const TO_EXTENSION = "pwc-bridge:to-extension";
export const TO_PAGE = "pwc-bridge:to-page";

/** From the page interface. `params` is JSON text; `uuid` names the Provider in this document. */
export type FromPage =
  | { channel: typeof TO_EXTENSION; type: "providers" }
  | { channel: typeof TO_EXTENSION; type: "request"; id: number; uuid: string; method: string; params: string };

export type Answer = { result: unknown } | { error: PwcErrorData };

/** To the page interface. */
export type ToPageBody =
  | { type: "providers"; providers: PwcProviderInfo[] }
  | ({ type: "response"; id: number | string } & Answer)
  | { type: "event"; uuid: string; event: unknown };
export type ToPage = { channel: typeof TO_PAGE } & ToPageBody;

// Content script and service worker: one message for the Providers, and a port named DOCUMENT for a document's
// session. `wallet` names a pairing; it never reaches the page.
export const DOCUMENT = "document";

export type FromDocument =
  | { type: "request"; id: number | string; wallet?: string; method?: string; params?: string; activation: boolean }
  | { type: "ping" };

export type ToDocument =
  | ({ type: "response"; id: number | string } & Answer)
  | { type: "event"; wallet: string; event: unknown };

// The extension's own page and the service worker: a port named UI.
export const UI = "ui";

export type UiState = {
  wallets: { id: string; name: string; providerId: string; unavailable: boolean }[];
  pairing:
    | { stage: "idle" }
    | { stage: "connecting" }
    | { stage: "waiting"; uri: string }
    | { stage: "comparing"; sas: string };
  notice?: { kind: "ok" | "error"; text: string };
};

export type FromUi =
  | { type: "start"; relays: string[] }
  | { type: "cancel" }
  | { type: "confirm"; matches: boolean }
  | { type: "unpair"; wallet: string }
  | { type: "ping" };

export type ToUi = { type: "state"; state: UiState };

/** How often a document or the extension's page writes to its port, which keeps the service worker running. */
export const PING_INTERVAL = 20_000;
