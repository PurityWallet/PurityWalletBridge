# API 契约

## 1. 页面接口（对网页，规范性来源：PWC-TRANSPORT-BROWSER v0.2.0 §4）

### 1.1 发现

```typescript
type PwcProviderInfo = {
  uuid: string;            // 随机 UUID，每个文档、每个钱包各一个
  provider_id: string;     // 钱包 remote.paired 里的 provider_id
  name: string;            // 钱包 remote.paired 里的名称；重名时后配对的加 " (2)"、" (3)"…
  icon: string;            // data: URI（SVG），扩展的图标
  protocol: "pwc-browser/1";
};
type PwcProviderDetail = { info: PwcProviderInfo; provider: PwcProvider };
```

- 网页派发 `new Event("pwc:requestProvider")`；扩展在文档开始时以及每次观察到该事件后，为每个已配对钱包派发 `CustomEvent("pwc:announceProvider", { detail })`，`detail`、`info`、`provider` 均已 `Object.freeze`。
- 同一文档内，同一钱包每次公告的是同一个 `detail` 对象。
- 不定义任何全局变量。

### 1.2 `PwcProvider`

```typescript
interface PwcProvider {
  request(args: { method: string; params?: object }): Promise<object>;
  addEventListener(type: "pwcevent", listener: (e: CustomEvent<PwcEvent>) => void): void;
  removeEventListener(type: "pwcevent", listener: (e: CustomEvent<PwcEvent>) => void): void;
}
```

- `params` 缺省为 `{}`。必须是纯对象，成员只能是 JSON 能表示的值；值为 `undefined` 的成员视为不存在。函数、循环引用、`Symbol`、`BigInt`、非有限数、非纯对象（`Date`、`Map`、类实例）、数组里的 `undefined` 都以 `INVALID_ARGUMENT` 失败。不调用 `toJSON`。
- 成功时得到钱包的 Core 结果，是一个新的 JSON 派生对象。
- 失败时 reject 一个 `Error`：`name === "PwcError"`，带 `code`、`message`，以及钱包给出时的 `details`、`retryable`。
- 扩展自己产生的错误码：`INVALID_ARGUMENT`、`UNAUTHENTICATED`、`POLICY_VIOLATION`、`PROVIDER_UNAVAILABLE`（`retryable: true`）、`INTERNAL_ERROR`。含义见 `docs/requirements/product-spec.md` 第 2.2 节。
- 须在用户激活期间调用的方法：`session.requestPermissions`、`psbt.sign`、`message.sign`。

## 2. 扩展内部消息（非规范，`src/shared/protocol.ts`）

### 2.1 页面接口 ↔ 内容脚本（`window.postMessage`，仅本文档）

```typescript
// 页面 → 内容脚本，channel: "pwc-bridge:to-extension"
{ type: "providers" }
{ type: "request"; id: number; uuid: string; method: string; params: string /* JSON 文本 */ }

// 内容脚本 → 页面，channel: "pwc-bridge:to-page"
{ type: "providers"; providers: PwcProviderInfo[] }
{ type: "response"; id: number; result: unknown } | { type: "response"; id: number; error: PwcErrorData }
{ type: "event"; uuid: string; event: PwcEvent }
```

双方都只接受 `event.source === window` 的消息。

### 2.2 内容脚本 ↔ service worker

```typescript
// 一次性消息
chrome.runtime.sendMessage({ type: "providers" }) → { wallet: string; provider_id: string; name: string }[]

// Port，name: "document"
→ { type: "request"; id; wallet?: string; method?: string; params?: string; activation: boolean }
→ { type: "ping" }
← { type: "response"; id; result } | { type: "response"; id; error }
← { type: "event"; wallet: string; event: PwcEvent }
```

`wallet` 是配对的标识（传输公钥），只在内容脚本和后台之间使用，不交给页面。后台不读取消息里任何关于 origin 或 frame 的字段。

### 2.3 扩展页面 ↔ service worker（Port，name: "ui"）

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

后台只接受 `sender.origin` 等于扩展自身 origin 的 `ui` Port。

## 3. 对钱包（REMOTE，经 `pwc-client-js`）

| 用途 | 库接口 | REMOTE |
|---|---|---|
| 恢复 | `resume(storage)` | — |
| 发起配对 | `Invitation.start(storage, { name: "PWC Bridge", relays, delegator: true })` | §4.1、§4.6 |
| 核对 SAS | `invitation.answer()` → `Comparison.sas`、`Comparison.confirm(matches)` | §4.4 |
| 打开委托会话 | `pairing.openDelegate({ kind: "web_origin", origin, private })` | §6.2 |
| 转发请求 | `pairing.delegated(delegateId, method, params)` | §6.2 |
| 关闭委托会话 | `pairing.closeDelegate(delegateId)` | §6.2 |
| 事件 | `pairing.onDelegatedEvent()`、`pairing.onEvent()` | §6.2、§7 |
| 解除配对 | `pairing.unpair()` | §6.1 |
| 存储 | `Storage` 接口，由 `src/background/store.ts` 实现 | BROWSER §7.3 |

配对 URI 形如 `pwc-remote://<公钥>?v=1&secret=<32 hex>&relay=ws%3A%2F%2F127%2E0%2E0%2E1%3A27180&name=PWC%20Bridge&delegator=1`。
