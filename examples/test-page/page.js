// A web page as a PWC Client (PWC-TRANSPORT-BROWSER §4, PWC-CLIENT-GUIDE §5.1).
const $ = (id) => document.getElementById(id);
const TERMINAL = ["completed", "rejected", "expired", "canceled", "failed"];

const providers = new Map(); // uuid to { info, provider }
let chosen; // the Provider the User picked
let account; // the selected AccountSummary
let address; // its receive address, once asked for

function log(title, value) {
  $("log").textContent = `${new Date().toLocaleTimeString()}  ${title}\n${JSON.stringify(value, null, 2)}\n\n${$("log").textContent}`;
}

function onEvent(e) {
  $("events").textContent = `${JSON.stringify(e.detail)}\n${$("events").textContent}`;
}

function choose(detail) {
  chosen?.provider.removeEventListener("pwcevent", onEvent);
  chosen = detail;
  chosen.provider.addEventListener("pwcevent", onEvent);
}

function showProviders() {
  $("providers").replaceChildren(
    ...[...providers.values()].map((detail) => {
      const row = document.createElement("label");
      row.className = "provider";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "provider";
      radio.checked = detail === chosen;
      radio.addEventListener("change", () => choose(detail));
      const icon = document.createElement("img"); // only through an img element: an SVG can contain script
      icon.src = detail.info.icon;
      icon.alt = "";
      const text = document.createElement("span");
      text.textContent = `${detail.info.name} (${detail.info.provider_id}, ${detail.info.uuid})`;
      row.append(radio, icon, text);
      return row;
    }),
  );
}

window.addEventListener("pwc:announceProvider", (e) => {
  providers.set(e.detail.info.uuid, e.detail);
  if (!chosen) {
    choose(e.detail);
  }
  showProviders();
});

/** One request to the chosen Provider, with its outcome in the log. */
async function call(method, params = {}) {
  if (!chosen) {
    log(method, "Find a Provider first.");
    throw new Error("no Provider");
  }
  try {
    const result = await chosen.provider.request({ method, params });
    log(method, result);
    return result;
  } catch (e) {
    log(`${method} failed`, { name: e.name, code: e.code, message: e.message, details: e.details, retryable: e.retryable });
    throw e;
  }
}

/** Polls an Operation once a second until it is terminal (PWC-CLIENT-GUIDE §3). */
async function finished(operation) {
  let op = operation;
  while (!TERMINAL.includes(op.state)) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    op = await call("operation.get", { operation_id: op.operation_id });
  }
  return op;
}

const quietly = (action) => () => action().catch(() => undefined);

$("discover").addEventListener("click", () => {
  providers.clear();
  showProviders();
  window.dispatchEvent(new Event("pwc:requestProvider"));
});

$("request-permissions").addEventListener(
  "click",
  quietly(async () => {
    const scopes = [...$("scopes").querySelectorAll("input:checked")].map((box) => box.value);
    await finished(await call("session.requestPermissions", { scopes, idempotency_key: crypto.randomUUID() }));
  }),
);

$("get-permissions").addEventListener("click", quietly(() => call("session.getPermissions")));

$("list").addEventListener(
  "click",
  quietly(async () => {
    const { wallets } = await call("wallet.list");
    const rows = [];
    for (const wallet of wallets) {
      const { accounts } = await call("account.list", { wallet_id: wallet.wallet_id });
      for (const a of accounts) {
        const row = document.createElement("label");
        row.className = "provider";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "account";
        radio.addEventListener("change", () => {
          account = a;
          address = undefined;
        });
        const text = document.createElement("span");
        text.textContent = `${wallet.display_name} / ${a.display_name} (${a.network}, ${a.script_types.join(", ")}${a.can_sign ? "" : ", cannot sign"})`;
        row.append(radio, text);
        rows.push(row);
      }
    }
    account = undefined;
    $("accounts").replaceChildren(...rows);
  }),
);

function selected() {
  if (!account) {
    log("account", "List the accounts and select one first.");
    throw new Error("no account");
  }
  return account;
}

$("balance").addEventListener("click", quietly(() => call("account.getBalance", { account_id: selected().account_id })));

async function receiveAddress() {
  address = (await call("address.getReceiveAddress", { account_id: selected().account_id })).address;
  return address;
}

$("address").addEventListener("click", quietly(receiveAddress));

$("sign").addEventListener(
  "click",
  quietly(async () => {
    const a = selected();
    // Still within the click's user activation, without which the extension may refuse message.sign (BROWSER §5.2).
    const signing = call("message.sign", {
      account_id: a.account_id,
      address: address ?? (await receiveAddress()),
      message: $("message").value,
      format: a.script_types.includes("p2pkh") ? "legacy" : "bip322-simple",
      idempotency_key: crypto.randomUUID(),
    });
    await finished(await signing);
  }),
);

window.dispatchEvent(new Event("pwc:requestProvider"));
