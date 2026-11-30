import React, { useState } from 'react';
import { Loader2, Search } from 'lucide-react';

interface IdSearchBarProps {
  onSearch: (id: string) => Promise<boolean>;
  isLoading: boolean;
  activeId?: string;
}

export const IdSearchBar: React.FC<IdSearchBarProps> = ({ onSearch, isLoading, activeId = '' }) => {
  const [inputVal, setInputVal] = useState(activeId);
  const [changingId, setChangingId] = useState<string | null>(null);
  const searchOpen = !activeId || changingId === activeId;

  if (!searchOpen && !isLoading) {
    return (
      <div className="flex items-center justify-between gap-3 border-b border-brand-border pb-2">
        <span className="text-sm">Script <strong className="mono-font text-brand-text">{activeId}</strong></span>
        <button type="button" className="px-3 py-2 text-sm font-semibold text-brand-accent" onClick={() => {
          setInputVal(activeId);
          setChangingId(activeId);
        }}>Change script</button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim() || isLoading) return;
    if (await onSearch(inputVal.trim())) setChangingId(null);
  };

  const handleQuickSelect = async (prefix: string) => {
    setInputVal(prefix);
    if (await onSearch(prefix)) setChangingId(null);
  };

  return (
    <div className="border-b border-brand-border pb-4">
      <label htmlFor="script-lookup" className="mb-2 block text-sm font-semibold">Open script</label>
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <div className="relative w-36">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" aria-hidden="true" />
          <input
            id="script-lookup"
            aria-label="Script ID"
            type="text"
            autoFocus={Boolean(activeId)}
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value.toUpperCase())}
            placeholder="e.g. EE01"
            disabled={isLoading}
            maxLength={6}
            className="w-full pl-9 pr-3 py-2 bg-brand-input border border-brand-border rounded-md text-sm font-semibold text-brand-text placeholder-brand-text/70 focus:ring-2 focus:ring-brand-accent/40 focus:border-brand-accent transition-all mono-font uppercase"
          />
        </div>

        <button
          type="submit"
          disabled={!inputVal.trim() || isLoading}
          className="workspace-action workspace-action-primary"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-brand-text" />
              <span>Loading script...</span>
            </>
          ) : (
            'Open'
          )}
        </button>
        {activeId && <button type="button" disabled={isLoading} onClick={() => setChangingId(null)} className="px-3 py-2 text-sm text-brand-text">Cancel</button>}
      </form>

      {/* Prefix Discovery Helper */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs text-brand-muted">
        <span className="font-semibold text-brand-text/80">Try an example</span>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => handleQuickSelect('EE01')}
          className="px-2.5 py-1 bg-brand-card hover:bg-brand-card/80 border border-brand-border hover:border-brand-accent/60 text-brand-text rounded-lg transition-colors mono-font text-xs"
        >
          EE01 (English expression)
        </button>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => handleQuickSelect('EG03')}
          className="px-2.5 py-1 bg-brand-card hover:bg-brand-card/80 border border-brand-border hover:border-brand-accent/60 text-brand-text rounded-lg transition-colors mono-font text-xs"
        >
          EG03 (English game)
        </button>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => handleQuickSelect('FR02')}
          className="px-2.5 py-1 bg-brand-card hover:bg-brand-card/80 border border-brand-border hover:border-brand-accent/60 text-brand-text rounded-lg transition-colors mono-font text-xs"
        >
          FR02 (French roleplay)
        </button>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => handleQuickSelect('SF01')}
          className="px-2.5 py-1 bg-brand-card hover:bg-brand-card/80 border border-brand-border hover:border-brand-accent/60 text-brand-text rounded-lg transition-colors mono-font text-xs"
        >
          SF01 (Spanish fun facts)
        </button>
      </div>
    </div>
  );
};

