// The Providers the extension offers to pages: one for each paired wallet (BROWSER §7.6).

/** What a document learns of a paired wallet; `wallet` names the pairing and stays in the content script. */
export type Offer = { wallet: string; provider_id: string; name: string };

type Paired = { id: string; provider: { id: string; name: string } };

/** Wallets of one name are told apart by a number, in the order they were paired. */
export function offers(wallets: Iterable<Paired>): Offer[] {
  const seen = new Map<string, number>();
  return Array.from(wallets, ({ id, provider }) => {
    const count = (seen.get(provider.name) ?? 0) + 1;
    seen.set(provider.name, count);
    return { wallet: id, provider_id: provider.id, name: count === 1 ? provider.name : `${provider.name} (${count})` };
  });
}
