// The service worker: the REMOTE Client of bridge mode (BROWSER §7). The browser may stop it at any time; all
// that outlives it is in the store.
import { Invitation, resume, type Comparison, type Pairing, type PwcEvent } from "pwc-client-js";

import { principalOf } from "../shared/origin.ts";
import {
  DOCUMENT,
  UI,
  type FromDocument,
  type FromUi,
  type ToDocument,
  type ToUi,
  type UiState,
} from "../shared/protocol.ts";
import { Documents, type Sessions } from "./documents.ts";
import { offers, type Offer } from "./offers.ts";
import { perform, type Outcome } from "./requests.ts";
import { Store } from "./store.ts";

/** The name the wallet shows for this extension, marked as unverified (REMOTE §4.2). */
const NAME = "PWC Bridge";
const PROVIDERS = "bridge/providers";
const SESSIONS = "bridge/sessions";
const CANCELLED = "bridge/cancelled";
/** How long documents have to connect again after a restart before their sessions are closed. */
const GRACE = 10_000;
const TERMINAL = new Set(["completed", "rejected", "expired", "canceled", "failed"]);

type Bridge = { wallets: Map<string, Pairing>; documents: Documents };

const store = new Store();
/** The paired wallets: confirmed delegator pairings only (BROWSER §7.2). */
const wallets = new Map<string, Pairing>();
/** The wallets whose last request got no answer. */
const silent = new Set<string>();
/** The ports of the served documents, by documentId. */
const ports = new Map<string, chrome.runtime.Port>();
const pages = new Set<chrome.runtime.Port>();

let bridge: Promise<Bridge> | undefined;
let pairing: UiState["pairing"] = { stage: "idle" };
let invitation: Invitation | undefined;
let comparison: Comparison | undefined;
let notice: UiState["notice"];

function post(port: chrome.runtime.Port | undefined, message: ToDocument | ToUi) {
  try {
    port?.postMessage(message);
  } catch {
    // The port's document is gone.
  }
}

function code(e: unknown): unknown {
  return e instanceof Error ? (e as Error & { code?: unknown }).code : undefined;
}

// ---------------------------------------------------------------------------------------------------------
// Wallets

/** Connects to the relays of the pairings. Not before a document or the extension's page needs a wallet. */
function started(): Promise<Bridge> {
  return (bridge ??= start().catch((e) => {
    // The next request tries again.
    bridge = undefined;
    throw e;
  }));
}

async function start(): Promise<Bridge> {
  const { invitations, pairings } = await resume(store);
  for (const p of pairings) {
    if (p.delegator) {
      adopt(p);
    } else {
      p.close();
    }
  }
  const saved = (await store.read<Sessions>(SESSIONS)) ?? {};
  const documents = new Documents(wallets, saved, (sessions) => store.write(SESSIONS, sessions));
  setTimeout(() => void documents.reconcile().catch(() => undefined), GRACE);
  await offer();

  const cancelled = (await store.read<string[]>(CANCELLED)) ?? [];
  for (const i of invitations) {
    if (invitation || cancelled.includes(i.id)) {
      i.close();
    } else {
      follow(i);
    }
  }
  await store.write(
    CANCELLED,
    cancelled.filter((id) => invitations.some((i) => i.id === id)),
  );
  publish();
  return { wallets, documents };
}

function adopt(p: Pairing) {
  wallets.set(p.id, p);
  p.onDelegatedEvent((delegateId, event) => {
    void bridge?.then(({ documents }) => {
      const documentId = documents.documentOf(p.id, delegateId);
      post(documentId === undefined ? undefined : ports.get(documentId), { type: "event", wallet: p.id, event });
    }, () => undefined);
  });
  p.onEvent((event: PwcEvent) => {
    const payload = event.payload as { session_id?: unknown } | null;
    if (event.event_type === "session.expired" && payload?.session_id === p.sessionId) {
      void dropped(p.id).then(publish, () => undefined);
    }
  });
}

/** The pairing has ended, and the library has deleted its key. */
async function dropped(id: string) {
  wallets.delete(id);
  silent.delete(id);
  await offer();
  await (await bridge)?.documents.forget(id);
}

