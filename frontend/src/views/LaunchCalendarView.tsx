import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CalendarPlus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileEdit,
  Loader2,
  Trash2,
  Rocket,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  CalendarEntry,
  CalendarPreflightResult,
  CalendarScheduleResult,
  CalendarSummary,
} from '../types';
import {
  checkCalendarId,
  fetchCalendarEntries,
  scheduleCalendarId,
  syncCalendarFromSheets,
  unscheduleCalendarId,
} from '../services/api';
import { isDemoModeBlockedError } from '../demo/config';

const LANGUAGE_ORDER = ['english', 'french', 'spanish', 'italian'] as const;
const TYPE_ORDER = ['fun_facts', 'expression', 'game', 'roleplay'] as const;

const LANG_META: Record<
  string,
  {
    code: string;
    label: string;
    flag: string;
    rowClass: string;
    codeClass: string;
    dotClass: string;
  }
> = {
  english: {
    code: 'EN',
    label: 'English',
    flag: '🇬🇧',
    rowClass: 'bg-brand-scheduled/15 border border-brand-scheduled/30',
    codeClass: 'text-brand-scheduled',
    dotClass: 'bg-brand-scheduled',
  },
  french: {
    code: 'FR',
    label: 'French',
    flag: '🇫🇷',
    rowClass: 'bg-brand-accent/15 border border-brand-accent/30',
    codeClass: 'text-brand-accent',
    dotClass: 'bg-brand-accent',
  },
  spanish: {
    code: 'ES',
    label: 'Spanish',
    flag: '🇪🇸',
    rowClass: 'bg-brand-warning/15 border border-brand-warning/30',
    codeClass: 'text-brand-warning',
    dotClass: 'bg-brand-warning',
  },
  italian: {
    code: 'IT',
    label: 'Italian',
    flag: '🇮🇹',
    rowClass: 'bg-brand-ready/15 border border-brand-ready/30',
    codeClass: 'text-brand-ready',
    dotClass: 'bg-brand-ready',
  },
};

const LANGUAGES = [
  { id: 'all', label: 'All languages', flag: '🌐' },
  { id: 'english', label: 'English', flag: '🇬🇧' },
  { id: 'french', label: 'French', flag: '🇫🇷' },
  { id: 'spanish', label: 'Spanish', flag: '🇪🇸' },
  { id: 'italian', label: 'Italian', flag: '🇮🇹' },
] as const;

const LANG_FLAGS: Record<string, string> = {
  english: '🇬🇧',
  french: '🇫🇷',
  spanish: '🇪🇸',
  italian: '🇮🇹',
};

const TYPE_META: Record<
  string,
  { code: string; label: string; badgeClass: string; dotClass: string }
> = {
  fun_facts: {
    code: 'F',
    label: 'Fun Facts',
    badgeClass: 'bg-brand-card text-brand-text border-brand-accent/60',
    dotClass: 'bg-brand-accent',
  },
  expression: {
    code: 'E',
    label: 'Expression',
    badgeClass: 'bg-brand-scheduled/20 text-brand-scheduled border-brand-scheduled/50',
    dotClass: 'bg-brand-scheduled',
  },
  game: {
    code: 'G',
    label: 'Game',
    badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/50',
    dotClass: 'bg-yellow-400',
  },
  roleplay: {
    code: 'R',
    label: 'Roleplay',
    badgeClass: 'bg-brand-error/20 text-brand-error-ink border-brand-error/50',
    dotClass: 'bg-brand-error',
  },
};

function groupDayEntriesByLanguage(dayItems: CalendarEntry[]) {
  const byLang: Record<string, CalendarEntry[]> = {};
  for (const item of dayItems) {
    const langKey = (item.language || '').toLowerCase();
    if (!byLang[langKey]) byLang[langKey] = [];
    byLang[langKey].push(item);
  }

  const orderedLangs = [
    ...LANGUAGE_ORDER.filter((l) => byLang[l]?.length),
    ...Object.keys(byLang).filter((l) => !(LANGUAGE_ORDER as readonly string[]).includes(l)),
  ];

  return orderedLangs.map((lang) => {
    const sortedItems = [...byLang[lang]].sort((a, b) => {
      const idxA = (TYPE_ORDER as readonly string[]).indexOf(a.video_type);
      const idxB = (TYPE_ORDER as readonly string[]).indexOf(b.video_type);
      const rankA = idxA === -1 ? 99 : idxA;
      const rankB = idxB === -1 ? 99 : idxB;
      return rankA !== rankB ? rankA - rankB : a.id.localeCompare(b.id);
    });
    return {
      lang,
      meta: LANG_META[lang] || {
        code: lang.slice(0, 2).toUpperCase(),
        label: lang,
        flag: '🌐',
        rowClass: 'bg-brand-missing/15 border border-brand-missing/30',
        codeClass: 'text-brand-text',
        dotClass: 'bg-brand-missing',
      },
      items: sortedItems,
    };
  });
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatShortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
}

function formatFullDateHeading(isoDate: string): string {
  const dt = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return `${dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })} · ${formatShortDateLabel(isoDate)}`;
}

