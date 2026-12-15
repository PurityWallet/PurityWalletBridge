/** The URL of a wallet's loopback relay on this computer (REMOTE §5.7); throws a RangeError for a bad port. */
export function loopbackRelay(port: string): string {
  const text = port.trim();
  if (!/^\d{1,5}$/.test(text) || Number(text) < 1 || Number(text) > 65535) {
    throw new RangeError("The port must be a number from 1 to 65535.");
  }
  return `ws://127.0.0.1:${Number(text)}`;
}

export const DEFAULT_LOOPBACK_PORT = "27180";

/** The public relay a pairing offers unless the User changes it, for a wallet on another device. */
export const DEFAULT_PUBLIC_RELAY = "wss://relay.bitcoinpurity.org";
