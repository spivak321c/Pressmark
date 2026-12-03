import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmbedUrl,
  buildIframeSnippet,
  calculateTopHoldersShare,
  computeHolderConcentration,
  computeLiquidityProfile,
  computeOrderFlowSignal,
  computeSessionBreakdown,
  formatCompactUsd,
  formatPrice,
  formatSolanaAddress,
  generateEditorialHeadline,
  generateInvestorMemo,
  generateXThread,
} from './insights';
import type { DeskAsset, SolanaMintAudit, SolanaPoolInfo, StoryDossier } from '../types/market';

const samplePools: SolanaPoolInfo[] = [
  {
    address: 'pool1',
    name: 'JUP / USDC',
    dexName: 'Raydium (CLMM)',
    dexId: 'raydium-clmm',
    reserveUsd: 6_200_000,
    volume24hUsd: 12_000_000,
    priceChange24h: 4.5,
    buys24h: 1800,
    sells24h: 1200,
    poolCreatedAt: '2024-01-31T00:00:00Z',
  },
  {
    address: 'pool2',
    name: 'JUP / SOL',
    dexName: 'Orca',
    dexId: 'orca',
    reserveUsd: 2_100_000,
    volume24hUsd: 4_000_000,
    priceChange24h: 4.1,
    buys24h: 600,
    sells24h: 400,
    poolCreatedAt: '2024-01-31T00:00:00Z',
  },
];

const sampleAudit: SolanaMintAudit = {
  mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  slot: 477000000,
  decimals: 6,
  supplyUi: 6_861_485_400,
  mintAuthority: null,
  freezeAuthority: null,
  program: 'spl-token',
  topHolders: [
    { address: 'holder1', uiAmount: 1_000_000_000, sharePercent: 14.57 },
    { address: 'holder2', uiAmount: 500_000_000, sharePercent: 7.29 },
  ],
  top10SharePercent: 42.3,
  top1SharePercent: 14.57,
  rpcVerified: true,
};

const sampleAsset: DeskAsset = {
  id: 'jupiter-exchange-solana',
  symbol: 'JUP',
  name: 'Jupiter',
  mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  coinId: 'jupiter-exchange-solana',
  category: 'ecosystem',
  priceUsd: 0.225,
  priceChange24h: 4.25,
  marketCapUsd: 600_000_000,
  fdvUsd: 1_540_000_000,
  volume24hUsd: 52_000_000,
  poolLiquidityUsd: 8_300_000,
};

test('formatting helpers format USD, prices, and Solana addresses cleanly', () => {
  assert.equal(formatCompactUsd(1_450_000_000), '$1.45B');
  assert.equal(formatCompactUsd(12_340_000), '$12.34M');
  assert.equal(formatCompactUsd(null), '—');
  assert.equal(formatPrice(142.346), '$142.35');
  assert.equal(formatPrice(0.2257), '$0.2257');
  assert.equal(
    formatSolanaAddress('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'),
    'JUPy…DvCN'
  );
});

test('computeLiquidityProfile aggregates reserves, dominant DEX share, and verdict', () => {
  const profile = computeLiquidityProfile(samplePools, 600_000_000);
  assert.equal(profile.totalReserveUsd, 8_300_000);
  assert.equal(profile.totalDexVolume24hUsd, 16_000_000);
  assert.equal(profile.topDexName, 'Raydium (CLMM)');
  assert.equal(profile.topDexSharePercent, 75);
  assert.equal(profile.verdict, 'Deep Institutional Pool');
});

test('computeHolderConcentration distinguishes immutable SPL supply vs RWA compliance issuers', () => {
  const community = computeHolderConcentration(sampleAudit, false);
  assert.equal(community.governanceLabel, 'Immutable SPL Supply');
  assert.equal(community.riskTone, 'verified');

  const rwaAudit: SolanaMintAudit = {
    ...sampleAudit,
    mintAuthority: 'IssuerAuthority11111111111111111111111111111',
    freezeAuthority: 'IssuerAuthority11111111111111111111111111111',
  };
  const rwa = computeHolderConcentration(rwaAudit, true);
  assert.equal(rwa.governanceLabel, 'Compliance-Managed Issuer');
  assert.equal(rwa.riskTone, 'verified');

  const riskyCommunity = computeHolderConcentration(rwaAudit, false);
  assert.equal(riskyCommunity.governanceLabel, 'Active Mint Authority');
  assert.equal(riskyCommunity.riskTone, 'caution');
});

