import React, { useMemo, useState } from 'react';
import type { PricePoint } from '../types/market';
import { formatPrice } from '../utils/insights';

interface EditorialChartProps {
  points: PricePoint[];
  isPositive: boolean;
  isRwa?: boolean;
  height?: number;
  chartSource: string;
}

export const EditorialChart: React.FC<EditorialChartProps> = ({
  points,
  isPositive,
  isRwa = false,
  height = 260,
  chartSource,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const padLeft = 14;
  const padRight = 72;
  const padTop = 18;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const geometry = useMemo(() => {
    if (points.length < 2) return null;
    const prices = points.map((p) => p.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const span = max - min || max * 0.01 || 1;

    const coords = points.map((pt, idx) => {
      const x = padLeft + (idx / (points.length - 1)) * innerW;
      const y = padTop + innerH - ((pt.price - min) / span) * innerH;
      return { x, y, pt };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
      .join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${(
      padTop + innerH
    ).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(padTop + innerH).toFixed(2)} Z`;

    // Off-hours bands for RWA equities when hourly granularity is available
    const offHourRects: Array<{ x: number; w: number }> = [];
    if (isRwa && points.length >= 12) {
      let bandStart: number | null = null;
      for (let i = 0; i < coords.length; i++) {
        const d = new Date(coords[i].pt.timestamp);
        const day = d.getUTCDay();
        const mins = d.getUTCHours() * 60 + d.getUTCMinutes();
        const isOpen = day >= 1 && day <= 5 && mins >= 14 * 60 && mins < 21 * 60;
        if (!isOpen && bandStart === null) {
          bandStart = coords[i].x;
        } else if (isOpen && bandStart !== null) {
          offHourRects.push({
            x: bandStart,
            w: Math.max(2, coords[i].x - bandStart),
          });
          bandStart = null;
        }
      }
      if (bandStart !== null) {
        offHourRects.push({
          x: bandStart,
          w: Math.max(2, coords[coords.length - 1].x - bandStart),
        });
      }
    }

    const ticks = [max, min + span * 0.5, min];
    return { coords, linePath, areaPath, min, max, ticks, offHourRects };
  }, [points, innerW, innerH, isRwa]);

  if (!geometry) {
    return (
      <div
        className="flex items-center justify-center border border-[#E2DDD2] bg-[#FBF9F5] rounded-md text-sm text-[#736F66]"
        style={{ height }}
      >
        Historical price series unavailable for this pool window.
      </div>
    );
  }

  const strokeColor = isPositive ? '#14532D' : '#9A3412';
  const fillColor = isPositive ? 'rgba(20, 83, 45, 0.09)' : 'rgba(154, 52, 18, 0.09)';
  const activeCoord =
    hoverIdx !== null ? geometry.coords[hoverIdx] : geometry.coords[geometry.coords.length - 1];

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(padLeft + innerW, relX));
    const ratio = (clamped - padLeft) / innerW;
    const idx = Math.round(ratio * (geometry.coords.length - 1));
    setHoverIdx(Math.max(0, Math.min(geometry.coords.length - 1, idx)));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#736F66]">
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span className="font-semibold text-[#141413]">
            {formatPrice(activeCoord.pt.price)}
          </span>
          <span>
            {new Date(activeCoord.pt.timestamp).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>
        <div className="flex items-center gap-4">
          {isRwa && geometry.offHourRects.length > 0 && (
            <span className="text-[11px] text-[#736F66]">
              Shaded: NYSE closed / weekend hours
            </span>
          )}
          <span className="text-[11px] text-[#736F66]">{chartSource}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block select-none border border-[#E2DDD2] bg-white rounded-md"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Price history chart"
      >
        {/* Off-hours shading for tokenized equities */}
        {geometry.offHourRects.map((b, i) => (
          <rect
            key={i}
            x={b.x}
            y={padTop}
            width={b.w}
            height={innerH}
            fill="rgba(226, 221, 210, 0.35)"
          />
        ))}

        {/* Horizontal gridlines + right axis ticks */}
        {geometry.ticks.map((tickVal, idx) => {
          const y = padTop + (idx * innerH) / 2;
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + innerW}
                y2={y}
                stroke="#EFECE4"
                strokeWidth="1"
              />
              <text
                x={padLeft + innerW + 8}
                y={y + 4}
                fontSize="11"
                fill="#736F66"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatPrice(tickVal)}
              </text>
            </g>
          );
        })}

        {/* Area and price line */}
        <path d={geometry.areaPath} fill={fillColor} />
        <path
          d={geometry.linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.25"
          strokeLinejoin="round"
        />

        {/* Active crosshair & dot */}
        <line
          x1={activeCoord.x}
          y1={padTop}
          x2={activeCoord.x}
          y2={padTop + innerH}
          stroke="#C7C0B2"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle
          cx={activeCoord.x}
          cy={activeCoord.y}
          r="4"
          fill={strokeColor}
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />

        {/* Bottom start / mid / end time labels */}
        {[0, Math.floor(points.length / 2), points.length - 1].map((idx) => {
          const c = geometry.coords[idx];
          const anchor = idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle';
          return (
            <text
              key={idx}
              x={c.x}
              y={height - 8}
              textAnchor={anchor}
              fontSize="10.5"
              fill="#736F66"
              fontFamily="JetBrains Mono, monospace"
            >
              {new Date(c.pt.timestamp).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })}
            </text>
          );
        })}
      </svg>
    </div>
  );
};
