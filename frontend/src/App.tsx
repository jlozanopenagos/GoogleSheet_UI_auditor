import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { IdSearchBar } from './components/IdSearchBar';
import { NotificationToast } from './components/NotificationToast';
import { DemoWelcomeModal } from './components/DemoWelcomeModal';
import { LocalOnlyActionModal } from './components/LocalOnlyActionModal';
import { ScriptAuditorView } from './views/ScriptAuditorView';
import { DescriptionCreationView } from './views/DescriptionCreationView';
import { IdChecklistView } from './views/IdChecklistView';
import { LaunchCalendarView } from './views/LaunchCalendarView';
import { YouTubeUploadView } from './views/YouTubeUploadView';
import { SocialMediaView } from './views/SocialMediaView';
import { ActiveTab, ScriptRecord } from './types';
import { fetchScriptById } from './services/api';
import {
  DEMO_DEFAULT_SCRIPT_ID,
  DEMO_WELCOME_SESSION_KEY,
  DemoBlockedEvent,
  IS_DEMO_MODE,
  isDemoModeBlockedError,
  subscribeDemoBlockedAction,
} from './demo/config';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('script_auditor');
  const [currentScript, setCurrentScript] = useState<ScriptRecord | null>(null);
  const [calendarTargetId, setCalendarTargetId] = useState<string | null>(null);
  const [calendarTargetDate, setCalendarTargetDate] = useState<string | null>(null);
  const [calendarMode, setCalendarMode] = useState<'month' | 'week' | undefined>(() => {
    const saved = sessionStorage.getItem('launch-calendar-view');
    return saved === 'month' || saved === 'week' ? saved : undefined;
  });
  const [metadataTarget, setMetadataTarget] = useState<'title' | 'description' | null>(null);
  const [calendarVersion, setCalendarVersion] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [hasDraft, setHasDraft] = useState(false);
  const [showDemoWelcome, setShowDemoWelcome] = useState<boolean>(() => {
    if (!IS_DEMO_MODE) return false;
    try {
      return sessionStorage.getItem(DEMO_WELCOME_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [blockedDemoEvent, setBlockedDemoEvent] = useState<DemoBlockedEvent | null>(null);

  useEffect(() => {
    if (!IS_DEMO_MODE) return;
    return subscribeDemoBlockedAction((evt) => {
      setBlockedDemoEvent(evt);
    });
  }, []);

  useEffect(() => {
    if (!IS_DEMO_MODE) return;
    handleSearch(DEMO_DEFAULT_SCRIPT_ID, 'script_auditor');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dismissDemoWelcome = () => {
    setShowDemoWelcome(false);
    try {
      sessionStorage.setItem(DEMO_WELCOME_SESSION_KEY, '1');
    } catch {
      // ignore storage failure
    }
  };

  useEffect(() => {
    if (!hasDraft) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDraft]);

  const mayLeave = () => !hasDraft || window.confirm('Discard unsaved changes? Choose Cancel to keep editing.');

  const changeTab = (tab: ActiveTab) => {
    if (tab === activeTab) return true;
    if (!mayLeave()) return false;
    setHasDraft(false);
    setActiveTab(tab);
    setNotification(null);
    return true;
  };

  const handleSearch = async (id: string, targetTab = activeTab) => {
    if (currentScript?.ID === id.trim().toUpperCase()) return true;
    if (!mayLeave()) return false;
    setIsLoading(true);
    setNotification(null);

    try {
      const record = await fetchScriptById(id);
      setHasDraft(false);
      setCurrentScript(record);
      if (targetTab === 'script_auditor' || targetTab === 'description_creation') return true;
      const lang = record.language ? record.language.charAt(0).toUpperCase() + record.language.slice(1).toLowerCase() : '';
      const vtype = record.video_type ? record.video_type.replace('_', ' ').toLowerCase() : '';
      setNotification({
        type: 'success',
        message: `Successfully loaded ${record.ID} (${lang} · ${vtype}) from Google Sheets.`,
      });
      return true;
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return false;
      setNotification({
        type: 'error',
        message: err.message || `Could not find script ID '${id}'.`,
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectIdFromMatrix = async (id: string, targetTab?: ActiveTab, field?: 'title' | 'description') => {
    if (!changeTab(targetTab || 'script_auditor')) return;
    if (await handleSearch(id, targetTab || 'script_auditor')) setMetadataTarget(field ?? null);
  };

  const handleScheduleInCalendar = (id: string) => {
    if (changeTab('launch_calendar')) setCalendarTargetId(id.trim().toUpperCase());
  };

  const handleViewCalendarDay = (date: string) => {
    if (changeTab('launch_calendar')) setCalendarTargetDate(date);
  };

  const handleOpenIdFromCalendar = async (id: string, targetTab: ActiveTab) => {
    if (!changeTab(targetTab)) return;
    await handleSearch(id, targetTab);
  };

  const handleScriptUpdated = (updated: ScriptRecord) => {
    setCurrentScript((current) => current?.ID === updated.ID ? updated : current);
  };

  const handleError = (message: string) => {
    setNotification({ type: 'error', message });
  };

  const handleSuccess = (message: string) => {
    setNotification({ type: 'success', message });
  };

  return (
    <div className="min-h-screen bg-brand-dark flex flex-col text-brand-text">
      {/* Top Application Header with Modular Navigation */}
      <Header
        activeTab={activeTab}
        onTabChange={changeTab}
        currentScript={currentScript}
        onOpenDemoInfo={IS_DEMO_MODE ? () => setShowDemoWelcome(true) : undefined}
      />

      {IS_DEMO_MODE && (
        <>
          <DemoWelcomeModal open={showDemoWelcome} onClose={dismissDemoWelcome} />
          <LocalOnlyActionModal event={blockedDemoEvent} onClose={() => setBlockedDemoEvent(null)} />
        </>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4">
        {/* Universal ID Search Bar: shown on Script Auditor & Description Creator tabs */}
        {activeTab !== 'id_checklist' && activeTab !== 'launch_calendar' && activeTab !== 'social_media' && (!currentScript || (activeTab !== 'script_auditor' && activeTab !== 'description_creation')) && (
          <IdSearchBar
            onSearch={handleSearch}
            isLoading={isLoading}
            activeId={currentScript?.ID}
          />
        )}

        {/* Global Notifications */}
        {notification && (
          <NotificationToast
            type={notification.type}
            message={notification.message}
            onClose={() => setNotification(null)}
          />
        )}

        {/* Dynamic Tab Views */}
        {activeTab === 'script_auditor' && (
          <ScriptAuditorView
            key={currentScript?.ID}
            script={currentScript}
            recordLookup={currentScript && (
              <IdSearchBar onSearch={handleSearch} isLoading={isLoading} activeId={currentScript.ID} inRecordHeader />
            )}
            onDraftChange={setHasDraft}
            onScriptUpdated={handleScriptUpdated}
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}

        {activeTab === 'description_creation' && (
          <DescriptionCreationView
            focusField={metadataTarget}
            onFocusFieldConsumed={() => setMetadataTarget(null)}
            key={currentScript?.ID}
            script={currentScript}
            recordLookup={currentScript && (
              <IdSearchBar onSearch={handleSearch} isLoading={isLoading} activeId={currentScript.ID} inRecordHeader />
            )}
            onDraftChange={setHasDraft}
            onScriptUpdated={handleScriptUpdated}
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}

        {activeTab === 'id_checklist' && (
          <IdChecklistView
            onSelectId={handleSelectIdFromMatrix}
            onScheduleInCalendar={handleScheduleInCalendar}
            onViewCalendarDay={handleViewCalendarDay}
            calendarVersion={calendarVersion}
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}

        {activeTab === 'launch_calendar' && (
          <LaunchCalendarView
            initialScriptId={calendarTargetId}
            initialDay={calendarTargetDate}
            onConsumeInitialDay={() => setCalendarTargetDate(null)}
            preferredViewMode={calendarMode}
            onViewModeChange={(mode) => {
              setCalendarMode(mode);
              sessionStorage.setItem('launch-calendar-view', mode);
            }}
            onConsumeInitialId={() => setCalendarTargetId(null)}
            onOpenIdInTab={handleOpenIdFromCalendar}
            onCalendarChanged={() => setCalendarVersion((v) => v + 1)}
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}

        {activeTab === 'youtube_upload' && (
          <YouTubeUploadView
            script={currentScript}
            onOpenTab={changeTab}
            onEditMetadata={(field) => {
              if (changeTab('description_creation')) setMetadataTarget(field);
            }}
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}

        {activeTab === 'social_media' && (
          <SocialMediaView
            script={currentScript}
            onError={handleError}
            onSuccess={handleSuccess}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-brand-border bg-brand-dark py-4 text-center text-xs text-brand-text/60 space-y-1">
        <div>
          Lingoverse Shorts Studio (GoogleSheet UI Auditor) · Powered by YouTube API Services
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-brand-text/50">
          <a
            href="https://github.com/jlozanopenagos/GoogleSheet_UI_auditor/blob/main/PRIVACY_POLICY.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-accent hover:underline"
          >
            Privacy Policy
          </a>
          <span>·</span>
          <a
            href="https://github.com/jlozanopenagos/GoogleSheet_UI_auditor/blob/main/TERMS_OF_SERVICE.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-accent hover:underline"
          >
            Terms of Service
          </a>
          <span>·</span>
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-brand-text hover:underline"
          >
            YouTube Terms of Service
          </a>
          <span>·</span>
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-brand-text hover:underline"
          >
            Google Privacy Policy
          </a>
        </div>
      </footer>
    </div>
  );
};

export default App;
