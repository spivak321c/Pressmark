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
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-3 sm:gap-6 sm:px-6 sm:py-4">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('studio');
          }}
          className="shrink-0 whitespace-nowrap font-serif text-xl font-semibold tracking-tight text-[#141413] sm:text-2xl"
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
            className="shrink-0 whitespace-nowrap rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:px-4"
          >
            {walletAddress ? (
              <>
                <span className="sm:hidden">{formatSolanaAddress(walletAddress, 4, 4)}</span>
                <span className="hidden sm:inline">Wallet · {formatSolanaAddress(walletAddress)}</span>
              </>
            ) : (
              <>
                <span className="sm:hidden">Connect wallet</span>
                <span className="hidden sm:inline">Connect Solana Wallet</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile secondary nav row only on small screens */}
      <nav
        aria-label="Mobile navigation"
        className="grid grid-cols-2 gap-x-4 gap-y-2 px-4 pb-3 text-xs font-medium text-muted-foreground md:hidden sm:px-6"
      >
        <button
          type="button"
          onClick={() => onSelectTab('studio')}
          className={`whitespace-nowrap shrink-0 ${
            activeTab === 'studio' ? 'border-b border-primary pb-1 font-semibold text-foreground' : 'pb-1'
          }`}
        >
          Research Desk
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('treasury')}
          className={`whitespace-nowrap shrink-0 ${
            activeTab === 'treasury' ? 'border-b border-primary pb-1 font-semibold text-foreground' : 'pb-1'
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
          className="whitespace-nowrap shrink-0"
        >
          Embed Studio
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
