import React from 'react';
import { Calendar, ChevronDown, FilePenLine, ImagePlus, ListChecks, Text, Upload, type LucideIcon } from 'lucide-react';
import { ActiveTab } from '../types';

export interface NavTabItem {
  id: ActiveTab;
  label: string;
  icon: LucideIcon;
}

const TABS: NavTabItem[] = [
  {
    id: 'script_auditor',
    label: 'Script auditor',
    icon: FilePenLine,
  },
  {
    id: 'description_creation',
    label: 'Title & description',
    icon: Text,
  },
  {
    id: 'id_checklist',
    label: 'ID checklist',
    icon: ListChecks,
  },
  {
    id: 'launch_calendar',
    label: 'Launch calendar',
    icon: Calendar,
  },
  {
    id: 'youtube_upload',
    label: 'YouTube upload',
    icon: Upload,
  },
  {
    id: 'social_media',
    label: 'Social media',
    icon: ImagePlus,
  },
];

interface NavigationTabsProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

export const NavigationTabs: React.FC<NavigationTabsProps> = ({ activeTab, onTabChange }) => {
  const ActiveIcon = (TABS.find((tab) => tab.id === activeTab) ?? TABS[0]).icon;

  return (
    <nav aria-label="Application Tabs" className="min-w-0 w-full md:w-auto md:max-w-full">
      <div className="workspace-nav-picker relative md:hidden" data-section={activeTab}>
        <ActiveIcon className="workspace-nav-picker-icon size-4" aria-hidden="true" />
        <select
          aria-label="Go to section"
          value={activeTab}
          onChange={(event) => onTabChange(event.target.value as ActiveTab)}
          className="workspace-nav-select w-full appearance-none rounded-lg pl-10 pr-10 text-sm font-semibold"
        >
          {TABS.map((tab) => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-brand-muted" aria-hidden="true" />
      </div>
      <div className="workspace-nav-rail hidden overflow-x-auto md:flex md:justify-between xl:justify-start">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => onTabChange(id)}
            className="workspace-tab"
            data-section={id}
          >
            <span className="workspace-tab-symbol" aria-hidden="true"><Icon className="size-4" /></span>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
};