test('computeOrderFlowSignal classifies net accumulation from pool buy/sell counts', () => {
  const flow = computeOrderFlowSignal(samplePools);
  assert.equal(flow.buys24h, 2400);
  assert.equal(flow.sells24h, 1600);
  assert.equal(flow.buyRatioPercent, 60);
  assert.equal(flow.regime, 'Net Accumulation');
});

test('computeSessionBreakdown separates NYSE open hours from off-hours movement', () => {
  // Saturday timestamps (off-hours) vs Monday 16:00 UTC (NYSE open)
  const prices = [
    { timestamp: Date.UTC(2026, 11, 5, 10, 0), price: 100 }, // Sat
    { timestamp: Date.UTC(2026, 11, 5, 11, 0), price: 110 }, // Sat (+10%)
    { timestamp: Date.UTC(2026, 11, 7, 15, 0), price: 110 }, // Mon 15:00 UTC
    { timestamp: Date.UTC(2026, 11, 7, 16, 0), price: 112.2 }, // Mon 16:00 UTC (+2%)
  ];
  const breakdown = computeSessionBreakdown(prices);
  assert.ok(breakdown !== null);
  assert.ok(breakdown.offHoursMoveSharePercent > 80);
});

test('calculateTopHoldersShare computes normalized top-10 shares', () => {
  const res = calculateTopHoldersShare(
    [
      { address: 'A', uiAmount: 250 },
      { address: 'B', uiAmount: 150 },
    ],
    1000
  );
  assert.equal(res.top10SharePercent, 40);
  assert.equal(res.top1SharePercent, 25);
});

test('editorial brief generators and embed URL builders include attribution and safe params', () => {
  const liquidity = computeLiquidityProfile(samplePools, sampleAsset.marketCapUsd);
  const holders = computeHolderConcentration(sampleAudit, false);
  const flow = computeOrderFlowSignal(samplePools);
  const headline = generateEditorialHeadline(sampleAsset, liquidity, holders, flow, null);
  assert.ok(headline.includes('JUP'));

  const dossier: StoryDossier = {
    asset: sampleAsset,
    days: 7,
    updatedAt: '2026-12-03T12:00:00.000Z',
    dataSource: 'coingecko-public',
    chartSource: 'CoinGecko /coins/market_chart',
    priceHistory: [
      { timestamp: 1700000000000, price: 0.21 },
      { timestamp: 1700003600000, price: 0.225 },
    ],
    pools: samplePools,
    solanaAudit: sampleAudit,
  };

  const thread = generateXThread(dossier, headline, 'Liquidity deepened ahead of governance vote.');
  assert.ok(thread.includes('Data by CoinGecko API'));
  assert.ok(thread.includes('Raydium (CLMM)'));

  const memo = generateInvestorMemo(dossier, headline, '');
  assert.ok(memo.includes('| Spot Price | $0.2250 |') || memo.includes('$0.2250') || memo.includes('$0.23'));
  assert.ok(memo.includes('Data by CoinGecko API'));

  const embedUrl = buildEmbedUrl('https://pressmark.example', {
    coinId: 'jupiter-exchange-solana',
    mint: sampleAsset.mint,
    days: 7,
    title: 'JUP Depth',
  });
  assert.ok(embedUrl.includes('embed=1'));
  assert.ok(embedUrl.includes('title=JUP+Depth'));

  const iframe = buildIframeSnippet('https://pressmark.example', {
    coinId: 'jupiter-exchange-solana',
    mint: sampleAsset.mint,
    days: 7,
  });
  assert.ok(iframe.startsWith('<iframe src='));
});
