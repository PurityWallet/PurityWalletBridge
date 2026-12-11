// What the extension checks of a page's request before the wallet evaluates it (BROWSER §3.2, §4.2, §5.2).
import { errorData, pwcError, unavailable, type PwcErrorData } from "../shared/errors.ts";
import { jsonObject } from "../shared/json.ts";
import type { Principal } from "../shared/origin.ts";
import type { Documents, Wallet } from "./documents.ts";

export type Context = { wallets: ReadonlyMap<string, Wallet>; documents: Documents };
export type Outcome = { result: unknown } | { error: PwcErrorData };

/** The requests that make the wallet prompt: they need transient user activation in the page (§5.2). */
const PROMPTING = new Set(["session.requestPermissions", "psbt.sign", "message.sign"]);

/**
 * Performs the request `message` of a content script for the document `principal`, which is undefined for a
 * document that is not served. `started` connects to the wallets, and is not called for such a document.
 */
export async function perform(
  started: () => Promise<Context>,
  principal: Principal | undefined,
  message: unknown,
): Promise<Outcome> {
  try {
    if (!principal) {
      throw pwcError({
        code: "UNAUTHENTICATED",
        message: "Only top-level https pages, and http pages of this computer, can use a wallet.",
      });
    }
    const m = typeof message === "object" && message !== null ? (message as Record<string, unknown>) : {};
    const params = jsonObject(m.params);
    if (typeof m.method !== "string" || m.method === "" || !params) {
      throw pwcError({ code: "INVALID_ARGUMENT", message: "A request has a method name and params that are a JSON object." });
    }
    const { wallets, documents } = await started();
    const wallet = typeof m.wallet === "string" ? wallets.get(m.wallet) : undefined;
    if (!wallet) {
      throw unavailable("This wallet is not paired with the extension.");
    }
    if (PROMPTING.has(m.method) && m.activation !== true) {
      throw pwcError({
        code: "POLICY_VIOLATION",
        message: `${m.method} must be called while the User interacts with the page, for example in a click handler.`,
      });
    }
    return { result: await documents.forward(wallet, principal, m.method, params) };
  } catch (e) {
    return { error: errorData(e) };
  }
}
