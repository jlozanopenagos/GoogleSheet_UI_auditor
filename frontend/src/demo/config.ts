export const IS_DEMO_MODE: boolean = import.meta.env.VITE_DEMO_MODE === 'true';

export const GITHUB_REPO_URL = 'https://github.com/jlozanopenagos/GoogleSheet_UI_auditor';
export const GITHUB_README_URL = `${GITHUB_REPO_URL}#quick-start-any-windows-11-pc-or-tablet`;
export const GITHUB_PAGES_URL = 'https://jlozanopenagos.github.io/GoogleSheet_UI_auditor/';

export const DEMO_DEFAULT_SCRIPT_ID = 'EE01';
export const DEMO_WELCOME_SESSION_KEY = 'googlesheet_auditor_demo_welcome_seen';

export function resolveDemoAssetUrl(relativePath: string): string {
  const clean = String(relativePath || '').replace(/^\/+/, '');
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean) || clean.startsWith('data:')) return clean;
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${clean}`;
}

export type DemoActionKey =
  | 'save_script'
  | 'save_description'
  | 'save_title'
  | 'gemini_doctor'
  | 'gemini_description'
  | 'gemini_title'
  | 'batch_ready'
  | 'calendar_schedule'
  | 'calendar_unschedule'
  | 'calendar_sync'
  | 'youtube_oauth'
  | 'youtube_upload'
  | 'youtube_backfill'
  | 'social_upload_template'
  | 'social_generate'
  | 'social_delete'
  | 'lingoverse_save'
  | 'lingoverse_export';

export interface DemoActionDetail {
  title: string;
  summary: string;
  localRequirement: string;
}

export const DEMO_ACTION_DETAILS: Record<DemoActionKey, DemoActionDetail> = {
  save_script: {
    title: 'Save Script Revision to Google Sheets',
    summary:
      'In the live local studio, saving updates Column D (SCRIPT_CHANGED), Column E (script_ready), and Column F (script_date) directly inside the corresponding Google Sheet tab via Apps Script.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  save_description: {
    title: 'Save SEO Description to Google Sheets',
    summary:
      'In the live local studio, saving writes the edited YouTube Shorts SEO description straight into Column I of the target Google Sheet.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  save_title: {
    title: 'Save Short Title to Google Sheets',
    summary:
      'In the live local studio, saving updates Column J (short_title) directly in the corresponding Google Sheet.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  gemini_doctor: {
    title: 'Gemini Script Doctor',
    summary:
      'In the live local studio, Gemini AI analyzes the raw Column C draft against format-specific pedagogical rules and rewrites a production-ready Short script into Column D.',
    localRequirement: 'Requires local FastAPI backend + valid GEMINI_API_KEY in .env.',
  },
  gemini_description: {
    title: 'Generate SEO Description with Gemini',
    summary:
      'In the live local studio, Gemini AI synthesizes a 3-beat, spoiler-free YouTube Shorts description (60–90 words + targeted hashtags) in the target language.',
    localRequirement: 'Requires local FastAPI backend + valid GEMINI_API_KEY in .env.',
  },
  gemini_title: {
    title: 'Generate Short Title with Gemini',
    summary:
      'In the live local studio, Gemini AI generates punchy 2–7 word Short titles using rotating creative angles and avoids repeating previously tried titles.',
    localRequirement: 'Requires local FastAPI backend + valid GEMINI_API_KEY in .env.',
  },
  batch_ready: {
    title: 'Batch Update Readiness Status',
    summary:
      'In the live local studio, batch updates toggle Column E (script_ready) and Column F (script_date) across multiple IDs in a single Google Apps Script request.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  calendar_schedule: {
    title: 'Schedule Short in Launch Calendar',
    summary:
      'In the live local studio, scheduling validates readiness + Triad/Fun Fact daily cadence, writes launch_calendar.json, and syncs Columns G & H back to Google Sheets.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  calendar_unschedule: {
    title: 'Remove Short from Launch Calendar',
    summary:
      'In the live local studio, unscheduling removes the local release entry and clears Columns G & H on Google Sheets, reverting the tile to Green.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  calendar_sync: {
    title: 'Sync Calendar from Google Sheets',
    summary:
      'In the live local studio, syncing scans all 16 Google Sheet tabs to hydrate the local launch calendar onto any new workstation.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  youtube_oauth: {
    title: 'YouTube & Google Drive OAuth 2.0',
    summary:
      'In the live local studio, OAuth connects Google Drive (read-only asset lookup) and each language Brand Account YouTube channel using local credentials/client_secret.json.',
    localRequirement: 'Requires local FastAPI backend + Google OAuth 2.0 client_secret.json.',
  },
  youtube_upload: {
    title: 'Upload Short & Thumbnail to YouTube',
    summary:
      'In the live local studio, this pipeline downloads the rendered MP4 and thumbnail from Google Drive, uploads via YouTube Data API v3, assigns playlists, waits for processing, and applies the custom thumbnail.',
    localRequirement: 'Requires local FastAPI backend + connected YouTube & Drive OAuth tokens.',
  },
  youtube_backfill: {
    title: 'Sync YouTube Metadata Back to Sheets',
    summary:
      'In the live local studio, matched YouTube video IDs, URLs, and publish timestamps are written back into Columns K & L of Google Sheets.',
    localRequirement: 'Requires local FastAPI backend + connected YouTube OAuth + Apps Script URL.',
  },
  social_upload_template: {
    title: 'Upload Social Media Canvas Template',
    summary:
      'In the live local studio, custom 1080×1350 PNG background templates are saved per language variant and format inside backend/assets/social_media_templates.',
    localRequirement: 'Requires local FastAPI backend filesystem write access.',
  },
  social_generate: {
    title: 'Generate & Render Social Media Carousel/Card',
    summary:
      'In the live local studio, Gemini drafts platform-native copy and Pillow renders a high-resolution 1080×1350 visual card with automatic typography layout fitting.',
    localRequirement: 'Requires local FastAPI backend + GEMINI_API_KEY + local Pillow font/template renderer.',
  },
  social_delete: {
    title: 'Delete Rendered Social Asset',
    summary:
      'In the live local studio, deleting removes the generated PNG asset and its entry from backend/data/social_media_assets.json.',
    localRequirement: 'Requires local FastAPI backend filesystem write access.',
  },
  lingoverse_save: {
    title: 'Save LingoVerse App Editorial Metadata',
    summary:
      'In the live local studio, saving updates title and YouTube video ID overrides locally and optionally syncs them back to Google Sheets.',
    localRequirement: 'Requires local FastAPI backend + Google Apps Script Web App URL.',
  },
  lingoverse_export: {
    title: 'Export LingoVerse Exercise JSON Package',
    summary:
      'In the live local studio, exporting validates required pedagogical fields and compiles individual or batch JSON packages for the companion LingoVerse learning app.',
    localRequirement: 'Requires local FastAPI backend filesystem write access.',
  },
};

export interface DemoBlockedEvent {
  actionKey: DemoActionKey;
  detail: DemoActionDetail;
  contextLabel?: string;
}

export class DemoModeBlockedError extends Error {
  public readonly actionKey: DemoActionKey;

  constructor(actionKey: DemoActionKey, contextLabel?: string) {
    const detail = DEMO_ACTION_DETAILS[actionKey];
    const suffix = contextLabel ? ` (${contextLabel})` : '';
    super(`${detail.title}${suffix} is disabled in the public portfolio demo.`);
    this.name = 'DemoModeBlockedError';
    this.actionKey = actionKey;
  }
}

export function isDemoModeBlockedError(err: unknown): err is DemoModeBlockedError {
  return err instanceof DemoModeBlockedError || (err as { name?: string })?.name === 'DemoModeBlockedError';
}

type BlockedActionListener = (event: DemoBlockedEvent) => void;
const listeners = new Set<BlockedActionListener>();

export function subscribeDemoBlockedAction(listener: BlockedActionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function triggerDemoBlockedAction(actionKey: DemoActionKey, contextLabel?: string): never {
  const detail = DEMO_ACTION_DETAILS[actionKey];
  const event: DemoBlockedEvent = { actionKey, detail, contextLabel };
  listeners.forEach((listener) => listener(event));
  throw new DemoModeBlockedError(actionKey, contextLabel);
}
