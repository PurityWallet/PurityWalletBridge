// The extension's own page: the paired wallets, and the only place where a pairing starts (BROWSER §7.2).
import qrcode from "qrcode-generator";

import { PING_INTERVAL, UI, type FromUi, type ToUi, type UiState } from "../shared/protocol.ts";
import { DEFAULT_LOOPBACK_PORT, DEFAULT_PUBLIC_RELAY, loopbackRelay } from "../shared/relays.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let port: chrome.runtime.Port;
/** The wallets whose unpairing waits for the wallet's answer. */
const unpairing = new Set<string>();

function send(message: FromUi) {
  port.postMessage(message);
}

function connect() {
  port = chrome.runtime.connect({ name: UI });
  port.onMessage.addListener((m: ToUi) => {
    // A notice is the outcome of what the User asked for last, an unpairing included.
    if (m.state.notice) {
      unpairing.clear();
    }
    render(m.state);
  });
  // The browser stopped the service worker: connecting again starts it.
  port.onDisconnect.addListener(() => setTimeout(connect, 1_000));
}

function note(kind: "ok" | "error", text: string) {
  const notice = $("notice");
  notice.hidden = false;
  notice.className = kind;
  notice.textContent = text;
}

/** The pairing link as a QR code, for a wallet on another device. */
function draw(uri: string) {
  const qr = qrcode(0, "M");
  qr.addData(uri);
  qr.make();
  const size = qr.getModuleCount();
  const quiet = 4;
  const scale = 4;
  const canvas = $<HTMLCanvasElement>("qr");
  canvas.width = canvas.height = (size + 2 * quiet) * scale;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (qr.isDark(row, column)) {
        context.fillRect((column + quiet) * scale, (row + quiet) * scale, scale, scale);
      }
    }
  }
}

function render(state: UiState) {
  const list = $("wallets");
  list.replaceChildren(
    ...state.wallets.map((w) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = w.name;
      const id = document.createElement("span");
      id.className = "id";
      id.textContent = w.providerId;
      name.append(id);
      if (w.unavailable) {
        const warning = document.createElement("span");
        warning.className = "warning";
        warning.textContent = "This wallet did not answer. Open the wallet, then try again on the website.";
        name.append(warning);
      }
      const unpair = document.createElement("button");
      unpair.type = "button";
      unpair.textContent = unpairing.has(w.id) ? "Unpairing…" : "Unpair";
      unpair.disabled = unpairing.has(w.id);
      unpair.addEventListener("click", () => {
        unpairing.add(w.id);
        send({ type: "unpair", wallet: w.id });
        render(state);
      });
      item.append(name, unpair);
      return item;
    }),
  );
  $("none").hidden = state.wallets.length > 0;

  for (const stage of ["idle", "connecting", "waiting", "comparing"]) {
    $(stage).hidden = state.pairing.stage !== stage;
  }
  if (state.pairing.stage === "waiting" && $<HTMLInputElement>("uri").value !== state.pairing.uri) {
    $<HTMLInputElement>("uri").value = state.pairing.uri;
    draw(state.pairing.uri);
  }
  if (state.pairing.stage === "comparing") {
    const { sas } = state.pairing;
    $("sas").textContent = `${sas.slice(0, 3)} ${sas.slice(3)}`;
  }
  if (state.notice) {
    note(state.notice.kind, state.notice.text);
  } else {
    $("notice").hidden = true;
  }
}

$<HTMLInputElement>("port").value = DEFAULT_LOOPBACK_PORT;
$<HTMLTextAreaElement>("relays").value = DEFAULT_PUBLIC_RELAY;
// iOS suspends a wallet app that is not in front, so on iPhone and iPad only a wallet on another device
// answers: the loopback relay is offered, but not chosen. Safari reports both as "ios".
void chrome.runtime.getPlatformInfo().then(({ os }) => {
  if ((os as string) === "ios") {
    document.body.classList.add("handheld");
    $<HTMLInputElement>("loopback").checked = false;
  }
});

$("idle").addEventListener("submit", (e) => {
  e.preventDefault();
  const relays = $<HTMLTextAreaElement>("relays")
    .value.split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  try {
    if ($<HTMLInputElement>("loopback").checked) {
      relays.unshift(loopbackRelay($<HTMLInputElement>("port").value));
    }
  } catch (error) {
    note("error", (error as Error).message);
    return;
  }
  if (relays.length === 0) {
    note("error", "Choose the loopback relay, or enter a public relay.");
    return;
  }
  send({ type: "start", relays });
});

$("copy").addEventListener("click", () => {
  void navigator.clipboard.writeText($<HTMLInputElement>("uri").value).then(() => {
    $("copy").textContent = "Copied";
    setTimeout(() => ($("copy").textContent = "Copy link"), 2_000);
  });
});
$("cancel").addEventListener("click", () => send({ type: "cancel" }));
$("same").addEventListener("click", () => send({ type: "confirm", matches: true }));
$("differs").addEventListener("click", () => send({ type: "confirm", matches: false }));

connect();
setInterval(() => {
  try {
    send({ type: "ping" });
  } catch {
    // Disconnected; onDisconnect connects again.
  }
}, PING_INTERVAL);
