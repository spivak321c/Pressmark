import React from 'react';
import { formatSolanaAddress } from '../utils/insights';

export type WorkspaceTab = 'studio' | 'treasury';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onJumpToPublish: () => void;
  onOpenProvenance: () => void;
  walletAddress: string | null;
  onWalletAction: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onJumpToPublish,
  onOpenProvenance,
  walletAddress,
  onWalletAction,
}) => {
  return (
    <header className="border-b border-[#E2DDD2] bg-[#FBF9F5]">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('studio');
          }}
          className="font-serif text-2xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0"
        >
          Pressmark
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A4842]"
        >
          <button
            type="button"
            onClick={() => onSelectTab('studio')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b ${
              activeTab === 'studio'
                ? 'border-[#14532D] text-[#141413] font-semibold'
                : 'border-transparent hover:text-[#141413]'
            }`}
          >
            Research Desk
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('treasury')}
            className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b ${
              activeTab === 'treasury'
                ? 'border-[#14532D] text-[#141413] font-semibold'
                : 'border-transparent hover:text-[#141413]'
            }`}
          >
            Treasury Audit
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTab('studio');
              onJumpToPublish();
            }}
            className="whitespace-nowrap shrink-0 pb-0.5 border-b border-transparent hover:text-[#141413] transition-colors"
          >
            Embed Studio
          </button>
          <button
            type="button"
            onClick={onOpenProvenance}
            className="whitespace-nowrap shrink-0 pb-0.5 border-b border-transparent hover:text-[#141413] transition-colors"
          >
            Data Provenance
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onWalletAction}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[#14532D] text-[#FBF9F5] hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0"
          >
            {walletAddress
              ? `Wallet · ${formatSolanaAddress(walletAddress)}`
              : 'Connect Solana Wallet'}
          </button>
        </div>
      </div>

      {/* Mobile secondary nav row only on small screens */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-5 px-6 pb-3 text-xs font-medium text-[#4A4842] overflow-x-auto"
      >
        <button
          type="button"
          onClick={() => onSelectTab('studio')}
          className={`whitespace-nowrap shrink-0 ${
            activeTab === 'studio' ? 'text-[#14532D] font-semibold' : ''
          }`}
        >
          Research Desk
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('treasury')}
          className={`whitespace-nowrap shrink-0 ${
            activeTab === 'treasury' ? 'text-[#14532D] font-semibold' : ''
          }`}
        >
          Treasury Audit
        </button>
        <button
          type="button"
          onClick={onOpenProvenance}
          className="whitespace-nowrap shrink-0"
        >
          Data Provenance
        </button>
      </nav>
    </header>
  );
};
