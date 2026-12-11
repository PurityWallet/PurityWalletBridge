// Which delegated session belongs to which document (BROWSER §5.1 and §7.4).
import type { DelegatePrincipal } from "pwc-client-js";
import { unavailable } from "../shared/errors.ts";
import type { Principal } from "../shared/origin.ts";

/** What this needs of the library's Pairing. */
export type Wallet = {
  readonly id: string;
  readonly delegates: readonly { delegateId: string }[];
  openDelegate(principal: DelegatePrincipal): Promise<{ delegateId: string }>;
  delegated(delegateId: string, method: string, params: Record<string, unknown>): Promise<unknown>;
  closeDelegate(delegateId: string): Promise<void>;
};

/** documentId, then the wallet's id, to the delegateId. Saved, so that a restarted service worker finds it. */
export type Sessions = Record<string, Record<string, string>>;

function unauthenticated(e: unknown): boolean {
  return e instanceof Error && e.name === "PwcError" && (e as Error & { code?: unknown }).code === "UNAUTHENTICATED";
}

export class Documents {
  readonly #wallets: ReadonlyMap<string, Wallet>;
  readonly #sessions: Sessions;
  readonly #save: (sessions: Sessions) => Promise<void>;
  /** The documents whose session has begun and not ended. */
  readonly #live = new Set<string>();
  readonly #opening = new Map<string, Promise<string>>();
  #saving: Promise<void> = Promise.resolve();

  constructor(wallets: ReadonlyMap<string, Wallet>, saved: Sessions, save: (sessions: Sessions) => Promise<void>) {
    this.#wallets = wallets;
    this.#sessions = saved;
    this.#save = save;
  }

  /** The document is there: it connected, or connected again after a restart of the service worker. */
  begin(documentId: string) {
    this.#live.add(documentId);
  }

  /** Performs a document's request in the wallet, in the delegated session of that document. */
  async forward(wallet: Wallet, document: Principal, method: string, params: Record<string, unknown>): Promise<unknown> {
    const known = this.#known(wallet, document.documentId);
    const delegateId = known ?? (await this.#open(wallet, document));
    try {
      return await wallet.delegated(delegateId, method, params);
    } catch (e) {
      if (known === undefined || !unauthenticated(e)) {
        throw e;
      }
      // The wallet no longer knows the session: another is opened and the request sent again (§7.4 step 5).
      const current = this.#known(wallet, document.documentId);
      const reopened = current !== undefined && current !== known ? current : await this.#open(wallet, document);
      return wallet.delegated(reopened, method, params);
    }
  }

  /** The document navigated, reloaded or was closed: its delegated sessions are closed. */
  async end(documentId: string): Promise<void> {
    this.#live.delete(documentId);
    const sessions = this.#sessions[documentId];
    if (!sessions) {
      return;
    }
    delete this.#sessions[documentId];
    await this.#saved();
    await Promise.all(Object.entries(sessions).map(([walletId, delegateId]) => this.#close(walletId, delegateId)));
  }

  /** The document that receives the events of a delegated session. */
  documentOf(walletId: string, delegateId: string): string | undefined {
    return Object.keys(this.#sessions).find((documentId) => this.#sessions[documentId]![walletId] === delegateId);
  }

  /** After a restart: ends the documents that did not come back and closes the sessions that no document has. */
  async reconcile(): Promise<void> {
    for (const documentId of Object.keys(this.#sessions)) {
      if (!this.#live.has(documentId)) {
        await this.end(documentId);
      }
    }
    for (const wallet of this.#wallets.values()) {
      if ([...this.#opening.keys()].some((key) => key.endsWith(` ${wallet.id}`))) {
        continue;
      }
      const used = new Set(Object.values(this.#sessions).map((sessions) => sessions[wallet.id]));
      const stray = wallet.delegates.filter((d) => !used.has(d.delegateId));
      await Promise.all(stray.map((d) => wallet.closeDelegate(d.delegateId).catch(() => undefined)));
    }
  }

  /** The wallet was unpaired, which ended its delegated sessions. */
  async forget(walletId: string): Promise<void> {
    for (const [documentId, sessions] of Object.entries(this.#sessions)) {
      delete sessions[walletId];
      if (Object.keys(sessions).length === 0) {
        delete this.#sessions[documentId];
      }
    }
    await this.#saved();
  }

  // The document's session in the wallet, if the library still holds it.
  #known(wallet: Wallet, documentId: string): string | undefined {
    const delegateId = this.#sessions[documentId]?.[wallet.id];
    return wallet.delegates.some((d) => d.delegateId === delegateId) ? delegateId : undefined;
  }

  // One opening at a time for a document and a wallet, shared by the requests that wait for it.
  #open(wallet: Wallet, document: Principal): Promise<string> {
    const key = `${document.documentId} ${wallet.id}`;
    let opening = this.#opening.get(key);
    if (!opening) {
      opening = this.#opened(wallet, document).finally(() => this.#opening.delete(key));
      this.#opening.set(key, opening);
    }
    return opening;
  }

  async #opened(wallet: Wallet, document: Principal): Promise<string> {
    const ended = () => unavailable("The document's session has ended.");
    if (!this.#live.has(document.documentId)) {
      throw ended();
    }
    const { origin, private: isPrivate } = document;
    const { delegateId } = await wallet.openDelegate({ kind: "web_origin", origin, private: isPrivate });
    if (!this.#live.has(document.documentId)) {
      await wallet.closeDelegate(delegateId).catch(() => undefined);
      throw ended();
    }
    (this.#sessions[document.documentId] ??= {})[wallet.id] = delegateId;
    await this.#saved();
    return delegateId;
  }

  async #close(walletId: string, delegateId: string) {
    const wallet = this.#wallets.get(walletId);
    if (wallet?.delegates.some((d) => d.delegateId === delegateId)) {
      // A wallet that does not answer keeps the session until it ends it itself, or until reconcile().
      await wallet.closeDelegate(delegateId).catch(() => undefined);
    }
  }

  #saved(): Promise<void> {
    const saved = this.#saving.then(() => this.#save(this.#sessions));
    this.#saving = saved.catch(() => undefined);
    return saved;
  }
}
