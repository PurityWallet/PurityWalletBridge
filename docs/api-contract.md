# API contract

## 1. Page interface (for web pages; normative source: PWC-TRANSPORT-BROWSER v0.2.0 §4)

### 1.1 Discovery

```typescript
type PwcProviderInfo = {
  uuid: string;            // Random UUID, one per document per wallet
  provider_id: string;     // provider_id from the wallet's remote.paired
  name: string;            // Name from the wallet's remote.paired; on duplicates, later pairings get " (2)", " (3)"…
  icon: string;            // data: URI (SVG), the extension's icon
  protocol: "pwc-browser/1";
};
type PwcProviderDetail = { info: PwcProviderInfo; provider: PwcProvider };
```

- The page dispatches `new Event("pwc:requestProvider")`; at document start and after each observed occurrence of that event, the extension dispatches `CustomEvent("pwc:announceProvider", { detail })` for each paired wallet, with `detail`, `info` and `provider` all passed through `Object.freeze`.
- Within one document, each announcement for the same wallet is the same `detail` object.
- No global variables are defined.

### 1.2 `PwcProvider`

```typescript
interface PwcProvider {
  request(args: { method: string; params?: object }): Promise<object>;
  addEventListener(type: "pwcevent", listener: (e: CustomEvent<PwcEvent>) => void): void;
  removeEventListener(type: "pwcevent", listener: (e: CustomEvent<PwcEvent>) => void): void;
}
```

- `params` defaults to `{}`. It must be a plain object whose members are values JSON can represent; members whose value is `undefined` are treated as absent. Functions, circular references, `Symbol`, `BigInt`, non-finite numbers, non-plain objects (`Date`, `Map`, class instances) and `undefined` inside arrays all fail with `INVALID_ARGUMENT`. `toJSON` is not called.
- On success, the result is the wallet's Core result as a new JSON-derived object.
- On failure, it rejects with an `Error`: `name === "PwcError"`, with `code`, `message`, and `details` and `retryable` when the wallet supplies them.
- Error codes produced by the extension itself: `INVALID_ARGUMENT`, `UNAUTHENTICATED`, `POLICY_VIOLATION`, `PROVIDER_UNAVAILABLE` (`retryable: true`), `INTERNAL_ERROR`. Meanings are in section 2.2 of `docs/requirements/product-spec.md`.
- Methods that must be called during user activation: `session.requestPermissions`, `psbt.sign`, `message.sign`.

## 2. Internal extension messages (non-normative, `src/shared/protocol.ts`)

### 2.1 Page interface ↔ content script (`window.postMessage`, this document only)

```typescript
// Page → content script, channel: "pwc-bridge:to-extension"
{ type: "providers" }
{ type: "request"; id: number; uuid: string; method: string; params: string /* JSON text */ }

// Content script → page, channel: "pwc-bridge:to-page"
{ type: "providers"; providers: PwcProviderInfo[] }
{ type: "response"; id: number; result: unknown } | { type: "response"; id: number; error: PwcErrorData }
{ type: "event"; uuid: string; event: PwcEvent }
```

Both sides accept only messages with `event.source === window`.

### 2.2 Content script ↔ service worker

```typescript
// One-off message
chrome.runtime.sendMessage({ type: "providers" }) → { wallet: string; provider_id: string; name: string }[]

// Port, name: "document"
→ { type: "request"; id; wallet?: string; method?: string; params?: string; activation: boolean }
→ { type: "ping" }
← { type: "response"; id; result } | { type: "response"; id; error }
← { type: "event"; wallet: string; event: PwcEvent }
```

`wallet` is the pairing identifier (transport public key), used only between the content script and the background, never given to the page. The background reads no origin- or frame-related field from messages.

### 2.3 Extension page ↔ service worker (Port, name: "ui")

```typescript
→ { type: "start"; relays: string[] } | { type: "cancel" } | { type: "confirm"; matches: boolean }
→ { type: "unpair"; wallet: string } | { type: "ping" }
← { type: "state"; state: UiState }

type UiState = {
  wallets: { id: string; name: string; providerId: string; unavailable: boolean }[];
  pairing: { stage: "idle" } | { stage: "connecting" } | { stage: "waiting"; uri: string } | { stage: "comparing"; sas: string };
  notice?: { kind: "ok" | "error"; text: string };
};
```

The background accepts only `ui` Ports whose `sender.origin` equals the extension's own origin.

## 3. To the wallet (REMOTE, through `pwc-client-js`)

| Purpose | Library interface | REMOTE |
|---|---|---|
| Restore | `resume(storage)` | — |
| Start pairing | `Invitation.start(storage, { name: "PWC Bridge", relays, delegator: true })` | §4.1, §4.6 |
| Compare SAS | `invitation.answer()` → `Comparison.sas`, `Comparison.confirm(matches)` | §4.4 |
| Open delegated session | `pairing.openDelegate({ kind: "web_origin", origin, private })` | §6.2 |
| Forward request | `pairing.delegated(delegateId, method, params)` | §6.2 |
| Close delegated session | `pairing.closeDelegate(delegateId)` | §6.2 |
| Events | `pairing.onDelegatedEvent()`, `pairing.onEvent()` | §6.2, §7 |
| Unpair | `pairing.unpair()` | §6.1 |
| Storage | `Storage` interface, implemented by `src/background/store.ts` | BROWSER §7.3 |

The pairing URI looks like `pwc-remote://<public key>?v=1&secret=<32 hex>&relay=ws%3A%2F%2F127%2E0%2E0%2E1%3A27180&name=PWC%20Bridge&delegator=1`.