/** Saves what documents learn of the paired wallets, so that announcing them needs no connection. */
function offer(): Promise<void> {
  return store.write(PROVIDERS, offers(wallets.values()));
}

chrome.runtime.onMessage.addListener((message: unknown, sender, respond: (list: Offer[]) => void) => {
  if ((message as { type?: unknown } | null)?.type !== "providers") {
    return;
  }
  const list = principalOf(sender) ? store.read<Offer[]>(PROVIDERS) : Promise.resolve([]);
  list.then(
    (found) => respond(found ?? []),
    () => respond([]),
  );
  return true;
});

// ---------------------------------------------------------------------------------------------------------
// Documents

function served(port: chrome.runtime.Port) {
  const principal = principalOf(port.sender);
  const documentId = principal?.documentId;
  const mine = () => documentId !== undefined && ports.get(documentId) === port;
  const context = async () => {
    const b = await started();
    if (mine()) {
      b.documents.begin(documentId!);
    }
    return b;
  };
  if (documentId !== undefined) {
    ports.set(documentId, port);
    // A document that connects again after a restart goes on in its sessions and receives their events.
    void context().catch(() => undefined);
  }
  const awaiting = new Set<string>();
  port.onMessage.addListener((m: FromDocument) => {
    if (m?.type !== "request") {
      return;
    }
    void perform(context, principal, m).then((outcome) => {
      heard(m.wallet, outcome);
      post(port, { type: "response", id: m.id, ...outcome });
      if (principal) {
        refocus(port, awaiting, outcome);
      }
    });
  });
  port.onDisconnect.addListener(() => {
    if (mine()) {
      ports.delete(documentId!);
      void bridge?.then((b) => b.documents.end(documentId!)).catch(() => undefined);
    }
  });
}

/**
 * Brings the document's tab and window to the front when an Operation of it that waited for the User in the
 * wallet reaches a terminal state, so that the User returns from the wallet to the browser.
 */
function refocus(port: chrome.runtime.Port, awaiting: Set<string>, outcome: Outcome) {
  if (!("result" in outcome) || typeof outcome.result !== "object" || outcome.result === null) {
    return;
  }
  const { operation_id: id, state } = outcome.result as { operation_id?: unknown; state?: unknown };
  if (typeof id !== "string" || typeof state !== "string") {
    return;
  }
  if (state.startsWith("awaiting_")) {
    awaiting.add(id);
  } else if (TERMINAL.has(state) && awaiting.delete(id)) {
    const tab = port.sender!.tab!;
    void chrome.tabs
      .update(tab.id!, { active: true })
      .then(() => chrome.windows.update(tab.windowId, { focused: true }))
      .catch(() => undefined);
  }
}

/** Notes whether the wallet answered, to tell the User to open it (BROWSER §7.5). */
function heard(wallet: unknown, outcome: Outcome) {
  if (typeof wallet !== "string" || !wallets.has(wallet)) {
    return;
  }
  const was = silent.has(wallet);
  if ("error" in outcome && outcome.error.code === "PROVIDER_UNAVAILABLE") {
    silent.add(wallet);
  } else {
    silent.delete(wallet);
  }
  if (was !== silent.has(wallet)) {
    publish();
  }
}

// ---------------------------------------------------------------------------------------------------------
// The extension's own page: the only place where a pairing starts or ends (BROWSER §7.2)

function state(): UiState {
  return {
    wallets: offers(wallets.values()).map((o) => ({
      id: o.wallet,
      name: o.name,
      providerId: o.provider_id,
      unavailable: silent.has(o.wallet),
    })),
    pairing,
    ...(notice ? { notice } : {}),
  };
}

function publish() {
  for (const page of pages) {
    post(page, { type: "state", state: state() });
  }
  void chrome.action.setBadgeText({ text: silent.size > 0 ? "!" : "" });
  void chrome.action.setBadgeBackgroundColor({ color: "#b3261e" });
  void chrome.action.setTitle({ title: silent.size > 0 ? `${NAME}: open your wallet` : NAME });
}

