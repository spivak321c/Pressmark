import type {
  DeskAsset,
  OnChainHolderAccount,
  PricePoint,
  SolanaMintAudit,
  SolanaPoolInfo,
  StoryDossier,
  WalletAuditResponse,
} from '../types/market';

export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`;
  return `${sign}$${abs.toFixed(4)}`;
}

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value >= 1000) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (value >= 1) return `$${value.toFixed(2)}`;
  if (value >= 0.01) return `$${value.toFixed(4)}`;
  if (value >= 0.0001) return `$${value.toFixed(6)}`;
  return `$${value.toExponential(2)}`;
}

export function formatPercent(value: number | null | undefined, includePlus = true): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const prefix = includePlus && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(2)}%`;
}

export function formatSolanaAddress(address: string | null | undefined, head = 4, tail = 4): string {
  if (!address) return 'Off-chain / Multi-chain';
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export interface LiquidityProfile {
  totalReserveUsd: number;
  totalDexVolume24hUsd: number;
  topDexName: string;
  topDexSharePercent: number;
  turnoverRatio: number | null;
  verdict: 'Deep Institutional Pool' | 'Healthy On-Chain Depth' | 'Thin / Slippage-Sensitive' | 'No Active Solana Pool';
}

export function computeLiquidityProfile(
  pools: SolanaPoolInfo[],
  marketCapUsd: number | null
): LiquidityProfile {
  if (!pools.length) {
    return {
      totalReserveUsd: 0,
      totalDexVolume24hUsd: 0,
      topDexName: 'None',
      topDexSharePercent: 0,
      turnoverRatio: null,
      verdict: 'No Active Solana Pool',
    };
  }

  const totalReserveUsd = pools.reduce((sum, p) => sum + Math.max(0, p.reserveUsd), 0);
  const totalDexVolume24hUsd = pools.reduce((sum, p) => sum + Math.max(0, p.volume24hUsd), 0);

  const byDex = new Map<string, number>();
  for (const pool of pools) {
    const label = pool.dexName || pool.dexId || 'Solana DEX';
    byDex.set(label, (byDex.get(label) ?? 0) + Math.max(0, pool.volume24hUsd));
  }

  let topDexName = pools[0].dexName || 'Solana DEX';
  let topDexVolume = 0;
  for (const [dex, vol] of byDex.entries()) {
    if (vol >= topDexVolume) {
      topDexVolume = vol;
      topDexName = dex;
    }
  }

  const topDexSharePercent =
    totalDexVolume24hUsd > 0 ? (topDexVolume / totalDexVolume24hUsd) * 100 : 0;

  const turnoverRatio =
    totalReserveUsd > 0 ? totalDexVolume24hUsd / totalReserveUsd : null;

  let verdict: LiquidityProfile['verdict'] = 'Healthy On-Chain Depth';
  if (totalReserveUsd >= 5_000_000) {
    verdict = 'Deep Institutional Pool';
  } else if (totalReserveUsd < 250_000 || (marketCapUsd && totalReserveUsd / marketCapUsd < 0.005)) {
    verdict = 'Thin / Slippage-Sensitive';
  }

  return {
    totalReserveUsd,
    totalDexVolume24hUsd,
    topDexName,
    topDexSharePercent,
    turnoverRatio,
    verdict,
  };
}

export interface HolderConcentrationAssessment {
  top10SharePercent: number | null;
  top1SharePercent: number | null;
  governanceLabel: string;
  riskTone: 'verified' | 'caution' | 'neutral';
  summary: string;
}

export function computeHolderConcentration(
  audit: SolanaMintAudit | null,
  isRwa = false
): HolderConcentrationAssessment {
  if (!audit || !audit.rpcVerified) {
    return {
      top10SharePercent: null,
      top1SharePercent: null,
      governanceLabel: 'Off-chain or unverified mint',
      riskTone: 'neutral',
      summary: 'No Solana SPL mint address attached to this asset.',
    };
  }

  const mintEnabled = Boolean(audit.mintAuthority);
  const freezeEnabled = Boolean(audit.freezeAuthority);
  const top10 = audit.top10SharePercent;
  const top1 = audit.top1SharePercent;

  if (isRwa) {
    return {
      top10SharePercent: top10,
      top1SharePercent: top1,
      governanceLabel: mintEnabled || freezeEnabled ? 'Compliance-Managed Issuer' : 'Fixed RWA Supply',
      riskTone: 'verified',
      summary: `Mint authority is ${mintEnabled ? 'active (regulated issuance)' : 'revoked'}; freeze authority is ${freezeEnabled ? 'active (compliance)' : 'disabled'}.${top10 !== null ? ` Top 10 accounts hold ${top10.toFixed(1)}% of supply.` : ''}`,
    };
  }

  if (mintEnabled) {
    return {
      top10SharePercent: top10,
      top1SharePercent: top1,
      governanceLabel: 'Active Mint Authority',
      riskTone: 'caution',
      summary: `Mint authority remains active (${formatSolanaAddress(audit.mintAuthority)}).${top10 !== null ? ` Top 10 wallets control ${top10.toFixed(1)}% of supply.` : ''}`,
    };
  }

  if (top10 !== null && top10 >= 65) {
    return {
      top10SharePercent: top10,
      top1SharePercent: top1,
      governanceLabel: 'Concentrated Holder Cap',
      riskTone: 'caution',
      summary: `Mint & freeze authorities are revoked, but top 10 accounts hold ${top10.toFixed(1)}% of supply.`,
    };
  }

  return {
    top10SharePercent: top10,
    top1SharePercent: top1,
    governanceLabel: freezeEnabled ? 'Mint Revoked · Freeze Active' : 'Immutable SPL Supply',
    riskTone: freezeEnabled ? 'neutral' : 'verified',
    summary: `Mint authority revoked${freezeEnabled ? ', freeze authority active' : ' and freeze disabled'}.${top10 !== null ? ` Top 10 accounts hold ${top10.toFixed(1)}% of total supply.` : ''}`,
  };
}

export interface OrderFlowSignal {
  buys24h: number;
  sells24h: number;
  totalTxns: number;
  buyRatioPercent: number | null;
  regime: 'Net Accumulation' | 'Balanced Flow' | 'Net Distribution' | 'No On-Chain Flow';
}

export function computeOrderFlowSignal(pools: SolanaPoolInfo[]): OrderFlowSignal {
  const buys24h = pools.reduce((acc, p) => acc + Math.max(0, p.buys24h), 0);
  const sells24h = pools.reduce((acc, p) => acc + Math.max(0, p.sells24h), 0);
  const totalTxns = buys24h + sells24h;

  if (totalTxns === 0) {
    return {
      buys24h: 0,
      sells24h: 0,
      totalTxns: 0,
      buyRatioPercent: null,
      regime: 'No On-Chain Flow',
    };
  }

  const buyRatioPercent = (buys24h / totalTxns) * 100;
  let regime: OrderFlowSignal['regime'] = 'Balanced Flow';
  if (buyRatioPercent >= 56) regime = 'Net Accumulation';
  else if (buyRatioPercent <= 44) regime = 'Net Distribution';

  return {
    buys24h,
    sells24h,
    totalTxns,
    buyRatioPercent,
    regime,
  };
}

export interface SessionBreakdown {
  offHoursMoveSharePercent: number;
  marketHoursAvgStepPercent: number;
  offHoursAvgStepPercent: number;
  sampleCount: number;
}

/**
 * Splits a timestamped price series into NYSE regular session (Mon-Fri 14:30-21:00 UTC approx)
 * vs off-hours/weekend trading to quantify 24/7 Solana price discovery vs legacy market hours.
 */
export function computeSessionBreakdown(prices: PricePoint[]): SessionBreakdown | null {
  if (prices.length < 4) return null;

  let marketMoveSum = 0;
  let marketSteps = 0;
  let offMoveSum = 0;
  let offSteps = 0;

  for (let i = 1; i < prices.length; i++) {
    const prev = prices[i - 1];
    const curr = prices[i];
    if (prev.price <= 0) continue;

    const absReturnPct = (Math.abs(curr.price - prev.price) / prev.price) * 100;
    const d = new Date(curr.timestamp);
    const utcDay = d.getUTCDay(); // 0 Sun, 6 Sat
    const utcMinutes = d.getUTCHours() * 60 + d.getUTCMinutes();
    const isWeekday = utcDay >= 1 && utcDay <= 5;
    // Standard NYSE 09:30-16:00 ET aligns closely with 14:30-21:00 UTC (13:30-20:00 in EDT)
    const isNyseWindow = isWeekday && utcMinutes >= 14 * 60 && utcMinutes < 21 * 60;

    if (isNyseWindow) {
      marketMoveSum += absReturnPct;
      marketSteps += 1;
    } else {
      offMoveSum += absReturnPct;
      offSteps += 1;
    }
  }

  const totalMove = marketMoveSum + offMoveSum;
  if (totalMove === 0) return null;

  return {
    offHoursMoveSharePercent: (offMoveSum / totalMove) * 100,
    marketHoursAvgStepPercent: marketSteps > 0 ? marketMoveSum / marketSteps : 0,
    offHoursAvgStepPercent: offSteps > 0 ? offMoveSum / offSteps : 0,
    sampleCount: marketSteps + offSteps,
  };
}

export function generateEditorialHeadline(
  asset: DeskAsset,
  liquidity: LiquidityProfile,
  holders: HolderConcentrationAssessment,
  flow: OrderFlowSignal,
  session: SessionBreakdown | null
): string {
  const change24h = asset.priceChange24h;
  const dir = change24h !== null ? (change24h >= 0 ? 'climbs' : 'slides') : 'trades';
  const absPct = change24h !== null ? `${Math.abs(change24h).toFixed(2)}%` : '';

  if (asset.isRwa && session && session.offHoursMoveSharePercent >= 50) {
    return `${asset.symbol} absorbs ${session.offHoursMoveSharePercent.toFixed(0)}% of price discovery while US equity markets sit closed`;
  }

  if (liquidity.totalReserveUsd > 0 && liquidity.topDexSharePercent >= 45) {
    return `${asset.symbol} ${dir} ${absPct} as ${liquidity.topDexName} captures ${liquidity.topDexSharePercent.toFixed(0)}% of Solana DEX flow`.trim();
  }

  if (holders.top10SharePercent !== null) {
    return `${asset.symbol} ${dir} ${absPct} with ${holders.top10SharePercent.toFixed(1)}% supply held by top 10 Solana wallets`.trim();
  }

  if (flow.buyRatioPercent !== null) {
    return `${asset.symbol} ${dir} ${absPct} on ${flow.buyRatioPercent.toFixed(0)}% buyer-initiated Solana pool flow`.trim();
  }

  return `${asset.name} (${asset.symbol}) Solana Market & On-Chain Liquidity Brief`;
}

export function generateXThread(
  dossier: StoryDossier,
  customHeadline: string,
  customNote: string
): string {
  const { asset, pools, solanaAudit } = dossier;
  const liquidity = computeLiquidityProfile(pools, asset.marketCapUsd);
  const holders = computeHolderConcentration(solanaAudit, Boolean(asset.isRwa));
  const flow = computeOrderFlowSignal(pools);
  const session = computeSessionBreakdown(dossier.priceHistory);

  const lines: string[] = [];
  lines.push(`1/ ${customHeadline}`);
  lines.push('');
  lines.push(
    `Spot: ${formatPrice(asset.priceUsd)} (${formatPercent(asset.priceChange24h)} 24h) · MCap: ${formatCompactUsd(asset.marketCapUsd)} · 24h Vol: ${formatCompactUsd(asset.volume24hUsd)}`
  );
  lines.push('');
  if (liquidity.totalReserveUsd > 0) {
    lines.push(
      `2/ Solana DEX Liquidity: ${formatCompactUsd(liquidity.totalReserveUsd)} across ${pools.length} tracked pools. ${liquidity.topDexName} leads with ${liquidity.topDexSharePercent.toFixed(1)}% of 24h on-chain volume (${liquidity.verdict}).`
    );
  } else {
    lines.push(
      `2/ Market Liquidity: 24h global volume sits at ${formatCompactUsd(asset.volume24hUsd)} against ${formatCompactUsd(asset.marketCapUsd)} market cap.`
    );
  }
  lines.push('');
  if (solanaAudit?.rpcVerified) {
    lines.push(
      `3/ Solana Mainnet Audit (${formatSolanaAddress(solanaAudit.mint)}): ${holders.summary}`
    );
  } else if (session) {
    lines.push(
      `3/ Session Split: ${session.offHoursMoveSharePercent.toFixed(1)}% of price movement occurred outside NYSE cash hours.`
    );
  }
  if (flow.totalTxns > 0) {
    lines.push(
      `Order flow: ${flow.buys24h.toLocaleString()} buys vs ${flow.sells24h.toLocaleString()} sells (${flow.regime}).`
    );
  }
  lines.push('');
  if (customNote.trim()) {
    lines.push(`4/ Analyst Note: ${customNote.trim()}`);
    lines.push('');
  }
  lines.push(`Data by CoinGecko API · Verified on Solana Mainnet via Pressmark`);
  return lines.join('\n');
}

export function generateInvestorMemo(
  dossier: StoryDossier,
  customHeadline: string,
  customNote: string
): string {
  const { asset, pools, solanaAudit } = dossier;
  const liquidity = computeLiquidityProfile(pools, asset.marketCapUsd);
  const holders = computeHolderConcentration(solanaAudit, Boolean(asset.isRwa));
  const flow = computeOrderFlowSignal(pools);
  const session = computeSessionBreakdown(dossier.priceHistory);

  const rows = [
    `# ${customHeadline}`,
    ``,
    `**Asset:** ${asset.name} (${asset.symbol})  `,
    `**Solana Mint:** \`${asset.mint ?? 'Multi-chain / Off-chain'}\`  `,
    `**Generated:** ${new Date(dossier.updatedAt).toUTCString()}  `,
    `**Provenance:** Data by CoinGecko API (${dossier.chartSource}) & Solana Mainnet RPC`,
    ``,
    `## Executive Summary`,
    customNote.trim() ||
      `${asset.name} is trading at ${formatPrice(asset.priceUsd)} (${formatPercent(asset.priceChange24h)} over 24h) with ${formatCompactUsd(asset.marketCapUsd)} market capitalization and ${formatCompactUsd(liquidity.totalReserveUsd)} in tracked Solana DEX pool reserves.`,
    ``,
    `## Key Financial & On-Chain Metrics`,
    `| Metric | Value |`,
    `| --- | --- |`,
    `| Spot Price | ${formatPrice(asset.priceUsd)} |`,
    `| 24h Change | ${formatPercent(asset.priceChange24h)} |`,
    `| Market Cap / FDV | ${formatCompactUsd(asset.marketCapUsd)} / ${formatCompactUsd(asset.fdvUsd)} |`,
    `| Solana Pool Reserves | ${formatCompactUsd(liquidity.totalReserveUsd)} (${liquidity.verdict}) |`,
    `| Dominant Solana Venue | ${liquidity.topDexName} (${liquidity.topDexSharePercent.toFixed(1)}% share) |`,
    `| 24h On-Chain Order Flow | ${flow.buys24h.toLocaleString()} buys / ${flow.sells24h.toLocaleString()} sells (${flow.regime}) |`,
    ...(session
      ? [`| Off-Hours Price Discovery | ${session.offHoursMoveSharePercent.toFixed(1)}% outside NYSE session |`]
      : []),
    ...(solanaAudit?.rpcVerified
      ? [
          `| Mint Authority | ${solanaAudit.mintAuthority ?? 'Revoked (Immutable)'} |`,
          `| Freeze Authority | ${solanaAudit.freezeAuthority ?? 'Disabled'} |`,
          `| Top-10 Holder Concentration | ${solanaAudit.top10SharePercent !== null ? `${solanaAudit.top10SharePercent.toFixed(2)}%` : '—'} |`,
        ]
      : []),
    ``,
    `---`,
    `*Prepared with Pressmark · Data by CoinGecko API*`,
  ];

  return rows.join('\n');
}

export function generateWalletBriefMarkdown(audit: WalletAuditResponse): string {
  const lines = [
    `# Solana Treasury & Exposure Brief`,
    ``,
    `**Address:** \`${audit.address}\`  `,
    `**Valuation:** ${formatCompactUsd(audit.totalValueUsd)}  `,
    `**Snapshot Slot:** ${audit.slot ?? 'Latest'} · ${new Date(audit.updatedAt).toUTCString()}`,
    ``,
    `## Allocation Mix`,
    `- Native SOL: ${audit.nativeSharePercent.toFixed(1)}% (${audit.solBalance.toFixed(3)} SOL)`,
    `- Stablecoins: ${audit.stablecoinSharePercent.toFixed(1)}%`,
    `- Long-Tail & Ecosystem Tokens: ${audit.longTailSharePercent.toFixed(1)}%`,
    ``,
    `## Priced Holdings`,
    `| Asset | Balance | Price | Value | 24h |`,
    `| --- | --- | --- | --- | --- |`,
    ...audit.holdings
      .slice(0, 15)
      .map(
        (h) =>
          `| ${h.symbol} | ${h.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} | ${formatPrice(h.priceUsd)} | ${formatCompactUsd(h.valueUsd)} | ${formatPercent(h.priceChange24h)} |`
      ),
    ``,
    `*Data by CoinGecko API · Verified via Solana Mainnet RPC*`,
  ];
  return lines.join('\n');
}

export function buildEmbedUrl(
  origin: string,
  params: { coinId?: string | null; mint?: string | null; days: number; title?: string }
): string {
  const search = new URLSearchParams();
  search.set('embed', '1');
  if (params.coinId) search.set('coin', params.coinId);
  if (params.mint) search.set('mint', params.mint);
  search.set('days', String(params.days));
  if (params.title) search.set('title', params.title);
  return `${origin.replace(/\/$/, '')}/?${search.toString()}`;
}

export function buildIframeSnippet(
  origin: string,
  params: { coinId?: string | null; mint?: string | null; days: number; title?: string }
): string {
  const url = buildEmbedUrl(origin, params);
  return `<iframe src="${url}" width="100%" height="440" style="border:1px solid #E2DDD2;border-radius:10px;background:#FBF9F5;" loading="lazy" title="Pressmark Live CoinGecko Chart"></iframe>`;
}

export function calculateTopHoldersShare(
  accounts: { address: string; uiAmount: number }[],
  totalSupplyUi: number
): {
  topHolders: OnChainHolderAccount[];
  top10SharePercent: number | null;
  top1SharePercent: number | null;
} {
  if (!totalSupplyUi || totalSupplyUi <= 0 || !accounts.length) {
    return { topHolders: [], top10SharePercent: null, top1SharePercent: null };
  }

  const normalized: OnChainHolderAccount[] = accounts.slice(0, 10).map((acc) => ({
    address: acc.address,
    uiAmount: acc.uiAmount,
    sharePercent: Math.min(100, (acc.uiAmount / totalSupplyUi) * 100),
  }));

  const top10SharePercent = Math.min(
    100,
    normalized.reduce((sum, item) => sum + item.sharePercent, 0)
  );
  const top1SharePercent = normalized[0]?.sharePercent ?? null;

  return {
    topHolders: normalized,
    top10SharePercent,
    top1SharePercent,
  };
}
