import type { StoryDossier } from '../types/market';
import {
  computeHolderConcentration,
  computeLiquidityProfile,
  formatCompactUsd,
  formatPercent,
  formatPrice,
  formatSolanaAddress,
} from './insights';

export function exportStoryCardPng(
  dossier: StoryDossier,
  headline: string,
  note: string
): void {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Archival broadsheet background
  ctx.fillStyle = '#FBF9F5';
  ctx.fillRect(0, 0, width, height);

  // Subtle outer frame
  ctx.strokeStyle = '#DFD9CC';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Header kicker
  ctx.fillStyle = '#736F66';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `PRESSMARK BRIEF  ·  ${dossier.asset.symbol.toUpperCase()}  ·  SOLANA MAINNET`,
    56,
    68
  );

  // Spot price top-right
  const priceStr = formatPrice(dossier.asset.priceUsd);
  const pctStr = formatPercent(dossier.asset.priceChange24h);
  const isUp = (dossier.asset.priceChange24h ?? 0) >= 0;

  ctx.textAlign = 'right';
  ctx.fillStyle = '#141413';
  ctx.font = '600 32px "JetBrains Mono", monospace';
  ctx.fillText(priceStr, width - 56, 76);

  ctx.fillStyle = isUp ? '#14532D' : '#9A3412';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(`${pctStr} (24H)`, width - 56, 102);

  // Headline (wrapped up to 2 lines)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#141413';
  ctx.font = '600 34px "Fraunces", Georgia, serif';
  const words = headline.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > 820 && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  lines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, 56, 122 + idx * 42);
  });

  // Note subtitle
  const subtitle =
    note.trim() ||
    `${dossier.asset.name} (${dossier.asset.symbol}) tracked across CoinGecko markets and Solana on-chain pools.`;
  ctx.fillStyle = '#4A4842';
  ctx.font = '400 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle.slice(0, 110), 56, 204);

  // Chart box
  const chartX = 56;
  const chartY = 230;
  const chartW = width - 112;
  const chartH = 260;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(chartX, chartY, chartW, chartH);
  ctx.strokeStyle = '#E2DDD2';
  ctx.lineWidth = 1;
  ctx.strokeRect(chartX, chartY, chartW, chartH);

  const pts = dossier.priceHistory;
  if (pts.length >= 2) {
    const prices = pts.map((p) => p.price);
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const span = maxP - minP || maxP * 0.02 || 1;
    const padX = 20;
    const padY = 24;

    // Horizontal gridlines
    ctx.strokeStyle = '#F0ECE2';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const gy = chartY + padY + ((chartH - padY * 2) * g) / 3;
      ctx.beginPath();
      ctx.moveTo(chartX + padX, gy);
      ctx.lineTo(chartX + chartW - padX, gy);
      ctx.stroke();
    }

    // Area fill
    const lineColor = isUp ? '#14532D' : '#9A3412';
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const x = chartX + padX + (idx / (pts.length - 1)) * (chartW - padX * 2);
      const y =
        chartY +
        chartH -
        padY -
        ((pt.price - minP) / span) * (chartH - padY * 2);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.lineTo(chartX + chartW - padX, chartY + chartH - padY);
    ctx.lineTo(chartX + padX, chartY + chartH - padY);
    ctx.closePath();
    ctx.fillStyle = isUp ? 'rgba(20, 83, 45, 0.08)' : 'rgba(154, 52, 18, 0.08)';
    ctx.fill();
  }

  // Bottom 4 metrics strip
  const liq = computeLiquidityProfile(dossier.pools, dossier.asset.marketCapUsd);
  const holders = computeHolderConcentration(
    dossier.solanaAudit,
    Boolean(dossier.asset.isRwa)
  );

  const kpis = [
    { label: 'MARKET CAP', value: formatCompactUsd(dossier.asset.marketCapUsd) },
    { label: 'SOLANA POOL RESERVES', value: formatCompactUsd(liq.totalReserveUsd) },
    { label: 'TOP DEX SHARE', value: `${liq.topDexName} (${liq.topDexSharePercent.toFixed(0)}%)` },
    { label: 'ON-CHAIN GOVERNANCE', value: holders.governanceLabel },
  ];

  const colW = (width - 112) / 4;
  kpis.forEach((k, i) => {
    const x = 56 + i * colW;
    ctx.fillStyle = '#736F66';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k.label, x, 532);

    ctx.fillStyle = '#141413';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(k.value.slice(0, 26), x, 560);
  });

  // Footer attribution (required by CoinGecko hackathon rules)
  ctx.strokeStyle = '#E2DDD2';
  ctx.beginPath();
  ctx.moveTo(56, 594);
  ctx.lineTo(width - 56, 594);
  ctx.stroke();

  ctx.fillStyle = '#4A4842';
  ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Data by CoinGecko API  ·  Mint: ${formatSolanaAddress(dossier.asset.mint, 6, 6)}`,
    56,
    624
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#736F66';
  ctx.fillText(new Date(dossier.updatedAt).toUTCString(), width - 56, 624);

  const link = document.createElement('a');
  link.download = `pressmark-${dossier.asset.symbol.toLowerCase()}-brief.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