function follow(i: Invitation) {
  invitation = i;
  pairing = { stage: "waiting", uri: i.uri };
  i.answer().then(
    (c) => {
      if (invitation === i) {
        comparison = c;
        pairing = { stage: "comparing", sas: c.sas };
        publish();
      }
    },
    (e) => {
      if (invitation === i) {
        invitation = undefined;
        pairing = { stage: "idle" };
        notice = { kind: "error", text: refusal(e) };
        publish();
      }
    },
  );
}

function refusal(e: unknown): string {
  switch (code(e)) {
    case "USER_REJECTED":
      return "The wallet refused the pairing.";
    case "not_delegator":
      return "The wallet does not accept extensions that act for websites. Allow browser extensions in the wallet's PWC settings, then pair again.";
    case "timeout":
      return "The wallet did not answer within 10 minutes.";
    case "PROVIDER_UNAVAILABLE":
      return "No relay could be reached. Open the wallet, check that PWC and browser extensions are enabled there, and that the port is the wallet's.";
    case "invalid_relay":
      return (e as Error).message;
    default:
      return "The pairing failed.";
  }
}

async function begin(relays: unknown) {
  if (pairing.stage !== "idle") {
    return;
  }
  pairing = { stage: "connecting" };
  notice = undefined;
  publish();
  try {
    follow(await Invitation.start(store, { name: NAME, relays: relays as string[], delegator: true }));
  } catch (e) {
    pairing = { stage: "idle" };
    notice = { kind: "error", text: refusal(e) };
  }
  publish();
}

/** The invitation is no longer shown. The library keeps it until it expires; `start` closes it until then. */
async function cancel() {
  const i = invitation;
  if (pairing.stage !== "waiting" || !i) {
    return;
  }
  invitation = undefined;
  pairing = { stage: "idle" };
  i.close();
  await store.write(CANCELLED, [...((await store.read<string[]>(CANCELLED)) ?? []), i.id]);
  publish();
}

/** The User's answer to "does the wallet show the same code?" (REMOTE §4.4). */
async function confirm(matches: unknown) {
  const c = comparison;
  if (pairing.stage !== "comparing" || !c) {
    return;
  }
  comparison = undefined;
  invitation = undefined;
  pairing = { stage: "idle" };
  try {
    const p = await c.confirm(matches === true);
    adopt(p);
    await offer();
    notice = { kind: "ok", text: `Paired with ${p.provider.name}. Websites can now ask to use it.` };
  } catch (e) {
    notice = {
      kind: "error",
      text:
        code(e) === "sas_mismatch"
          ? `The codes differ, so the pairing was discarded. Also remove “${NAME}” from the paired applications in the wallet.`
          : "The pairing could not be saved.",
    };
  }
  publish();
}

async function unpair(id: unknown) {
  const p = typeof id === "string" ? wallets.get(id) : undefined;
  if (!p) {
    return;
  }
  notice = undefined;
  publish();
  try {
    await p.unpair();
    await dropped(p.id);
    notice = { kind: "ok", text: `${p.provider.name} is no longer paired.` };
  } catch {
    silent.add(p.id);
    notice = {
      kind: "error",
      text: `${p.provider.name} did not answer, so it is still paired. Open the wallet and try again.`,
    };
  }
  publish();
}

function opened(page: chrome.runtime.Port) {
  // Content scripts carry the origin of their web page; only the extension's own pages carry this one.
  if (page.sender?.origin !== location.origin) {
    page.disconnect();
    return;
  }
  pages.add(page);
  page.onDisconnect.addListener(() => pages.delete(page));
  page.onMessage.addListener((m: FromUi) => {
    void started()
      .then(() => {
        switch (m?.type) {
          case "start":
            return begin(m.relays);
          case "cancel":
            return cancel();
          case "confirm":
            return confirm(m.matches);
          case "unpair":
            return unpair(m.wallet);
        }
      })
      .catch(() => undefined);
  });
  void started().then(
    () => post(page, { type: "state", state: state() }),
    () => undefined,
  );
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === DOCUMENT) {
    served(port);
  } else if (port.name === UI) {
    opened(port);
  }
});

chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL("ui.html") });
});
