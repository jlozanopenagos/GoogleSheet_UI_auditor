import React from 'react';
import { Sheet, ExternalLink } from 'lucide-react';
import { ActiveTab, ScriptRecord } from '../types';
import { NavigationTabs } from './NavigationTabs';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  currentScript?: ScriptRecord | null;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, onTabChange, currentScript }) => {
  const sheetUrl = currentScript?.sheet_url;
  const sheetActionClass = 'workspace-action workspace-action-small max-w-full';
  const sheetAction = (
    <>
      <Sheet className="size-3.5" aria-hidden="true" />
      <span className="grid text-left leading-tight">
        <span>Open Google Sheet</span>
        <span className="text-[10px] font-normal text-brand-muted">
          {sheetUrl ? currentScript?.ID : currentScript ? 'No sheet linked' : 'Select a Short first'}
        </span>
      </span>
      <ExternalLink className="hidden size-3.5 sm:inline" aria-hidden="true" />
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-brand-border bg-brand-dark px-4 py-2 sm:px-6">
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-4">
        {/* Brand & Title */}
        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 py-1">
          <img src="/tito-mark.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
          <h1 className="flex flex-col leading-tight">
            <span className="text-sm font-extrabold tracking-tight text-brand-text">LingoVerse</span>
            <span className="text-[11px] font-medium text-brand-muted">Shorts Auditor</span>
          </h1>
        </div>

        <div className="col-span-2 col-start-1 row-start-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1">
          <NavigationTabs activeTab={activeTab} onTabChange={onTabChange} />
        </div>

        <div className="col-start-2 row-start-1 justify-self-end lg:col-start-3">
          {sheetUrl ? (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open Google Sheet for ${currentScript?.ID}`}
              className={sheetActionClass}
            >
              {sheetAction}
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-label={currentScript ? 'Open Google Sheet: no sheet linked to this Short' : 'Open Google Sheet: select a Short first'}
              title={currentScript ? 'No sheet linked to this Short' : 'Select a Short first'}
              className={sheetActionClass}
            >
              {sheetAction}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
