import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  RefreshCw,
  Search,
  Filter,
  ExternalLink,
  Layers,
  FileText,
  FileEdit,
  AlertCircle,
  Calendar,
  Rocket,
} from 'lucide-react';
import { MatrixItem, MatrixCategoryData, ActiveTab } from '../types';
import { fetchMatrixCategory } from '../services/api';

const STATUS_PRESENTATION = {
  violet: { label: 'Launched', icon: Calendar },
  green: { label: 'Ready', icon: CheckCircle2 },
  yellow: { label: 'Script only', icon: FileText },
  grey: { label: 'No script', icon: Circle },
} satisfies Record<MatrixItem['status'], { label: string; icon: typeof Circle }>;

const LANGUAGES = [
  { id: 'english', label: 'English', flag: '🇬🇧' },
  { id: 'french', label: 'French', flag: '🇫🇷' },
  { id: 'spanish', label: 'Spanish', flag: '🇪🇸' },
  { id: 'italian', label: 'Italian', flag: '🇮🇹' },
] as const;

const VIDEO_TYPES = [
  { id: 'expression', label: 'Expression', code: 'E' },
  { id: 'game', label: 'Game', code: 'G' },
  { id: 'roleplay', label: 'Roleplay', code: 'R' },
  { id: 'fun_facts', label: 'Fun Facts', code: 'F' },
] as const;

interface IdChecklistViewProps {
  onSelectId: (id: string, targetTab?: ActiveTab) => void;
  onScheduleInCalendar?: (id: string) => void;
  calendarVersion?: number;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

export const IdChecklistView: React.FC<IdChecklistViewProps> = ({
  onSelectId,
  onScheduleInCalendar,
  calendarVersion = 0,
}) => {
  const [selectedLanguage, setSelectedLanguage] = useState<string>('english');
  const [selectedType, setSelectedType] = useState<string>('expression');

  // Matrix state & memory cache
  const [items, setItems] = useState<MatrixItem[]>([]);
  const [sheetUrl, setSheetUrl] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const matrixRequest = useRef(0);
  const [cache, setCache] = useState<Record<string, MatrixCategoryData>>({});

  // Active / Selected tile for quick inspection popover
  const [activeTileId, setActiveTileId] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'violet' | 'green' | 'yellow' | 'grey'>('all');

  // Fetch or load from cache
  const loadCategory = async (lang: string, vtype: string, forceRefresh = false) => {
    const request = ++matrixRequest.current;
    setLoadFailed(false);
    setActiveTileId(null);
    const key = `${lang}_${vtype}`;
    if (!forceRefresh && cache[key]) {
      setItems(cache[key].items);
      setSheetUrl(cache[key].sheet_url || '');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const data = await fetchMatrixCategory(lang, vtype);
      if (matrixRequest.current !== request) return;
      setItems(data.items);
      setSheetUrl(data.sheet_url || '');
      setCache((prev) => ({ ...prev, [key]: data }));
    } catch {
      if (matrixRequest.current === request) setLoadFailed(true);
    } finally {
      if (matrixRequest.current === request) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCategory(selectedLanguage, selectedType);
  }, [selectedLanguage, selectedType]);

  // Invalidate cache and refresh active category whenever Launch Calendar changes
  useEffect(() => {
    if (calendarVersion > 0) {
      setCache({});
      loadCategory(selectedLanguage, selectedType, true);
    }
  }, [calendarVersion]);

  // Filtered items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Status filter
      if (filterStatus === 'violet' && item.status !== 'violet') return false;
      if (filterStatus === 'green' && item.status !== 'green') return false;
      if (filterStatus === 'yellow' && item.status !== 'yellow') return false;
      if (filterStatus === 'grey' && item.status !== 'grey') return false;

      // Search query filter (matches ID e.g. "01" or "EE01" or expression name)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toUpperCase();
        const matchesId = item.id.toUpperCase().includes(q);
        const matchesExpr = item.expression.toUpperCase().includes(q);
        const matchesTitle = (item.short_title || '').toUpperCase().includes(q);
        if (!matchesId && !matchesExpr && !matchesTitle) return false;
      }

