// Which documents are served, and as which principal (BROWSER §3).

function loopback(host: string): boolean {
  return host === "localhost" || host === "[::1]" || /^127(\.\d{1,3}){3}$/.test(host);
}

/** Whether `origin` is the serialization of an https origin, or of an http origin of localhost or a loopback address. */
export function servedOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.origin !== origin) {
    return false;
  }
  return url.protocol === "https:" || (url.protocol === "http:" && loopback(url.hostname));
}

/** A served document, as the browser reports it. */
export type Principal = { documentId: string; origin: string; private: boolean };

/** The principal of the document that sent a message; undefined for a document that is not served. */
export function principalOf(sender: chrome.runtime.MessageSender | undefined): Principal | undefined {
  if (
    sender?.frameId !== 0 ||
    typeof sender.documentId !== "string" ||
    typeof sender.origin !== "string" ||
    !sender.tab ||
    !servedOrigin(sender.origin)
  ) {
    return undefined;
  }
  return { documentId: sender.documentId, origin: sender.origin, private: sender.tab.incognito === true };
}
