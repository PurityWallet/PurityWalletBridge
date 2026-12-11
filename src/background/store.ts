// The extension's only storage: the IndexedDB of its own origin, which content scripts, web pages and the
// User's other devices cannot read (BROWSER §7.3). The library keeps transport keys and pairings here.
import type { Storage } from "pwc-client-js";

const DATABASE = "pwc-bridge";
const VALUES = "values";

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export class Store implements Storage {
  readonly #database: Promise<IDBDatabase>;

  constructor(factory: IDBFactory = indexedDB) {
    const open = factory.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(VALUES);
    this.#database = done(open);
  }

  async #values(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.#database).transaction(VALUES, mode).objectStore(VALUES);
  }

  async get(key: string): Promise<string | undefined> {
    return done<string | undefined>((await this.#values("readonly")).get(key));
  }

  async set(key: string, value: string): Promise<void> {
    await done((await this.#values("readwrite")).put(value, key));
  }

  async delete(key: string): Promise<void> {
    await done((await this.#values("readwrite")).delete(key));
  }

  /** A record of the extension itself, under a key that does not start with `pwc/`. */
  async read<T>(key: string): Promise<T | undefined> {
    const text = await this.get(key);
    return text === undefined ? undefined : JSON.parse(text);
  }

  async write(key: string, value: unknown): Promise<void> {
    await this.set(key, JSON.stringify(value));
  }
}