      return true;
    });
  }, [items, filterStatus, searchQuery]);

  // Summary statistics
  const stats = useMemo(() => {
    const total = items.length;
    const violetCount = items.filter((i) => i.status === 'violet').length;
    const greenCount = items.filter((i) => i.status === 'green').length;
    const yellowCount = items.filter((i) => i.status === 'yellow').length;
    const greyCount = items.filter((i) => i.status === 'grey').length;


    return {
      total,
      violetCount,
      greenCount,
      yellowCount,
      greyCount,
    };
  }, [items]);

  // Click on tile: toggle selection / quick preview
  const handleTileClick = (item: MatrixItem) => {
    setActiveTileId(activeTileId === item.id ? null : item.id);
  };

  // Double click: smart open into appropriate tab
  const handleTileDoubleClick = (item: MatrixItem) => {
    // If yellow (script ready, description missing), jump straight into description creator
    if (item.status === 'yellow') {
      onSelectId(item.id, 'description_creation');
    } else {
      // If grey or green, jump into script auditor
      onSelectId(item.id, 'script_auditor');
    }
  };

  const activeItem = useMemo(() => {
    return items.find((i) => i.id === activeTileId) || null;
  }, [items, activeTileId]);

  return (
    <div className="flex flex-col gap-6">
      {/* Top Controls: Language & Format Pickers */}
      <div className="checklist-controls border rounded-2xl p-5 flex flex-col gap-4">
        {/* Row 1: Language Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border/60 pb-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-text/60 mr-1 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-brand-accent" />
              Language:
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 bg-brand-dark/80 p-1 rounded-xl border border-brand-border">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  aria-pressed={selectedLanguage === lang.id}
                  onClick={() => setSelectedLanguage(lang.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    selectedLanguage === lang.id
                      ? 'workspace-action-primary'
                      : 'text-brand-text hover:text-brand-text hover:bg-brand-surface'
                  }`}
                >
                  <span>{lang.flag}</span>
                  <span>{lang.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* External Google Sheet Link */}
          {!isLoading && !loadFailed && sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-xs text-brand-accent hover:text-brand-text bg-brand-card hover:bg-brand-accent/20 border border-brand-border px-3 py-1.5 rounded-xl transition-all"
            >
              <span>Open Google Sheet</span>
              <ExternalLink className="w-3 h-3 text-brand-accent" />
            </a>
          )}
        </div>

        {/* Row 2: Video Format Buttons & Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-text/60 mr-1">Format:</span>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 bg-brand-dark/80 p-1 rounded-xl border border-brand-border">
              {VIDEO_TYPES.map((vtype) => (
                <button
                  key={vtype.id}
                  type="button"
                  aria-pressed={selectedType === vtype.id}
                  onClick={() => setSelectedType(vtype.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    selectedType === vtype.id
                      ? 'bg-brand-card text-brand-text border border-brand-accent/50 '
                      : 'text-brand-text hover:text-brand-text hover:bg-brand-surface'
                  }`}
                >
                  <span className="text-brand-accent font-bold mr-1">[{vtype.code}]</span>
                  <span>{vtype.label}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadCategory(selectedLanguage, selectedType, true)}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-brand-card hover:bg-brand-surface border border-brand-border text-xs font-semibold text-brand-text rounded-xl transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-brand-accent' : ''}`} />
            <span>Refresh Sheet</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 bg-brand-surface border border-brand-border p-1 rounded-xl">
          <button
            type="button"
            aria-pressed={filterStatus === 'all'}
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              filterStatus === 'all'
                ? 'bg-brand-card text-brand-text '
                : 'text-brand-muted hover:text-brand-text'
            }`}
          >
            All IDs{!isLoading && !loadFailed && ` (${stats.total})`}
          </button>
          <button
            type="button"
            aria-pressed={filterStatus === 'violet'}
            onClick={() => setFilterStatus('violet')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              filterStatus === 'violet'
                ? 'bg-brand-scheduled/10 text-brand-scheduled border border-brand-scheduled/50 '
                : 'text-brand-muted hover:text-brand-scheduled'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0 text-brand-scheduled" aria-hidden="true" />
            <span>Launched{!isLoading && !loadFailed && ` (${stats.violetCount})`}</span>
          </button>
          <button
            type="button"
            aria-pressed={filterStatus === 'green'}
            onClick={() => setFilterStatus('green')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              filterStatus === 'green'
                ? 'bg-brand-ready/10 text-brand-ready border border-brand-ready/40 '
                : 'text-brand-muted hover:text-brand-ready'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-ready" aria-hidden="true" />
            <span>Ready{!isLoading && !loadFailed && ` (${stats.greenCount})`}</span>
          </button>
          <button
            type="button"
            aria-pressed={filterStatus === 'yellow'}
            onClick={() => setFilterStatus('yellow')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              filterStatus === 'yellow'
                ? 'bg-brand-warning/10 text-brand-warning border border-brand-warning/40 '
                : 'text-brand-muted hover:text-brand-warning'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-brand-warning" aria-hidden="true" />
            <span>Script only{!isLoading && !loadFailed && ` (${stats.yellowCount})`}</span>
          </button>
          <button
            type="button"
            aria-pressed={filterStatus === 'grey'}
            onClick={() => setFilterStatus('grey')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              filterStatus === 'grey'
                ? 'bg-brand-card text-brand-text border border-brand-border '
                : 'text-brand-muted hover:text-brand-text'
            }`}
          >
            <Circle className="h-3.5 w-3.5 shrink-0 text-brand-missing" aria-hidden="true" />
            <span>No script{!isLoading && !loadFailed && ` (${stats.greyCount})`}</span>
          </button>
        </div>

        {/* Quick Search */}
        <div className="w-full sm:w-72">
          <label htmlFor="checklist-search" className="mb-1 block text-xs font-semibold text-brand-muted">Search IDs</label>
          <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-brand-text/40" />
          <input
            type="text"
            id="checklist-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ID, topic, or title"
            className="w-full pl-9 pr-3 py-1.5 bg-brand-surface border border-brand-border focus:border-brand-accent rounded-xl text-xs text-brand-text placeholder-brand-muted mono-font"
          />
          </div>
        </div>
      </div>

      {/* Selected Tile Quick Action Banner (When a tile is clicked) */}
      {!isLoading && !loadFailed && activeItem && (
        <div key={activeItem.id} className="motion-detail bg-brand-card border-2 border-brand-accent/60 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center font-extrabold mono-font text-sm border ${
                activeItem.status === 'violet'
                  ? 'bg-brand-scheduled/10 text-brand-scheduled border-brand-scheduled/70'
                  : activeItem.status === 'green'
                  ? 'bg-brand-ready/10 text-brand-ready border-brand-ready/60'
                  : activeItem.status === 'yellow'
                  ? 'bg-brand-warning/10 text-brand-warning border-brand-warning/60'
                  : 'bg-brand-surface text-brand-text border-brand-border'
              }`}
            >
              {activeItem.id}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-brand-text">{activeItem.expression || 'No title'}</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    activeItem.status === 'violet'
                      ? 'bg-brand-scheduled/10 text-brand-scheduled border border-brand-scheduled/50'
                      : activeItem.status === 'green'
                      ? 'bg-brand-ready/20 text-brand-ready border border-brand-ready/40'
                      : activeItem.status === 'yellow'
                      ? 'bg-brand-warning/20 text-brand-warning border border-brand-warning/40'
                      : 'bg-brand-missing/40 text-brand-muted border border-brand-missing/40'
                  }`}
                >
                  {activeItem.status === 'violet'
                    ? `Launched · ${activeItem.launch_date || 'On Calendar'}`
                    : activeItem.status === 'green'
                    ? 'Ready (Script + Description)'
                    : activeItem.status === 'yellow'
                    ? 'Script Ready · Needs Description'
                    : 'Needs Script'}
                </span>
              </div>
              <div className="text-xs text-brand-text/60 mt-0.5 flex flex-wrap items-center gap-3">
                <span>Col D (Script): {activeItem.has_script_changed ? '✓ Filled' : '✗ Empty'}</span>
                <span>Col E (Checked): {activeItem.script_ready ? '✓ Ready' : '○ Pending'}</span>
                <span>Col I (Description): {activeItem.has_short_description ? '✓ Filled' : '✗ Empty'}</span>
                <span>Col J (Title): {activeItem.has_short_title ? '✓ Filled' : '✗ Empty'}</span>
                {activeItem.launch_date && (
                  <span className="text-brand-scheduled font-semibold">Launch: {activeItem.launch_date}</span>
                )}
              </div>
              {activeItem.short_title && (
                <div className="text-xs text-brand-accent/90 mt-1 truncate max-w-2xl">
                  Title: "{activeItem.short_title}"
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onScheduleInCalendar && (activeItem.status === 'green' || activeItem.status === 'violet') && (
              <button
                type="button"
                onClick={() => onScheduleInCalendar(activeItem.id)}
                className="flex items-center gap-1.5 px-3.5 py-2 workspace-action-primary rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{activeItem.status === 'violet' ? 'View / Move in Calendar' : 'Schedule in Calendar'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectId(activeItem.id, 'script_auditor')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-brand-surface hover:bg-brand-dark border border-brand-border hover:border-brand-accent text-xs font-semibold text-brand-text rounded-xl transition-all cursor-pointer"
            >
              <FileEdit className="w-3.5 h-3.5 text-brand-accent" />
              <span>Open in Script Auditor</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectId(activeItem.id, 'description_creation')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeItem.status === 'yellow'
                  ? 'bg-brand-warning text-brand-on-accent hover:bg-brand-warning/85'
                  : 'bg-brand-surface hover:bg-brand-dark border border-brand-border text-brand-text'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Open in Title &amp; Description</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Bingo Matrix Grid */}
      <div className="bg-brand-surface/50 border border-brand-border rounded-2xl p-6 min-h-[300px]">
        {isLoading ? (
          <div role="status" className="flex flex-col items-center justify-center p-8 text-center">
            <RefreshCw className="w-8 h-8 text-brand-accent animate-spin mb-3" />
            <p className="text-sm font-semibold text-brand-text">Loading IDs from Google Sheets...</p>
            <p className="text-xs text-brand-text/60 mt-1">Reading Column D, Column I, and YouTube Launch Calendar state</p>
          </div>
        ) : loadFailed ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm">Couldn’t load the ID checklist.</p>
            <button type="button" className="workspace-action" onClick={() => loadCategory(selectedLanguage, selectedType, true)}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-brand-muted">No IDs in this language and format yet.</p>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-16 text-center text-brand-muted">
            <Filter className="w-8 h-8 text-brand-accent mb-3" />
            <p className="text-sm font-semibold text-brand-text">No IDs match the current filter</p>
            <p className="text-xs text-brand-text/50 mt-1">Try clearing the search query or switching filters</p>
          </div>
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-2.5">
            {filteredItems.map((item) => {
              const isSelected = activeTileId === item.id;

              // Color styles per 4-state lifecycle
              const { icon: StatusIcon, label } = STATUS_PRESENTATION[item.status];
              let tileClass = '';

              if (item.status === 'violet') {
                // VIOLET: Scheduled / Launched on YouTube Calendar
                tileClass = 'bg-brand-scheduled/10 text-brand-scheduled border-brand-scheduled/60   hover:bg-brand-scheduled/20 hover:border-brand-scheduled';
              } else if (item.status === 'green') {
                // GREEN: Col D filled AND Col I filled
                tileClass = 'bg-brand-ready/10 text-brand-ready border-brand-ready/50   hover:bg-brand-ready/20 hover:border-brand-ready';
              } else if (item.status === 'yellow') {
                // YELLOW: Col D filled, Col I empty
                tileClass = 'bg-brand-warning/10 text-brand-warning border-brand-warning/50   hover:bg-brand-warning/20 hover:border-brand-warning';
              } else {
                // GREY: Col D empty
                tileClass = 'bg-brand-card/75 text-brand-missing border-brand-border hover:border-brand-accent/60 hover:text-brand-text hover:bg-brand-surface';
              }

              return (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={isSelected}
                  aria-label={`${item.id} · ${STATUS_PRESENTATION[item.status].label}`}
                  title={`${item.id}: ${item.expression || 'No title'}\nTitle (Col J): ${
                    item.short_title || 'Empty'
                  }\nStatus: ${
                    item.status === 'violet'
                      ? `Violet (Launched on ${item.launch_date || 'YouTube Calendar'})`
                      : item.status === 'green'
                      ? 'Green (Ready: Script + Description)'
                      : item.status === 'yellow'
                      ? 'Yellow (Script ready, Needs Description)'
                      : 'Grey (No Script Changed)'
                  }\n(Click to inspect · Double-click to open)`}
                  onClick={() => handleTileClick(item)}
                  onDoubleClick={() => handleTileDoubleClick(item)}
                  className={`
                    relative group min-h-14 w-full flex flex-col items-center justify-center gap-0.5 rounded-md font-bold mono-font text-sm
                    select-none motion-colors cursor-pointer border
                    ${tileClass}
                    ${isSelected ? 'ring-2 ring-brand-accent border-brand-accent z-10' : ''}
                  `}
                >
                  <span className="tracking-tight">{item.id}</span>
                  <span className="flex items-center justify-center gap-1 font-sans text-[10px] font-medium">
                    <StatusIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
};
