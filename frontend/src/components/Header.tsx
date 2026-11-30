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
  // Format language and video type for display with clean capitalization
  const formatSheetLabel = (record: ScriptRecord) => {
    const lang = record.language ? record.language.charAt(0).toUpperCase() + record.language.slice(1).toLowerCase() : '';
    const vtype = record.video_type ? record.video_type.replace('_', ' ').toLowerCase() : '';
    return `${lang} ${vtype}`;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-brand-border bg-brand-dark px-4 pt-2 sm:px-6">
      <div className="max-w-7xl mx-auto flex flex-col items-start gap-1 lg:flex-row lg:items-center lg:gap-4">
        {/* Brand & Title */}
        <div className="flex shrink-0 items-center gap-2 py-1">
          <img src="/tito-mark.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
          <h1 className="flex flex-col leading-tight">
            <span className="text-sm font-extrabold tracking-tight text-brand-text">LingoVerse</span>
            <span className="text-[11px] font-medium text-brand-muted">Shorts Auditor</span>
          </h1>
        </div>

        {/* Tab Navigation Controls (Modular Component) */}
        <NavigationTabs activeTab={activeTab} onTabChange={onTabChange} />

        {/* Current Active Sheet Link */}
        {activeTab !== 'script_auditor' && currentScript?.sheet_url && (
          <a
            href={currentScript.sheet_url}
            target="_blank"
            rel="noopener noreferrer"
            className="workspace-action workspace-action-link workspace-action-small workspace-action-desktop shrink-0"
          >
            <Sheet className="w-3.5 h-3.5 text-brand-accent" />
            <span>Open {formatSheetLabel(currentScript)} sheet</span>
            <ExternalLink className="w-3 h-3 text-brand-muted" />
          </a>
        )}
      </div>
    </header>
  );
};
