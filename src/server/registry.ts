import type { DeskCategory } from '../types/market';

export interface RegistryAsset {
  id: string;
  symbol: string;
  name: string;
  mint: string;
  coinId: string;
  category: Exclude<DeskCategory, 'trending'>;
  isRwa?: boolean;
  issuerLabel?: string;
}

export const CURATED_REGISTRY: RegistryAsset[] = [
  // Solana Ecosystem Leaders
  {
    id: 'solana',
    symbol: 'SOL',
    name: 'Solana',
    mint: 'So11111111111111111111111111111111111111112',
    coinId: 'solana',
    category: 'ecosystem',
  },
  {
    id: 'jupiter-exchange-solana',
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    coinId: 'jupiter-exchange-solana',
    category: 'ecosystem',
  },
  {
    id: 'jito-governance-token',
    symbol: 'JTO',
    name: 'Jito',
    mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
    coinId: 'jito-governance-token',
    category: 'ecosystem',
  },
  {
    id: 'pyth-network',
    symbol: 'PYTH',
    name: 'Pyth Network',
    mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
    coinId: 'pyth-network',
    category: 'ecosystem',
  },
  {
    id: 'raydium',
    symbol: 'RAY',
    name: 'Raydium',
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    coinId: 'raydium',
    category: 'ecosystem',
  },
  {
    id: 'kamino',
    symbol: 'KMNO',
    name: 'Kamino',
    mint: 'KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS',
    coinId: 'kamino',
    category: 'ecosystem',
  },
  {
    id: 'bonk',
    symbol: 'BONK',
    name: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    coinId: 'bonk',
    category: 'ecosystem',
  },
  {
    id: 'dogwifcoin',
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    coinId: 'dogwifcoin',
    category: 'ecosystem',
  },

  // Tokenized Equities & Real-World Assets (RWA)
  {
    id: 'nvidia-xstock',
    symbol: 'NVDAx',
    name: 'NVIDIA xStock',
    mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    coinId: 'nvidia-xstock',
    category: 'rwa',
    isRwa: true,
    issuerLabel: 'Backed / xStocks',
  },
  {
    id: 'tesla-xstock',
    symbol: 'TSLAx',
    name: 'Tesla xStock',
    mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
    coinId: 'tesla-xstock',
    category: 'rwa',
    isRwa: true,
    issuerLabel: 'Backed / xStocks',
  },
  {
    id: 'sp500-xstock',
    symbol: 'SPYx',
    name: 'SP500 xStock',
    mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
    coinId: 'sp500-xstock',
    category: 'rwa',
    isRwa: true,
    issuerLabel: 'Backed / xStocks',
  },
  {
    id: 'ondo-us-dollar-yield',
    symbol: 'USDY',
    name: 'Ondo US Dollar Yield',
    mint: 'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6',
    coinId: 'ondo-us-dollar-yield',
    category: 'rwa',
    isRwa: true,
    issuerLabel: 'Ondo Finance',
  },
  {
    id: 'paypal-usd',
    symbol: 'PYUSD',
    name: 'PayPal USD',
    mint: '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
    coinId: 'paypal-usd',
    category: 'rwa',
    isRwa: true,
    issuerLabel: 'Paxos / PayPal',
  },

  // Solana DePIN & Compute Infrastructure
  {
    id: 'helium',
    symbol: 'HNT',
    name: 'Helium',
    mint: 'hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux',
    coinId: 'helium',
    category: 'depin',
  },
  {
    id: 'render-token',
    symbol: 'RENDER',
    name: 'Render',
    mint: 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof',
    coinId: 'render-token',
    category: 'depin',
  },
  {
    id: 'nosana',
    symbol: 'NOS',
    name: 'Nosana',
    mint: 'nosXBVoaCTtYdLvKY6Csb4AC8JCdQKKAaWYtx2ZMoo7',
    coinId: 'nosana',
    category: 'depin',
  },
  {
    id: 'grass',
    symbol: 'GRASS',
    name: 'Grass',
    mint: 'Grass7B4RdKfBCjTKgSqnXkqjwiGvQyFbuSCUJr3XXjs',
    coinId: 'grass',
    category: 'depin',
  },
  {
    id: 'io',
    symbol: 'IO',
    name: 'io.net',
    mint: 'BZLeWzj7DjHDkTvt8FJmxEi5HQCkBkWFzMJBP8xhkWXC',
    coinId: 'io',
    category: 'depin',
  },
];

export const KNOWN_STABLECOIN_MINTS = new Set<string>([
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
  'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6', // USDY
  'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA', // USDS
  '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH', // USDG
]);

export const CURATED_TREASURY_ADDRESSES = [
  {
    label: 'JitoSOL Reserve Vault',
    address: '6iQKfEyhr3bZMotVkW6beNZz5CPAkiwvgV2CTje9pVSS',
  },
  {
    label: 'Jupiter DAO Treasury',
    address: '6tZT9AUcQn4iHMH79YZEXf5v4zQ33N3dQ2S4A34h2J4Z',
  },
  {
    label: 'Solana Active Whale',
    address: 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg',
  },
];

export function findRegistryByCoinOrMint(
  coinId?: string | null,
  mint?: string | null
): RegistryAsset | undefined {
  if (coinId) {
    const byCoin = CURATED_REGISTRY.find((r) => r.coinId === coinId || r.id === coinId);
    if (byCoin) return byCoin;
  }
  if (mint) {
    const byMint = CURATED_REGISTRY.find((r) => r.mint === mint);
    if (byMint) return byMint;
  }
  return undefined;
}