interface LaunchCalendarViewProps {
  initialDay?: string | null;
  onConsumeInitialDay?: () => void;
  preferredViewMode?: 'month' | 'week';
  onViewModeChange?: (mode: 'month' | 'week') => void;
  initialScriptId?: string | null;
  onConsumeInitialId?: () => void;
  onOpenIdInTab: (id: string, tab: ActiveTab) => void;
  onCalendarChanged?: () => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

export const LaunchCalendarView: React.FC<LaunchCalendarViewProps> = ({
  initialDay,
  onConsumeInitialDay,
  preferredViewMode,
  onViewModeChange,
  initialScriptId,
  onConsumeInitialId,
  onOpenIdInTab,
  onCalendarChanged,
  onError,
  onSuccess,
}) => {
  const today = useMemo(() => new Date(), []);
  const [viewDate, setViewDate] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [viewMode, setViewMode] = useState<'month' | 'week'>(() => preferredViewMode ?? (window.matchMedia?.('(max-width: 639px)').matches ? 'week' : 'month'));
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');

  // Form / Scheduler state
  const [scheduledHighlight, setScheduledHighlight] = useState<{ date: string; id: string } | null>(null);
  const [schedulerOpen, setSchedulerOpen] = useState(false);
  const scriptIdInputRef = useRef<HTMLInputElement>(null);
  const [scriptIdInput, setScriptIdInput] = useState<string>('');
  const [selectedIsoDate, setSelectedIsoDate] = useState<string>(() => toIsoDate(new Date()));
  const [inspectedIsoDate, setInspectedIsoDate] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isScheduling, setIsScheduling] = useState<boolean>(false);
  const [preflight, setPreflight] = useState<(CalendarPreflightResult | CalendarScheduleResult) & { requires_override?: boolean; requires_readiness?: boolean } | null>(null);

  // Calendar entries state
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [summary, setSummary] = useState<CalendarSummary>({
    total: 0,
    by_language: {},
    by_video_type: {},
    active_day_language_slots: 0,
    fun_fact_days: 0,
    triad_complete_days: 0,
    triad_partial_days: 0,
  });
  const [isLoadingEntries, setIsLoadingEntries] = useState(true);
  const [calendarLoadFailed, setCalendarLoadFailed] = useState(false);
  const calendarRequest = useRef(0);
  const [isSyncingSheets, setIsSyncingSheets] = useState<boolean>(false);

  useEffect(() => {
    if (!scheduledHighlight) return;
    const timeout = window.setTimeout(() => setScheduledHighlight(null), 800);
    return () => window.clearTimeout(timeout);
  }, [scheduledHighlight]);

  const activeMonthKey = useMemo(() => toMonthKey(viewDate), [viewDate]);

  const loadCalendar = async () => {
    const request = ++calendarRequest.current;
    setIsLoadingEntries(true);
    setCalendarLoadFailed(false);
    try {
      const monthParam = viewMode === 'month' ? activeMonthKey : undefined;
      const data = await fetchCalendarEntries(monthParam, selectedLanguage);
      if (request !== calendarRequest.current) return;
      setEntries(data.entries || []);
      setSummary(data.summary);
    } catch {
      if (request === calendarRequest.current) setCalendarLoadFailed(true);
    } finally {
      if (request === calendarRequest.current) setIsLoadingEntries(false);
    }
  };

  const handleSyncFromSheets = async () => {
    setIsSyncingSheets(true);
    try {
      const monthParam = viewMode === 'month' ? activeMonthKey : undefined;
      const data = await syncCalendarFromSheets(monthParam, selectedLanguage);
      setEntries(data.entries || []);
      setSummary(data.summary);
      onCalendarChanged?.();
      if (data.errors && data.errors.length > 0) {
        onError(`Synced ${data.synced_added} new entry(s), with ${data.errors.length} tab warning(s).`);
      } else {
        onSuccess(`Synced from Google Sheets: ${data.synced_added} new entry(s) imported.`);
      }
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Failed to sync Launch Calendar from Google Sheets.');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  useEffect(() => {
    loadCalendar();
  }, [activeMonthKey, viewMode, selectedLanguage]);

  useEffect(() => {
    if (!initialDay) return;
    setSelectedIsoDate(initialDay);
    setViewDate(new Date(initialDay + 'T12:00:00'));
    setInspectedIsoDate(initialDay);
    onConsumeInitialDay?.();
  }, [initialDay]);

  const changeViewMode = (mode: 'month' | 'week') => {
    setViewMode(mode);
    onViewModeChange?.(mode);
  };

  // Accept incoming ID routed from Bingo green/violet cards
  useEffect(() => {
    if (initialScriptId && initialScriptId.trim()) {
      const clean = initialScriptId.trim().toUpperCase();
      setSchedulerOpen(true);
      setScriptIdInput(clean);
      setPreflight(null);
      runCheck(clean, selectedIsoDate);
      onConsumeInitialId?.();
    }
  }, [initialScriptId]);

