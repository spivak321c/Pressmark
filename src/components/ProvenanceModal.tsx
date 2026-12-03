import React, { useState } from 'react';
import { X, Check } from 'lucide-react';

interface ProvenanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  customApiKey: string;
  onSaveApiKey: (key: string) => void;
  hasServerKey: boolean;
}

export const ProvenanceModal: React.FC<ProvenanceModalProps> = ({
  isOpen,
  onClose,
  customApiKey,
  onSaveApiKey,
  hasServerKey,
}) => {
  const [draftKey, setDraftKey] = useState(customApiKey);
  const [saved, setSaved] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="provenance-title"
    >
      <div className="w-full max-w-xl rounded-lg border border-[#E2DDD2] bg-[#FBF9F5] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2DDD2] pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#736F66]">
              Architecture & Attribution
            </p>
            <h2
              id="provenance-title"
              className="mt-1 font-serif text-2xl font-semibold text-[#141413]"
            >
              Data Provenance & API Configuration
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close provenance dialog"
            className="rounded-md p-1.5 text-[#4A4842] hover:bg-[#EFECE4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-[#4A4842] leading-relaxed">
          <p>
            Every figure published in Pressmark is computed directly from live
            upstream queries and cached server-side to prevent rate-limit drops:
          </p>

          <div className="rounded-md border border-[#E2DDD2] bg-white p-4 space-y-2.5 text-xs">
            <div>
              <span className="font-semibold text-[#141413]">CoinGecko API:</span>{' '}
              <code className="font-mono text-[#14532D]">/coins/markets</code>,{' '}
              <code className="font-mono text-[#14532D]">/coins/&#123;id&#125;/market_chart</code>,{' '}
              <code className="font-mono text-[#14532D]">/simple/price</code>
            </div>
            <div>
              <span className="font-semibold text-[#141413]">GeckoTerminal Solana On-Chain:</span>{' '}
              <code className="font-mono text-[#14532D]">/networks/solana/trending_pools</code>,{' '}
              <code className="font-mono text-[#14532D]">/tokens/&#123;mint&#125;/pools</code>,{' '}
              <code className="font-mono text-[#14532D]">/pools/&#123;pool&#125;/ohlcv</code>
            </div>
            <div>
              <span className="font-semibold text-[#141413]">Solana Mainnet-Beta JSON-RPC:</span>{' '}
              <code className="font-mono text-[#14532D]">getAccountInfo</code> (SPL mint & freeze authorities),{' '}
              <code className="font-mono text-[#14532D]">getTokenLargestAccounts</code>,{' '}
              <code className="font-mono text-[#14532D]">getTokenAccountsByOwner</code>,{' '}
              plus Solana Actions Memo attestations.
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-2 pt-2 border-t border-[#E2DDD2]">
            <label
              htmlFor="cg-key-input"
              className="block text-xs font-semibold text-[#141413]"
            >
              Optional CoinGecko Analyst / Pro Key (Session-Only)
            </label>
            <p className="text-xs text-[#736F66]">
              {hasServerKey
                ? 'Server environment key is active. You may optionally override it for this browser session.'
                : 'Runs seamlessly without a key via CoinGecko public + GeckoTerminal endpoints. Optionally supply a hackathon Analyst key for Pro-tier limits.'}
            </p>
            <div className="flex items-center gap-2">
              <input
                id="cg-key-input"
                type="password"
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="CG-..."
                className="flex-1 rounded-md border border-[#D4CEC0] bg-white px-3 py-2 text-xs font-mono text-[#141413] placeholder:text-[#9E998E]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-[#14532D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                {saved ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Applied
                  </>
                ) : (
                  'Apply Key'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
