export interface SolanaPublicKeyLike {
  toBase58?: () => string;
  toString?: () => string;
}

export interface SolanaInjectedProvider {
  isSolflare?: boolean;
  isPhantom?: boolean;
  isBackpack?: boolean;
  publicKey?: SolanaPublicKeyLike | string | null;
  connect: () => Promise<{ publicKey?: SolanaPublicKeyLike | string } | void>;
  disconnect?: () => Promise<void>;
  signMessage?: (
    message: Uint8Array,
    display?: 'utf8' | 'hex'
  ) => Promise<{ signature: Uint8Array } | Uint8Array>;
}

export interface DetectedSolanaWallet {
  name: 'Solflare' | 'Phantom' | 'Backpack' | 'Solana wallet';
  provider: SolanaInjectedProvider;
}

declare global {
  interface Window {
    solana?: SolanaInjectedProvider;
    solflare?: SolanaInjectedProvider;
    phantom?: { solana?: SolanaInjectedProvider };
    backpack?: { solana?: SolanaInjectedProvider };
  }
}

function isProvider(value: unknown): value is SolanaInjectedProvider {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as SolanaInjectedProvider).connect === 'function'
  );
}

/**
 * Prefer the explicitly injected Solflare provider. Some Solflare versions
 * also expose the provider as window.solana with the isSolflare flag.
 */
export function getInjectedSolanaWallets(): DetectedSolanaWallet[] {
  if (typeof window === 'undefined') return [];

  const candidates: Array<{
    name: DetectedSolanaWallet['name'];
    provider: unknown;
  }> = [
    { name: 'Solflare', provider: window.solflare },
    {
      name: 'Solflare',
      provider: window.solana?.isSolflare ? window.solana : undefined,
    },
    { name: 'Phantom', provider: window.phantom?.solana },
    {
      name: 'Phantom',
      provider: window.solana?.isPhantom ? window.solana : undefined,
    },
    { name: 'Backpack', provider: window.backpack?.solana },
    {
      name: 'Backpack',
      provider: window.solana?.isBackpack ? window.solana : undefined,
    },
    { name: 'Solana wallet', provider: window.solana },
  ];

  const seen = new Set<SolanaInjectedProvider>();
  const wallets: DetectedSolanaWallet[] = [];

  for (const candidate of candidates) {
    if (!isProvider(candidate.provider) || seen.has(candidate.provider)) continue;
    seen.add(candidate.provider);
    wallets.push({
      name: candidate.name,
      provider: candidate.provider,
    });
  }

  return wallets;
}

function publicKeyToAddress(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (!value || typeof value !== 'object') return null;

  const key = value as SolanaPublicKeyLike;
  try {
    if (typeof key.toBase58 === 'function') {
      const address = key.toBase58();
      return typeof address === 'string' && address.trim() ? address : null;
    }
    if (typeof key.toString === 'function') {
      const address = key.toString();
      return typeof address === 'string' && address !== '[object Object]' ? address : null;
    }
  } catch {
    return null;
  }

  return null;
}

export async function connectSolanaWallet(
  wallet: DetectedSolanaWallet
): Promise<string> {
  const response = await wallet.provider.connect();
  const returnedPublicKey =
    response && typeof response === 'object' ? response.publicKey : undefined;
  const address = publicKeyToAddress(returnedPublicKey ?? wallet.provider.publicKey);

  if (!address) {
    throw new Error(
      `${wallet.name} connected without returning a public key. Lock/unlock the wallet and try again.`
    );
  }

  return address;
}

export async function signSolanaMessage(
  wallet: DetectedSolanaWallet,
  message: Uint8Array
): Promise<Uint8Array> {
  if (typeof wallet.provider.signMessage !== 'function') {
    throw new Error(
      `${wallet.name} does not expose message signing in this browser. Use the Blink URL to sign externally.`
    );
  }

  const result = await wallet.provider.signMessage(message, 'utf8');
  const signature = result instanceof Uint8Array ? result : result?.signature;

  if (!(signature instanceof Uint8Array) || signature.length === 0) {
    throw new Error(`${wallet.name} returned an invalid message signature.`);
  }

  return signature;
}
