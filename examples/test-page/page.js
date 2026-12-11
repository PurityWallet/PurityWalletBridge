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

let draft; // the transaction in progress: its account, recipient, amount and each step's result
let problem; // why the last step did not complete

function showDraft() {
  const lines = [];
  if (draft) {
    const { account: a, to, amount, created, signed, txid } = draft;
    lines.push(
      `Network: ${created.network}`,
      `To: ${to}`,
      `Amount: ${amount} sat`,
      `Fee: ${created.fee_sats} sat (vsize ${created.vsize})`,
      `Change outputs: ${created.change_output_indexes.join(", ") || "none"}`,
      `Reserved until: ${created.reserved_until ?? "not reserved"}`,
      `Account: ${a.display_name}`,
    );
    if (signed) lines.push(`Signing: ${signed.signing_status} (inputs ${signed.signed_input_indexes.join(", ")})`);
    if (txid) lines.push(`Broadcast: ${txid}`);
  }
  if (problem) lines.push(problem);
  $("tx").textContent = lines.join("\n") || "No transaction yet.";
  $("sign-psbt").disabled = !draft || Boolean(draft.txid);
  $("broadcast").disabled = !draft?.signed || Boolean(draft.txid);
  $("release").disabled = !draft?.created.reservation_id || Boolean(draft.txid);
}

const described = (error) => (error ? ` - ${error.code ?? error.name}: ${error.message}` : "");

/** Runs one step; returns the result of its completed Operation, or shows in the box why it did not complete. */
async function step(name, run) {
  problem = undefined;
  try {
    const op = await run();
    if (op.state === "completed") {
      return op.result;
    }
    problem = `${name} ${op.state}${described(op.error)}`;
  } catch (e) {
    problem = `${name} failed${described(e)}`;
  } finally {
    showDraft();
  }
}

$("use-own-address").addEventListener(
  "click",
  quietly(async () => {
    $("to").value = await receiveAddress();
  }),
);

$("create").addEventListener("click", async () => {
  draft = undefined;
  const to = $("to").value.trim();
  const amount = $("amount").value.trim();
  const rate = $("fee-rate").value.trim();
  let a;
  const created = await step("Create", async () => {
    a = selected();
    return finished(
      await call("psbt.create", {
        account_id: a.account_id,
        outputs: [{ address: to, amount_sats: amount }],
        fee_policy: rate ? { type: "rate", sat_per_kvb: rate } : { type: "wallet_estimate", target_blocks: 6 },
        idempotency_key: crypto.randomUUID(),
      }),
    );
  });
  if (created) {
    draft = { account: a, to, amount, created };
    showDraft();
  }
});

$("sign-psbt").addEventListener("click", async () => {
  // Called at once, within the click's user activation, without which the extension refuses psbt.sign (BROWSER §5.2).
  const signed = await step("Sign", async () =>
    finished(
      await call("psbt.sign", {
        account_id: draft.account.account_id,
        psbt: draft.created.psbt,
        idempotency_key: crypto.randomUUID(),
      }),
    ),
  );
  if (signed) {
    draft.signed = signed;
    showDraft();
  }
});

/** Ends the broadcast step without broadcasting, saying why. */
function notBroadcast(reason) {
  log("Not broadcast", reason);
  return { state: "not broadcast", error: { name: "Not broadcast", message: reason } };
}

$("broadcast").addEventListener("click", async () => {
  const broadcast = await step("Broadcast", async () => {
    const final = await call("psbt.finalize", { psbt: draft.signed.psbt });
    if (!final.complete) {
      return notBroadcast("the transaction lacks signatures");
    }
    const { network, fee_sats } = draft.created;
    if (!confirm(`Broadcast on ${network}: ${draft.amount} sat to ${draft.to}, fee ${fee_sats} sat?\n\ntxid ${final.txid}`)) {
      return notBroadcast("declined on the page");
    }
    return finished(
      await call("transaction.broadcast", {
        account_id: draft.account.account_id,
        raw_transaction: final.raw_transaction,
        idempotency_key: crypto.randomUUID(),
      }),
    );
  });
  if (broadcast) {
    draft.txid = broadcast.txid;
    showDraft();
  }
});

$("release").addEventListener("click", async () => {
  await step("Release", async () => ({
    state: "completed",
    result: await call("psbt.releaseReservation", {
      account_id: draft.account.account_id,
      reservation_id: draft.created.reservation_id,
      idempotency_key: crypto.randomUUID(),
    }),
  }));
});

window.dispatchEvent(new Event("pwc:requestProvider"));