  const runCheck = async (rawId: string, targetDate: string) => {
    const clean = rawId.trim().toUpperCase();
    if (!clean) {
      onError('Enter a script ID (e.g. EF01, SE02, IG04) to check readiness.');
      return;
    }
    setIsChecking(true);
    try {
      const res = await checkCalendarId(clean, targetDate);
      setPreflight(res);
      setScriptIdInput(res.record.ID);
    } catch (err: any) {
      setPreflight(null);
      onError(err.message || `Could not verify ${clean}.`);
    } finally {
      setIsChecking(false);
    }
  };

  const runSchedule = async (opts?: {
    autoCheckColE?: boolean;
    forceOverride?: boolean;
    overrideDate?: string;
    overrideId?: string;
  }) => {
    const clean = (opts?.overrideId ?? scriptIdInput).trim().toUpperCase();
    const targetDate = opts?.overrideDate ?? selectedIsoDate;
    if (!clean) {
      onError('Enter a script ID (e.g. EF01, SE02) before scheduling.');
      return;
    }

    setIsScheduling(true);
    try {
      const resp = await scheduleCalendarId({
        script_id: clean,
        launch_date: targetDate,
        auto_check_script_ready: Boolean(opts?.autoCheckColE),
        force_override: Boolean(opts?.forceOverride),
        allow_move: true,
      });

      if (!resp.success) {
        if (resp.data) {
          setPreflight(resp.data);
        }
        onError(resp.message || `Could not schedule ${clean}.`);
        return;
      }

      onSuccess(resp.message || `Scheduled ${clean} on ${formatShortDateLabel(targetDate)}.`);
      setPreflight(null);
      setScriptIdInput('');
      await loadCalendar();
      setScheduledHighlight({ date: targetDate, id: clean });
      onCalendarChanged?.();
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || `Failed to schedule ${clean}.`);
    } finally {
      setIsScheduling(false);
    }
  };

  const handleUnschedule = async (entry: CalendarEntry) => {
    try {
      await unscheduleCalendarId(entry.id);
      onSuccess(`Removed ${entry.id} from ${entry.sheet_date}. Its checklist status is Ready.`);
      await loadCalendar();
      onCalendarChanged?.();
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || `Failed to remove ${entry.id}.`);
    }
  };

  // Group entries by YYYY-MM-DD
  const entriesByDate = useMemo(() => {
    const map: Record<string, CalendarEntry[]> = {};
    for (const ent of entries) {
      if (!map[ent.launch_date]) map[ent.launch_date] = [];
      map[ent.launch_date].push(ent);
    }
    return map;
  }, [entries]);

  const inspectedDayItems = useMemo(
    () => (inspectedIsoDate ? entriesByDate[inspectedIsoDate] || [] : []),
    [entriesByDate, inspectedIsoDate]
  );

  const inspectedDayGroups = useMemo(
    () => groupDayEntriesByLanguage(inspectedDayItems),
    [inspectedDayItems]
  );

  const dayDialogRef = useRef<HTMLDivElement>(null);
  const dayTriggerRef = useRef<HTMLButtonElement>(null);
  const scheduleToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dayDialogRef.current;
    if (!inspectedIsoDate || !dialog) return;

    const trigger = dayTriggerRef.current;
    const closeButton = dialog.querySelector<HTMLButtonElement>('[aria-label="Close day details"]');
    closeButton?.focus();

    const keepFocusInside = (event: FocusEvent) => {
      if (event.target instanceof Node && !dialog.contains(event.target)) closeButton?.focus();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setInspectedIsoDate(null);
      }
      if (event.key !== 'Tab') return;

      const controls = dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]');
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener('focusin', keepFocusInside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('focusin', keepFocusInside);
      document.removeEventListener('keydown', handleKeyDown);
      (trigger?.isConnected && !trigger.closest('[hidden]') ? trigger : scheduleToggleRef.current)?.focus();
    };
  }, [inspectedIsoDate]);

  // Build calendar cells for Month or Week grid
  const calendarDays = useMemo(() => {
    if (viewMode === 'week') {
      const anchor = new Date(selectedIsoDate + 'T12:00:00');
      const dayOfWeek = (anchor.getDay() + 6) % 7; // Mon=0 .. Sun=6
      const monday = new Date(anchor);
      monday.setDate(anchor.getDate() - dayOfWeek);
      const out: { date: Date; iso: string; inCurrentMonth: boolean }[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        out.push({ date: d, iso: toIsoDate(d), inCurrentMonth: true });
      }
      return out;
    }

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const cells: { date: Date; iso: string; inCurrentMonth: boolean }[] = [];
    for (let idx = 0; idx < totalCells; idx++) {
      const d = new Date(year, month, 1 - startOffset + idx);
      cells.push({
        date: d,
        iso: toIsoDate(d),
        inCurrentMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [viewDate, viewMode, selectedIsoDate]);

  const monthTitle = useMemo(() => {
    if (viewMode === 'week' && calendarDays.length === 7) {
      const first = calendarDays[0].date;
      const last = calendarDays[6].date;
      return `Week of ${first.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    return viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [viewDate, viewMode, calendarDays]);

  const navigatePrev = () => {
    if (viewMode === 'week') {
      const d = new Date(selectedIsoDate + 'T12:00:00');
      d.setDate(d.getDate() - 7);
      setSelectedIsoDate(toIsoDate(d));
      setViewDate(new Date(d.getFullYear(), d.getMonth(), 1));
    } else {
      setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
    }
  };

  const navigateNext = () => {
    if (viewMode === 'week') {
      const d = new Date(selectedIsoDate + 'T12:00:00');
      d.setDate(d.getDate() + 7);
      setSelectedIsoDate(toIsoDate(d));
      setViewDate(new Date(d.getFullYear(), d.getMonth(), 1));
    } else {
      setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
    }
  };

  const navigateToday = () => {
    const now = new Date();
    setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedIsoDate(toIsoDate(now));
  };

  const todayIso = toIsoDate(today);
  const visibleShortCount = calendarDays.reduce((count, { iso, inCurrentMonth }) => (
    count + (inCurrentMonth ? entriesByDate[iso]?.length ?? 0 : 0)
  ), 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2 className="text-2xl font-bold tracking-tight text-brand-text sm:text-3xl" aria-live="polite">{monthTitle}</h2>
          <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-brand-dark/80 p-1 rounded-xl border border-brand-border">
            <button
              type="button"
              aria-pressed={viewMode === 'month'}
              onClick={() => changeViewMode('month')}
              className="workspace-action workspace-action-choice workspace-action-small"
            >
              Month
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'week'}
              onClick={() => changeViewMode('week')}
              className="workspace-action workspace-action-choice workspace-action-small"
            >
              Week
            </button>
          </div>

          <div className="flex items-center gap-1 bg-brand-dark/80 p-1 rounded-xl border border-brand-border">
            <button
              type="button"
              onClick={navigatePrev}
              className="workspace-action workspace-action-utility workspace-action-small workspace-action-icon"
              aria-label="Previous"
              data-control-hint="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={navigateToday}
              className="workspace-action workspace-action-utility workspace-action-small"
            >
              Today
            </button>
            <button
              type="button"
              onClick={navigateNext}
              className="workspace-action workspace-action-utility workspace-action-small workspace-action-icon"
              aria-label="Next"
              data-control-hint="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
            <button ref={scheduleToggleRef} type="button" aria-expanded={schedulerOpen} aria-controls="launch-scheduler" onClick={() => setSchedulerOpen(!schedulerOpen)} className={schedulerOpen ? "workspace-action" : "workspace-action workspace-action-primary workspace-action-large"}>
              {schedulerOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <CalendarPlus className="h-4 w-4" aria-hidden="true" />}
              {schedulerOpen ? 'Close scheduling form' : 'Schedule a Short'}
        </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-brand-border pt-3">
          <div role="group" aria-label="Filter by language" className="flex flex-wrap items-center gap-1">
            {LANGUAGES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={selectedLanguage === id}
                onClick={() => setSelectedLanguage(id)}
                className="workspace-action workspace-action-choice workspace-action-small"
              >
                {LANG_META[id] && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${LANG_META[id].dotClass}`} />}
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <p role="status" className="text-brand-text/80">
              {isLoadingEntries ? 'Loading calendar…' : calendarLoadFailed ? '' : `${visibleShortCount} ${visibleShortCount === 1 ? 'Short' : 'Shorts'} this ${viewMode}`}
            </p>
            <details className="relative">
              <summary className="cursor-pointer rounded px-2 py-1.5 text-brand-text hover:bg-brand-card">
                {isSyncingSheets ? 'Syncing…' : 'Sheet actions'}
              </summary>
              <div className="absolute left-0 sm:left-auto sm:right-0 z-30 mt-1 w-44 rounded-lg border border-brand-border bg-brand-surface p-1">
                <button type="button" onClick={handleSyncFromSheets} disabled={isSyncingSheets || isLoadingEntries} className="workspace-action workspace-action-utility workspace-action-small workspace-action-menu w-full">Sync from Sheets</button>
                <button type="button" onClick={loadCalendar} disabled={isLoadingEntries} className="workspace-action workspace-action-utility workspace-action-small workspace-action-menu w-full">Refresh</button>
              </div>
            </details>
          </div>
        </div>
      </div>

      <div id="launch-scheduler" hidden={!schedulerOpen}>
      <div className="motion-detail calendar-occupied border border-brand-scheduled/30 rounded-xl p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border/60 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-card border border-brand-border flex items-center justify-center text-brand-accent">
              <Rocket className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-brand-text tracking-tight">
                Schedule a Short
              </h2>
              <p className="text-xs text-brand-text/60">
                A Short needs a script revision, production approval, and a description. Per language, each day allows one Fun Fact or up to three Expression, Game, and Roleplay Shorts.
              </p>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-brand-accent/20 text-brand-accent border border-brand-accent/40">
            Scheduled IDs appear as On calendar in the ID checklist
          </span>
        </div>

        {/* Input Controls */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSchedule();
          }}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4 flex flex-col gap-1">
            <label htmlFor="launch-script-id" className="text-[11px] font-bold uppercase tracking-wider text-brand-text/60">
              Script ID to Launch
            </label>
            <input
              id="launch-script-id"
              ref={scriptIdInputRef}
              type="text"
              value={scriptIdInput}
              onChange={(e) => setScriptIdInput(e.target.value.toUpperCase())}
              placeholder="e.g. EF01, EE12, SR05..."
              className="w-full px-3.5 py-2.5 bg-brand-input border border-brand-border focus:border-brand-accent rounded-xl text-sm font-bold text-brand-text placeholder-brand-muted focus:ring-2 focus:ring-brand-accent/30 mono-font uppercase"
            />
          </div>

          <div className="md:col-span-3 flex flex-col gap-1">
            <label htmlFor="launch-date" className="text-[11px] font-bold uppercase tracking-wider text-brand-text/60 flex items-center justify-between">
              <span>Publish date</span>
              <span className="mono-font text-brand-accent">{formatShortDateLabel(selectedIsoDate)}</span>
            </label>
            <input
              id="launch-date"
              type="date"
              value={selectedIsoDate}
              onChange={(e) => {
                setSelectedIsoDate(e.target.value);
                if (scriptIdInput.trim()) {
                  runCheck(scriptIdInput, e.target.value);
                }
              }}
              className="w-full px-3.5 py-2.5 bg-brand-input border border-brand-border focus:border-brand-accent rounded-xl text-sm font-semibold text-brand-text focus:ring-2 focus:ring-brand-accent/30 mono-font"
            />
          </div>

          <div className="md:col-span-5 flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => runCheck(scriptIdInput, selectedIsoDate)}
              disabled={isChecking || isScheduling || !scriptIdInput.trim()}
              className="workspace-action flex-1"
            >
              {isChecking ? <Loader2 className="w-4 h-4 animate-spin text-brand-accent" /> : <ShieldCheck className="w-4 h-4 text-brand-accent" />}
              <span>Preview readiness</span>
            </button>

            <button
              type="submit"
              disabled={isScheduling || isChecking || !scriptIdInput.trim()}
              className="workspace-action workspace-action-primary workspace-action-large flex-1"
            >
              {isScheduling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{preflight?.readiness.readiness_ok && preflight.cadence.cadence_ok ? 'Confirm schedule' : 'Add to Calendar'}</span>
            </button>
          </div>
        </form>

        <p className="text-sm text-brand-text/80">
          {preflight
            ? 'Review readiness and any publishing warnings below before confirming.'
            : 'Preview readiness checks for issues. Add to Calendar checks and saves the date if the Short is ready.'}
        </p>

        {/* Live Readiness & Daily Cadence Diagnostic Panel */}
        {preflight && (
          <div className="mt-1 bg-brand-card/90 border border-brand-border rounded-2xl p-4 flex flex-col gap-3 animate-slideDown">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-extrabold mono-font bg-brand-card text-brand-text border border-brand-accent/40">
                  {preflight.record.ID}
                </span>
                <span className="text-xs font-bold text-brand-text">
                  {LANG_FLAGS[preflight.record.language] || ''} {preflight.record.language} ·{' '}
                  {preflight.record.video_type.replace('_', ' ')}
                </span>
                {preflight.record.expression && (
                  <span className="text-xs text-brand-text/70 truncate max-w-md">
                    "{preflight.record.expression}"
                  </span>
                )}
              </div>

              <span className="text-xs mono-font text-brand-accent font-semibold">
                Target: {preflight.sheet_date || formatShortDateLabel(selectedIsoDate)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Check 1: Column D */}
              <div
                className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  preflight.readiness.has_script_changed
                    ? 'bg-brand-ready/10 border-brand-ready/40 text-brand-ready'
                    : 'bg-brand-error/15 border-brand-error/40 text-brand-error-ink'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {preflight.readiness.has_script_changed ? (
                    <CheckCircle2 className="w-4 h-4 text-brand-ready shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-brand-error-ink shrink-0" />
                  )}
                  <span>Col D Script Revision</span>
                </div>
                {!preflight.readiness.has_script_changed && (
                  <button
                    type="button"
                    onClick={() => onOpenIdInTab(preflight.record.ID, 'script_auditor')}
                    className="px-2 py-1 bg-brand-error/30 hover:bg-brand-error/50 rounded-lg text-[10px] font-bold cursor-pointer flex items-center gap-1"
                  >
                    <FileEdit className="w-3 h-3" />
                    Fix
                  </button>
                )}
              </div>

              {/* Check 2: Column E */}
              <div
                className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  preflight.readiness.script_ready
                    ? 'bg-brand-ready/10 border-brand-ready/40 text-brand-ready'
                    : 'bg-brand-warning/15 border-brand-warning/40 text-brand-warning'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {preflight.readiness.script_ready ? (
                    <CheckCircle2 className="w-4 h-4 text-brand-ready shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-brand-warning shrink-0" />
                  )}
                  <span>Col E Script Checked</span>
                </div>
                {!preflight.readiness.script_ready && !preflight.readiness.can_auto_check_col_e && (
                  <button
                    type="button"
                    onClick={() => onOpenIdInTab(preflight.record.ID, 'script_auditor')}
                    className="px-2 py-1 bg-brand-warning/30 hover:bg-brand-warning/50 rounded-lg text-[10px] font-bold cursor-pointer"
                  >
                    Check
                  </button>
                )}
              </div>

              {/* Check 3: Column I */}
              <div
                className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  preflight.readiness.has_short_description
                    ? 'bg-brand-ready/10 border-brand-ready/40 text-brand-ready'
                    : 'bg-brand-error/15 border-brand-error/40 text-brand-error-ink'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {preflight.readiness.has_short_description ? (
                    <CheckCircle2 className="w-4 h-4 text-brand-ready shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-brand-error-ink shrink-0" />
                  )}
                  <span>Col I SEO Description</span>
                </div>
                {!preflight.readiness.has_short_description && (
                  <button
                    type="button"
                    onClick={() => onOpenIdInTab(preflight.record.ID, 'description_creation')}
                    className="px-2 py-1 bg-brand-error/30 hover:bg-brand-error/50 rounded-lg text-[10px] font-bold cursor-pointer flex items-center gap-1"
                  >
                    Create
                  </button>
                )}
              </div>

              {/* Check 4: Per-language daily cadence */}
              <div
                className={`p-2.5 rounded-xl border text-xs flex items-center gap-1.5 font-semibold ${
                  preflight.cadence.cadence_ok
                    ? 'bg-brand-ready/10 border-brand-ready/40 text-brand-ready'
                    : 'bg-brand-warning/15 border-brand-warning/40 text-brand-warning'
                }`}
              >
                {preflight.cadence.cadence_ok ? (
                  <CheckCircle2 className="w-4 h-4 text-brand-ready shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-brand-warning shrink-0" />
                )}
                <span>
                  {preflight.cadence.cadence_ok
                    ? `Cadence OK (${preflight.record.language})`
                    : 'Daily Cadence Warning'}
                </span>
              </div>
            </div>

            {/* Actionable Resolution Shortcuts */}
            {(preflight.cadence.warnings.length > 0 ||
              preflight.cadence.move_note ||
              preflight.readiness.can_auto_check_col_e) && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-brand-border/60">
                <div className="flex flex-col gap-1 text-xs">
                  {preflight.cadence.move_note && (
                    <span className="text-brand-accent font-semibold">{preflight.cadence.move_note}</span>
                  )}
                  {preflight.cadence.warnings.map((w, i) => (
                    <span key={i} className="text-brand-warning flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {w}
                    </span>
                  ))}
                  {preflight.readiness.can_auto_check_col_e && (
                    <span className="text-brand-warning">
                      Column D script and Column I description are both ready — only Column E (`script_ready`) is unchecked.
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {preflight.readiness.can_auto_check_col_e && (
                    <button
                      type="button"
                      disabled={isScheduling}
                      onClick={() => runSchedule({ autoCheckColE: true })}
                      className="px-3.5 py-2 bg-brand-ready/80 hover:bg-brand-ready text-brand-on-accent rounded-xl text-xs font-bold shadow cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Check Column E & Add to Calendar</span>
                    </button>
                  )}

                  {!preflight.cadence.cadence_ok &&
                    (preflight.readiness.readiness_ok || preflight.readiness.can_auto_check_col_e) && (
                      <button
                        type="button"
                        disabled={isScheduling}
                        onClick={() =>
                          runSchedule({
                            autoCheckColE: preflight.readiness.can_auto_check_col_e,
                            forceOverride: true,
                          })
                        }
                        className="px-3.5 py-2 bg-brand-warning/80 hover:bg-brand-warning text-brand-on-accent rounded-xl text-xs font-bold shadow cursor-pointer flex items-center gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Force schedule anyway</span>
                      </button>
                    )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      </div>

      {calendarLoadFailed && (
        <div className="flex flex-wrap items-center gap-3 border border-brand-border px-4 py-3">
          <p role="alert" className="text-sm">Couldn’t load the calendar.</p>
          <button type="button" onClick={loadCalendar} className="workspace-action">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}
      <section hidden={calendarLoadFailed} aria-label={viewMode === 'month' ? 'Month calendar' : 'Week calendar'} className="rounded-xl border border-brand-border bg-brand-surface">
        <div aria-hidden="true" className={`grid-cols-7 border-b border-brand-border ${viewMode === 'week' ? 'hidden lg:grid' : 'grid'}`}>
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-1.5 sm:py-2 px-0.5 text-center text-[11px] sm:text-xs font-semibold text-brand-text/80 truncate">{day}</div>
          ))}
        </div>
        <div className={`grid gap-px bg-brand-border ${viewMode === 'month' ? 'grid-cols-7' : 'grid-cols-1 lg:grid-cols-7'}`}>
          {calendarDays.map(({ date, iso, inCurrentMonth }) => {
            const dayItems = entriesByDate[iso] || [];
            const isToday = iso === todayIso;
            const monthMode = viewMode === 'month';
            const dateLabel = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

            return (
              <div
                key={iso}
                className={`group/day min-w-0 ${monthMode ? 'min-h-[64px] sm:min-h-[92px]' : 'lg:min-h-[140px]'} ${!inCurrentMonth ? 'bg-brand-dark' : isToday ? 'calendar-today' : dayItems.length > 0 ? 'calendar-occupied' : 'bg-brand-surface'}`}
              >
                <div className="relative">
                  {scheduledHighlight?.date === iso && dayItems.some((item) => item.id === scheduledHighlight.id) && (
                    <span
                      aria-hidden="true"
                      className="motion-scheduled"
                    />
                  )}
                  <button
                    type="button"
                    data-testid={`calendar-day-${iso}`}
                    aria-label={`${dateLabel}, ${dayItems.length} ${dayItems.length === 1 ? 'Short' : 'Shorts'}. View day details`}
                    aria-current={isToday ? 'date' : undefined}
                    onClick={(event) => {
                      dayTriggerRef.current = event.currentTarget;
                      setSelectedIsoDate(iso);
                      setInspectedIsoDate(iso);
                    }}
                    className={`flex w-full flex-col items-stretch justify-start text-left hover:bg-brand-card ${monthMode ? 'min-h-[64px] px-1 pb-1.5 pt-1 sm:min-h-[92px] sm:px-3 sm:pb-2 sm:pt-1.5' : 'px-3 py-2'} ${inCurrentMonth ? 'text-brand-text' : 'text-brand-text/60'}`}
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pr-1 sm:pr-6">
                      <span className={`inline-grid h-5 min-w-5 sm:h-6 sm:min-w-6 place-items-center rounded-md px-1 text-xs sm:text-sm font-semibold tabular-nums ${isToday ? 'bg-brand-card text-brand-accent ring-1 ring-brand-accent/60' : ''}`}>
                        {date.getDate()}
                      </span>
                      {!monthMode && <span className="text-sm font-semibold lg:hidden">{dateLabel}</span>}
                      {dayItems.length > 0 && <span className="text-[11px] font-semibold tabular-nums text-brand-text/80">{dayItems.length}<span className="hidden xl:inline"> {dayItems.length === 1 ? 'Short' : 'Shorts'}</span></span>}
                    </span>
                    {monthMode && (
                      <span className="mt-1 flex flex-wrap items-center gap-1 sm:grid sm:grid-cols-2 sm:gap-1">
                        {groupDayEntriesByLanguage(dayItems).map(({ lang, meta, items }) => (
                          <span key={lang} data-testid={`day-${iso}-lang-${meta.code}`} title={`${meta.label}: ${items.length} ${items.length === 1 ? 'Short' : 'Shorts'}`} className={`flex min-w-0 items-center justify-center gap-1 rounded p-0.5 text-[10px] font-semibold leading-none sm:justify-between sm:px-1.5 sm:py-0.5 sm:text-[11px] ${meta.rowClass} ${meta.codeClass}`}>
                            <span aria-hidden="true" className={`h-2 w-2 rounded-full sm:hidden ${meta.dotClass}`} />
                            <span className="hidden sm:inline">{meta.code}</span>
                            <span className="hidden sm:inline tabular-nums">{items.length}</span>
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Schedule a Short on ${dateLabel}`}
                    title={`Select ${formatShortDateLabel(iso)} to schedule`}
                    onClick={() => {
                      setSelectedIsoDate(iso);
                      setSchedulerOpen(true);
                      requestAnimationFrame(() => scriptIdInputRef.current?.focus());
                    }}
                    className={`${monthMode ? 'hidden sm:inline-flex' : 'inline-flex'} absolute right-1 top-1.5 h-7 w-7 items-center justify-center rounded text-brand-text/80 hover:bg-brand-card hover:text-brand-text lg:opacity-0 lg:group-hover/day:opacity-100 lg:group-focus-within/day:opacity-100`}
                  ><Plus className="h-4 w-4" /></button>
                </div>

                {!monthMode && (
                  <div className="grid gap-3 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-1">
                    {groupDayEntriesByLanguage(dayItems).map(({ lang, meta, items }) => (
                      <div key={lang} data-testid={`day-${iso}-lang-${meta.code}`} className={`min-w-0 rounded-lg px-2 py-1.5 ${meta.rowClass}`}>
                        <h3 className={`flex items-center gap-1.5 text-xs font-semibold ${meta.codeClass}`}>
                          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${meta.dotClass}`} />{meta.label}
                        </h3>
                        <ul className="mt-1 space-y-0.5">
                          {items.map((item) => {
                            const format = TYPE_META[item.video_type];
                            return (
                              <li key={item.id} className="flex min-w-0 items-center gap-0.5">
                                <button type="button" onClick={() => onOpenIdInTab(item.id, 'script_auditor')} aria-label={`${item.id} · ${TYPE_META[item.video_type]?.label || item.video_type}`} title={item.expression || item.id} className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-0.5 py-1 text-left text-xs hover:bg-brand-dark/60">
                                  {format && <span aria-hidden="true" className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded border text-[9px] font-bold ${format.badgeClass}`}>{format.code}</span>}
                                  <span className="min-w-0">
                                    <span className="font-semibold text-brand-text">{item.id}</span>
                                    <span className="text-brand-text/85"> · {format?.label || item.video_type}</span>
                                  </span>
                                </button>
                                <button type="button" aria-label={`Unschedule ${item.id}`} onClick={() => handleUnschedule(item)} className="workspace-action workspace-action-danger workspace-action-small workspace-action-icon lg:opacity-0 lg:group-hover/day:opacity-100 lg:group-focus-within/day:opacity-100">
                                  <X className="h-3 w-3" />
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                    {dayItems.length === 0 && <p className="text-xs text-brand-text/70">No Shorts scheduled</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <details hidden={calendarLoadFailed || isLoadingEntries} className="border-t border-brand-border pt-3 text-sm text-brand-text/85">
        <summary className="w-fit cursor-pointer rounded px-1 py-1 font-semibold text-brand-text">Publishing stats</summary>
        <p className="mt-2 text-xs text-brand-text/75">{viewMode === 'month' ? monthTitle : 'All dates'} · {LANGUAGES.find(({ id }) => id === selectedLanguage)?.label}</p>
        <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ['Shorts on calendar', summary.total],
            ['Fun Fact days', summary.fun_fact_days],
            ['Complete publishing days', summary.triad_complete_days],
            ['Partially filled days', summary.triad_partial_days],
          ].map(([label, value]) => (
            <div key={label} className="border-t border-brand-border pt-2">
              <dt className="text-xs">{label}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-brand-text">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-brand-text/75">A complete day has one Expression, one Game, and one Roleplay for a language.</p>
      </details>

      {/* Centered Click-to-Inspect Day Detail Pop-up Modal */}
      {inspectedIsoDate && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 motion-appear"
          onClick={() => setInspectedIsoDate(null)}
        >
          <div
            ref={dayDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Day details for ${formatShortDateLabel(inspectedIsoDate)}`}
            onClick={(e) => e.stopPropagation()}
            className="motion-detail w-full max-w-3xl max-h-[92dvh] sm:max-h-[85vh] overflow-y-auto bg-brand-surface border border-brand-border rounded-2xl p-3.5 sm:p-5 flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border/60 pb-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base font-extrabold text-brand-text">
                  {formatFullDateHeading(inspectedIsoDate)}
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold mono-font bg-brand-card text-brand-accent border border-brand-border">
                  {inspectedDayItems.length} scheduled
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIsoDate(inspectedIsoDate);
                    setInspectedIsoDate(null);
                    setSchedulerOpen(true);
                    requestAnimationFrame(() => scriptIdInputRef.current?.focus());
                  }}
                  className="workspace-action workspace-action-primary workspace-action-large"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Schedule ID on this day</span>
                </button>
                <button
                  type="button"
                  aria-label="Close day details"
                  onClick={() => setInspectedIsoDate(null)}
                  className="p-1.5 rounded-xl bg-brand-card hover:bg-brand-dark border border-brand-border text-brand-text hover:text-brand-text cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {inspectedDayGroups.length === 0 ? (
              <div className="py-8 text-center flex flex-col items-center gap-2">
                <p className="text-sm font-semibold text-brand-text/70">
                  No videos scheduled for this day yet.
                </p>
                <p className="text-xs text-brand-text/45">
                  Click "Schedule ID on this day" above to add a script to this date.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {inspectedDayGroups.map(({ lang, meta: lmeta, items }) => (
                  <div key={lang} className={`rounded-xl p-3 flex flex-col gap-2 ${lmeta.rowClass}`}>
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-extrabold mono-font ${lmeta.codeClass}`}
                      >
                        <span>{lmeta.flag}</span>
                        <span>
                          {lmeta.label} ({items.length})
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      {items.map((item) => {
                        const tmeta = TYPE_META[item.video_type] || {
                          code: '?',
                          label: item.video_type,
                          badgeClass: 'bg-brand-missing/30 text-brand-text border-brand-missing/40',
                          dotClass: 'bg-brand-missing',
                        };
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-brand-dark/85 border border-white/10"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border mono-font shrink-0 ${tmeta.badgeClass}`}
                              >
                                {tmeta.code}
                              </span>
                              <span className="text-xs font-extrabold mono-font text-brand-text shrink-0">
                                {item.id}
                              </span>
                              <span className="text-xs text-brand-text/75 truncate">
                                {item.expression || 'Untitled script'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectedIsoDate(null);
                                  onOpenIdInTab(item.id, 'script_auditor');
                                }}
                                className="px-2 py-1 rounded-lg bg-brand-surface hover:bg-brand-card border border-brand-border text-[11px] font-semibold text-brand-accent cursor-pointer"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                className="workspace-action workspace-action-small"
                                onClick={() => {
                                  setScriptIdInput(item.id);
                                  setSelectedIsoDate(item.launch_date);
                                  setPreflight(null);
                                  setInspectedIsoDate(null);
                                  setSchedulerOpen(true);
                                  requestAnimationFrame(() => scriptIdInputRef.current?.form?.querySelector<HTMLInputElement>('input[type="date"]')?.focus());
                                }}
                              >
                                Move to another date
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${item.id} from calendar`}
                                title={`Unschedule ${item.id}`}
                                onClick={() => handleUnschedule(item)}
                                className="workspace-action workspace-action-danger workspace-action-small workspace-action-icon"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
