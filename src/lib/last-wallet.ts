/**
 * Remembers the wallet you used last (this device only), so new entries go
 * there instead of always piling into the first wallet (usually Cash).
 */
const KEY = "gw:last-wallet";

export function rememberWallet(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* private mode / storage blocked — fine */
  }
}

export function defaultWalletId(accounts: { id: string }[] | undefined): string | null {
  if (!accounts || accounts.length === 0) return null;
  let last: string | null = null;
  try {
    last = typeof window === "undefined" ? null : localStorage.getItem(KEY);
  } catch {
    last = null;
  }
  return accounts.find((a) => a.id === last)?.id ?? accounts[0]!.id;
}
