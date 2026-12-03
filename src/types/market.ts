export type DeskCategory = 'ecosystem' | 'rwa' | 'depin' | 'trending';

export interface DeskAsset {
  id: string;
  symbol: string;
  name: string;
  mint: string | null;
  coinId: string | null;
  category: DeskCategory;
  isRwa?: boolean;
  issuerLabel?: string;
  imageUrl?: string | null;
  priceUsd: number;
  priceChange24h: number | null;
  priceChange7d?: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  poolLiquidityUsd: number | null;
  topPoolAddress?: string | null;
  topDexName?: string | null;
  poolAgeHours?: number | null;
  txns24h?: {
    buys: number;
    sells: number;
  } | null;
  sparkline7d?: number[];
}

export interface DeskResponse {
  category: DeskCategory;
  updatedAt: string;
  dataSource: 'coingecko-pro' | 'coingecko-public' | 'geckoterminal';
  assets: DeskAsset[];
  notice?: string;
}

export interface PricePoint {
  timestamp: number;
  price: number;
  volume?: number;
}

export interface SolanaPoolInfo {
  address: string;
  name: string;
  dexName: string;
  dexId: string;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24h: number | null;
  buys24h: number;
  sells24h: number;
  poolCreatedAt: string | null;
}

export interface OnChainHolderAccount {
  address: string;
  uiAmount: number;
  sharePercent: number;
}

export interface SolanaMintAudit {
  mint: string;
  slot: number | null;
  decimals: number;
  supplyUi: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  program: string;
  topHolders: OnChainHolderAccount[];
  top10SharePercent: number | null;
  top1SharePercent: number | null;
  rpcVerified: boolean;
}

export interface StoryDossier {
  asset: DeskAsset;
  days: number;
  updatedAt: string;
  dataSource: 'coingecko-pro' | 'coingecko-public' | 'geckoterminal';
  chartSource: string;
  priceHistory: PricePoint[];
  pools: SolanaPoolInfo[];
  solanaAudit: SolanaMintAudit | null;
  coingeckoDescription?: string | null;
  gtScore?: number | null;
  holdersCount?: number | null;
}

export interface WalletHolding {
  mint: string;
  symbol: string;
  name: string;
  amount: number;
  priceUsd: number | null;
  valueUsd: number;
  priceChange24h: number | null;
  isNative?: boolean;
  isStablecoin?: boolean;
  mintAuthorityActive?: boolean | null;
  freezeAuthorityActive?: boolean | null;
}

export interface WalletAuditResponse {
  address: string;
  updatedAt: string;
  slot: number | null;
  totalValueUsd: number;
  solBalance: number;
  solPriceUsd: number;
  holdings: WalletHolding[];
  stablecoinSharePercent: number;
  nativeSharePercent: number;
  longTailSharePercent: number;
  authorityFlagCount: number;
  dataSource: string;
}
