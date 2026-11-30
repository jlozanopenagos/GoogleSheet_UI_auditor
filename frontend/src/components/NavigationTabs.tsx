import React from 'react';
import { Calendar, FilePenLine, ListChecks, Text, Upload, type LucideIcon } from 'lucide-react';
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
];

interface NavigationTabsProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

export const NavigationTabs: React.FC<NavigationTabsProps> = ({ activeTab, onTabChange }) => {
  return (
    <nav
      aria-label="Application Tabs"
      className="flex min-w-0 max-w-full overflow-x-auto px-1 py-1"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onTabChange(tab.id)}
            className="workspace-tab"
            data-section={tab.id}
          >
            <Icon className="workspace-tab-icon" aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
