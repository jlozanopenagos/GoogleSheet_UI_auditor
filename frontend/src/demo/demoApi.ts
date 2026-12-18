import {
  CalendarCadenceEvaluation,
  CalendarEntriesData,
  CalendarEntry,
  CalendarPreflightResult,
  CalendarReadinessEvaluation,
  CalendarSummary,
  LingoVerseEditorialResponse,
  MatrixCategoryData,
  MatrixItem,
  ScriptRecord,
  SocialMediaAssetRecord,
  SocialMediaCategory,
  SocialMediaLanguageVariant,
  SocialMediaTemplateMatrixData,
  YouTubeAuthStatusData,
  YouTubeDiscoverUploadsResult,
  YouTubePreflightData,
  YouTubeTargetStatus,
} from '../types';
import { resolveDemoAssetUrl } from './config';

interface RawCalendarSeed {
  id: string;
  day_offset: number;
  language: string;
  video_type: string;
  expression: string;
  script_ready: boolean;
  video_ready: boolean;
  sheet_synced: boolean;
  scheduled_at: string;
}

interface RawScriptEntry extends Omit<ScriptRecord, 'video_date'> {
  day_offset?: number;
  video_date?: string;
}

interface RawMatrixItem extends MatrixItem {
  day_offset?: number | null;
}

interface RawMatrixCategory extends Omit<MatrixCategoryData, 'items'> {
  items: RawMatrixItem[];
}

interface RawDemoPayload {
  generated_at: string;
  showcase_ids: string[];
  thumbnails: Record<string, string>;
  scripts: Record<string, RawScriptEntry>;
  matrix: Record<string, RawMatrixCategory>;
  calendar_seed: RawCalendarSeed[];
  editorials: Record<string, LingoVerseEditorialResponse>;
  social_templates: SocialMediaTemplateMatrixData;
  social_assets: SocialMediaAssetRecord[];
}

interface NormalizedDemoStore {
  showcaseIds: string[];
  thumbnails: Record<string, string>;
  scripts: Record<string, ScriptRecord>;
  matrix: Record<string, MatrixCategoryData>;
  calendarEntries: CalendarEntry[];
  editorials: Record<string, LingoVerseEditorialResponse>;
  socialTemplates: SocialMediaTemplateMatrixData;
  socialAssets: SocialMediaAssetRecord[];
}

let cachedPromise: Promise<NormalizedDemoStore> | null = null;

function buildAnchoredDates(dayOffset: number): { iso: string; sheet: string } {
  const now = new Date();
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const clampedDay = Math.max(1, Math.min(daysInMonth, dayOffset || 1));
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  const yy = String(year).slice(-2);
  return {
    iso: `${year}-${mm}-${dd}`,
    sheet: `${dd}/${mm}/${yy}`,
  };
}

function buildDemoTargetStatus(target: string, label: string): YouTubeTargetStatus {
  const now = new Date().toISOString();
  if (target === 'drive') {
    return {
      target: 'drive',
      connected: true,
      channel_id: 'demo-drive-root',
      channel_title: 'LingoVerse Shared Assets (Demo)',
      channel_thumbnail: '',
      account_email: 'demo-studio@lingoverse.example',
      connected_at: now,
    };
  }
  return {
    target,
    connected: true,
    channel_id: `demo-channel-${target}`,
    channel_title: `LingoVerse ${label} (Demo)`,
    channel_thumbnail: '',
    account_email: 'demo-studio@lingoverse.example',
    connected_at: now,
    has_playlist_scope: true,
  };
}

const DEMO_CHANNEL_LABELS: Record<string, string> = {
  english: 'English',
  french: 'Français',
  italian: 'Italiano',
  spanish: 'Español',
};

const LANG_LABEL_FOR_UI: Record<string, string> = {
  english: 'English',
  french: 'French',
  italian: 'Italian',
  spanish: 'Spanish',
};

const PLAY_LIST_TEMPLATES: Record<string, { id: string; title: string }[]> = {
  english: [
    { id: 'PL-DEMO-EN-EXP', title: 'English Idioms & Expressions' },
    { id: 'PL-DEMO-EN-GAME', title: 'English Quick Quiz Games' },
    { id: 'PL-DEMO-EN-RP', title: 'English Real-Life Roleplays' },
    { id: 'PL-DEMO-EN-FF', title: 'English Language Fun Facts' },
  ],
  french: [
    { id: 'PL-DEMO-FR-EXP', title: 'French Expressions' },
    { id: 'PL-DEMO-FR-GAME', title: 'French Quiz Games' },
    { id: 'PL-DEMO-FR-RP', title: 'French Roleplays' },
    { id: 'PL-DEMO-FR-FF', title: 'French Fun Facts' },
  ],
  italian: [
    { id: 'PL-DEMO-IT-EXP', title: 'Italian Expressions' },
    { id: 'PL-DEMO-IT-GAME', title: 'Italian Quiz Games' },
    { id: 'PL-DEMO-IT-RP', title: 'Italian Roleplays' },
    { id: 'PL-DEMO-IT-FF', title: 'Italian Fun Facts' },
  ],
  spanish: [
    { id: 'PL-DEMO-ES-EXP', title: 'Spanish Expressions' },
    { id: 'PL-DEMO-ES-GAME', title: 'Spanish Quiz Games' },
    { id: 'PL-DEMO-ES-RP', title: 'Spanish Roleplays' },
    { id: 'PL-DEMO-ES-FF', title: 'Spanish Fun Facts' },
  ],
};

async function loadDemoStore(): Promise<NormalizedDemoStore> {
  if (!cachedPromise) {
    cachedPromise = (async () => {
      const resp = await fetch(resolveDemoAssetUrl('demo/demo_data.json'));
      if (!resp.ok) {
        throw new Error(`Could not load demo dataset (${resp.status}).`);
      }
      const raw: RawDemoPayload = await resp.json();

      const calendarEntries: CalendarEntry[] = (raw.calendar_seed || []).map((seed) => {
        const anchored = buildAnchoredDates(seed.day_offset);
        return {
          id: seed.id,
          launch_date: anchored.iso,
          sheet_date: anchored.sheet,
          language: seed.language,
          video_type: seed.video_type,
          expression: seed.expression,
          script_ready: seed.script_ready,
          video_ready: seed.video_ready,
          sheet_synced: seed.sheet_synced,
          scheduled_at: seed.scheduled_at,
        };
      });

      const calendarById = new Map(calendarEntries.map((e) => [e.id.toUpperCase(), e]));

      const scripts: Record<string, ScriptRecord> = {};
      for (const [id, rawRec] of Object.entries(raw.scripts || {})) {
        const upperId = id.toUpperCase();
        const cal = calendarById.get(upperId);
        const anchored = cal
          ? { iso: cal.launch_date, sheet: cal.sheet_date }
          : rawRec.day_offset
          ? buildAnchoredDates(rawRec.day_offset)
          : null;
        const { day_offset: _unused, ...rest } = rawRec;
        scripts[upperId] = {
          ...rest,
          ID: upperId,
          video_ready: Boolean(cal?.video_ready ?? rest.video_ready),
          video_date: anchored ? anchored.sheet : rest.video_date || '',
        };
      }

      const matrix: Record<string, MatrixCategoryData> = {};
      for (const [key, rawCat] of Object.entries(raw.matrix || {})) {
        matrix[key] = {
          language: rawCat.language,
          video_type: rawCat.video_type,
          sheet_url: '',
          count: rawCat.count,
          items: rawCat.items.map((item) => {
            const cal = calendarById.get(item.id.toUpperCase());
            const anchored = cal
              ? { iso: cal.launch_date, sheet: cal.sheet_date }
              : item.day_offset
              ? buildAnchoredDates(item.day_offset)
              : null;
            const { day_offset: _d, ...restItem } = item;
            return {
              ...restItem,
              launch_date: anchored ? anchored.sheet : item.launch_date || '',
              launch_date_iso: anchored ? anchored.iso : item.launch_date_iso || '',
            };
          }),
        };
      }

      const socialAssets: SocialMediaAssetRecord[] = (raw.social_assets || []).map((asset) => ({
        ...asset,
        image_url: resolveDemoAssetUrl(asset.image_url),
        download_url: resolveDemoAssetUrl(asset.download_url),
      }));

      const thumbnails: Record<string, string> = {};
      for (const [sid, rel] of Object.entries(raw.thumbnails || {})) {
        thumbnails[sid.toUpperCase()] = resolveDemoAssetUrl(rel);
      }

      return {
        showcaseIds: raw.showcase_ids || [],
        thumbnails,
        scripts,
        matrix,
        calendarEntries,
        editorials: raw.editorials || {},
        socialTemplates: raw.social_templates,
        socialAssets,
      };
    })();
  }
  return cachedPromise;
}

function synthesizeRecordFromMatrix(store: NormalizedDemoStore, cleanId: string): ScriptRecord | null {
  for (const cat of Object.values(store.matrix)) {
    const match = cat.items.find((item) => item.id.toUpperCase() === cleanId);
    if (!match) continue;
    const isGrey = match.status === 'grey';
    const hasDesc = match.status === 'green' || match.status === 'violet';
    return {
      ID: cleanId,
      expression: match.expression || cleanId,
      script: isGrey
        ? `[Draft notes for ${match.expression || cleanId}]\nAdd raw Column C draft here.`
        : `[Original draft - ${match.expression || cleanId}]\nInitial concept note for ${cat.language} ${cat.video_type.replace('_', ' ')}.`,
      SCRIPT_CHANGED: isGrey
        ? ''
        : `Hook: Quick look at "${match.expression || cleanId}".\n\nPayoff: Sample revised script included in the interactive demo dataset.`,
      script_ready: Boolean(match.script_ready),
      script_date: match.script_date || '',
      video_ready: Boolean(match.video_ready),
      video_date: match.launch_date || '',
      short_description: hasDesc
        ? `Learn "${match.expression || cleanId}" in context!\n\nWatch until the end for the full explanation.\n\n#Shorts #LingoVerse #${cat.language}`
        : '',
      short_title: match.short_title || '',
      youtube_video_id: '',
      youtube_url: '',
      variant: '',
      scheduled_publish_at: '',
      language: cat.language,
      video_type: cat.video_type,
      sheet_url: '',
    };
  }
  return null;
}

export async function demoFetchScriptById(scriptId: string): Promise<ScriptRecord> {
  const cleanId = scriptId.trim().toUpperCase();
  const store = await loadDemoStore();
  if (store.scripts[cleanId]) {
    return store.scripts[cleanId];
  }
  const matrixFallback = synthesizeRecordFromMatrix(store, cleanId);
  if (matrixFallback) {
    return matrixFallback;
  }
  throw new Error(
    `Demo snapshot only includes curated showcase IDs (${store.showcaseIds.slice(0, 8).join(', ')}…) and sample matrix IDs. Try EE01, FG01, IR01, or SF01.`
  );
}

export async function demoFetchMatrixCategory(language: string, videoType: string): Promise<MatrixCategoryData> {
  const store = await loadDemoStore();
  const key = `${language.trim().toLowerCase()}:${videoType.trim().toLowerCase()}`;
  const cat = store.matrix[key];
  if (!cat) {
    return {
      language: language.toLowerCase(),
      video_type: videoType.toLowerCase(),
      sheet_url: '',
      count: 0,
      items: [],
    };
  }
  return cat;
}

function summarizeCalendar(entries: CalendarEntry[]): CalendarSummary {
  const by_language: Record<string, number> = {};
  const by_video_type: Record<string, number> = {};
  const bySlot = new Map<string, CalendarEntry[]>();

  for (const e of entries) {
    by_language[e.language] = (by_language[e.language] || 0) + 1;
    by_video_type[e.video_type] = (by_video_type[e.video_type] || 0) + 1;
    const slotKey = `${e.launch_date}::${e.language}`;
    const bucket = bySlot.get(slotKey) || [];
    bucket.push(e);
    bySlot.set(slotKey, bucket);
  }

  let fun_fact_days = 0;
  let triad_complete_days = 0;
  let triad_partial_days = 0;
  bySlot.forEach((slotEntries) => {
    const types = new Set(slotEntries.map((s) => s.video_type));
    if (types.has('fun_facts') && types.size === 1) {
      fun_fact_days += 1;
    } else if (types.has('expression') && types.has('game') && types.has('roleplay')) {
      triad_complete_days += 1;
    } else {
      triad_partial_days += 1;
    }
  });

  return {
    total: entries.length,
    by_language,
    by_video_type,
    active_day_language_slots: bySlot.size,
    fun_fact_days,
    triad_complete_days,
    triad_partial_days,
  };
}

export async function demoFetchCalendarEntries(month?: string, language?: string): Promise<CalendarEntriesData> {
  const store = await loadDemoStore();
  const cleanLang = language && language !== 'all' ? language.toLowerCase() : '';
  const filtered = store.calendarEntries.filter((entry) => {
    if (month && !entry.launch_date.startsWith(month)) return false;
    if (cleanLang && entry.language !== cleanLang) return false;
    return true;
  });
  return {
    entries: filtered,
    summary: summarizeCalendar(filtered),
  };
}

export async function demoCheckCalendarId(scriptId: string, launchDate: string): Promise<CalendarPreflightResult> {
  const cleanId = scriptId.trim().toUpperCase();
  const record = await demoFetchScriptById(cleanId);
  const store = await loadDemoStore();

  const parts = (launchDate || '').split('-');
  const sheet_date = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}` : '';

  const has_script_changed = Boolean(record.SCRIPT_CHANGED?.trim());
  const script_ready = Boolean(record.script_ready);
  const has_short_description = Boolean(record.short_description?.trim());
  const can_auto_check_col_e = has_script_changed && has_short_description && !script_ready;

  const missing_reasons: string[] = [];
  if (!has_script_changed) missing_reasons.push('Column D (SCRIPT_CHANGED) is empty.');
  if (!has_short_description) missing_reasons.push('Column I (short_description) is empty.');
  if (!script_ready) missing_reasons.push('Column E (script_ready) is unchecked.');

  const readiness: CalendarReadinessEvaluation = {
    readiness_ok: has_script_changed && script_ready && has_short_description,
    has_script_changed,
    script_ready,
    has_short_description,
    can_auto_check_col_e,
    missing_reasons,
    recommended_action: !has_script_changed
      ? 'script_auditor'
      : !has_short_description
      ? 'description_creation'
      : can_auto_check_col_e
      ? 'auto_check_col_e'
      : null,
  };

  const existingDayEntries = store.calendarEntries.filter(
    (e) => e.launch_date === launchDate && e.language === record.language && e.id !== cleanId
  );
  const alreadyEntry = store.calendarEntries.find((e) => e.id === cleanId) || null;
  const isSameDate = Boolean(alreadyEntry && alreadyEntry.launch_date === launchDate);

  const warnings: string[] = [];
  if (record.video_type === 'fun_facts' && existingDayEntries.length > 0) {
    warnings.push('Fun Fact Day cadence prefers 1 Fun Fact Short alone on this day.');
  } else if (record.video_type !== 'fun_facts') {
    if (existingDayEntries.some((e) => e.video_type === 'fun_facts')) {
      warnings.push('This day already has a Fun Fact scheduled for this language.');
    }
    if (existingDayEntries.some((e) => e.video_type === record.video_type)) {
      warnings.push(`Already scheduled a ${record.video_type} Short for ${record.language} on ${launchDate}.`);
    }
    if (existingDayEntries.length >= 3) {
      warnings.push('Triad Day already has 3 Shorts scheduled for this language.');
    }
  }

  const cadence: CalendarCadenceEvaluation = {
    cadence_ok: warnings.length === 0,
    warnings,
    day_slot_count: existingDayEntries.length,
    existing_day_entries: existingDayEntries,
    already_scheduled_entry: alreadyEntry,
    is_same_date: isSameDate,
    move_note:
      alreadyEntry && !isSameDate
        ? `${cleanId} is currently scheduled for ${alreadyEntry.launch_date}.`
        : '',
  };

  return {
    record,
    iso_date: launchDate,
    sheet_date,
    readiness,
    cadence,
  };
}

export async function demoFetchYouTubeAuthStatus(): Promise<YouTubeAuthStatusData> {
  return {
    client_secret_configured: true,
    client_secret_path: 'demo/credentials/client_secret.example.json',
    targets: {
      drive: buildDemoTargetStatus('drive', 'Drive'),
      english: buildDemoTargetStatus('english', DEMO_CHANNEL_LABELS.english),
      french: buildDemoTargetStatus('french', DEMO_CHANNEL_LABELS.french),
      italian: buildDemoTargetStatus('italian', DEMO_CHANNEL_LABELS.italian),
      spanish: buildDemoTargetStatus('spanish', DEMO_CHANNEL_LABELS.spanish),
    },
  };
}

export async function demoFetchYouTubePreflight(scriptId: string): Promise<YouTubePreflightData> {
  const cleanId = scriptId.trim().toUpperCase();
  const store = await loadDemoStore();
  const record = await demoFetchScriptById(cleanId);
  const authStatus = await demoFetchYouTubeAuthStatus();
  const lang = record.language.toLowerCase();
  const thumbUrl = store.thumbnails[cleanId] || store.thumbnails.EE01 || '';

  const playlists = PLAY_LIST_TEMPLATES[lang] || PLAY_LIST_TEMPLATES.english;
  const typeIndex: Record<string, number> = { expression: 0, game: 1, roleplay: 2, fun_facts: 3 };
  const recommended_playlist_id = playlists[typeIndex[record.video_type] ?? 0]?.id || '';

  const calEntry = store.calendarEntries.find((e) => e.id === cleanId);
  const suggestedDate = calEntry?.launch_date || buildAnchoredDates(5).iso;

  return {
    record,
    channel_status: authStatus.targets[lang] || authStatus.targets.english,
    drive_status: authStatus.targets.drive,
    drive_assets: thumbUrl
      ? {
          folder_id: `demo-folder-${cleanId}`,
          folder_url: '',
          video: {
            file_id: `demo-video-${cleanId}`,
            name: `${cleanId}.mp4`,
            mime_type: 'video/mp4',
            size_bytes: 14_820_410,
            variant: 'standard',
            preview_url: '',
          },
          thumbnails: [
            {
              file_id: `demo-thumb-${cleanId}`,
              name: `${cleanId}_thumbnail.webp`,
              mime_type: 'image/webp',
              size_bytes: 38_400,
              variant: lang === 'spanish' ? 'neutral' : 'standard',
              preview_url: thumbUrl,
            },
          ],
          requires_thumbnail_choice: false,
        }
      : null,
    drive_error: thumbUrl ? '' : `Demo sample thumbnail not bundled for ${cleanId}. Try EE01, FE01, IE01, or SE01.`,
    playlists: playlists.map((p) => ({ playlist_id: p.id, title: p.title })),
    recommended_playlist_id,
    playlists_error: '',
    suggested_launch_date: suggestedDate,
    prior_upload: record.youtube_video_id
      ? {
          script_id: cleanId,
          video_id: record.youtube_video_id,
          studio_url: `https://studio.youtube.com/video/${record.youtube_video_id}/edit`,
          watch_url: record.youtube_url || `https://www.youtube.com/shorts/${record.youtube_video_id}`,
          language: lang,
          channel_title: `LingoVerse ${DEMO_CHANNEL_LABELS[lang] || 'Channel'} (Demo)`,
          title: record.short_title || record.expression,
          visibility_mode: 'scheduled',
          publish_at_utc: record.scheduled_publish_at || `${suggestedDate}T17:00:00Z`,
          publish_at_bogota: `${suggestedDate} 12:00 COT`,
          playlist_id: recommended_playlist_id,
          playlist_title: playlists[typeIndex[record.video_type] ?? 0]?.title || '',
          playlist_added: true,
          thumbnail_file_id: `demo-thumb-${cleanId}`,
          thumbnail_variant: 'standard',
          thumbnail_applied: true,
          uploaded_at: '2026-11-23T15:10:00Z',
        }
      : null,
  };
}

export async function demoDiscoverYouTubeUploads(language: string): Promise<YouTubeDiscoverUploadsResult> {
  const cleanLang = language.trim().toLowerCase();
  const store = await loadDemoStore();
  const langScripts = Object.values(store.scripts).filter((s) => s.language.toLowerCase() === cleanLang);
  const matches = langScripts.map((rec, idx) => ({
    script_id: rec.ID,
    language: rec.language,
    video_type: rec.video_type,
    expression: rec.expression,
    sheet_title: rec.short_title,
    video_id: rec.youtube_video_id || `demoYt${rec.ID}`,
    youtube_url: rec.youtube_url || `https://www.youtube.com/shorts/demoYt${rec.ID}`,
    youtube_title: rec.short_title || rec.expression,
    privacy_status: 'public',
    publish_at: rec.scheduled_publish_at || '',
    published_at: '2026-11-27T17:00:00Z',
    thumbnail_url: store.thumbnails[rec.ID] || '',
    score: 0.99,
    confidence: 'high' as const,
    match_reason: 'Title & expression similarity (demo snapshot)',
    already_in_sheet: idx % 2 === 0,
  }));

  const alreadyCount = matches.filter((m) => m.already_in_sheet).length;
  return {
    language: cleanLang,
    channel_id: `demo-channel-${cleanLang}`,
    channel_title: `LingoVerse ${DEMO_CHANNEL_LABELS[cleanLang] || 'Channel'} (Demo)`,
    total_youtube_videos: matches.length,
    total_sheet_rows: matches.length + 12,
    matched_count: matches.length,
    already_in_sheet_count: alreadyCount,
    pending_sync_count: matches.length - alreadyCount,
    matches,
    unmatched_videos: [],
    sheet_errors: [],
  };
}

export async function demoFetchSocialMediaTemplatesStatus(): Promise<SocialMediaTemplateMatrixData> {
  const store = await loadDemoStore();
  return store.socialTemplates;
}

export async function demoFetchSocialMediaAssets(params?: {
  language_variant?: SocialMediaLanguageVariant;
  category?: SocialMediaCategory;
}): Promise<{ assets: SocialMediaAssetRecord[] }> {
  const store = await loadDemoStore();
  const filtered = store.socialAssets.filter((asset) => {
    if (params?.language_variant && asset.language_variant !== params.language_variant) return false;
    if (params?.category && asset.category !== params.category) return false;
    return true;
  });
  return { assets: filtered };
}

export async function demoFetchLingoVerseEditorial(scriptId: string): Promise<LingoVerseEditorialResponse> {
  const cleanId = scriptId.trim().toUpperCase();
  const store = await loadDemoStore();
  const record = await demoFetchScriptById(cleanId);
  if (store.editorials[cleanId]) {
    return {
      record,
      ...store.editorials[cleanId],
    };
  }
  return {
    record,
    editorial_state: {
      editorial_code: cleanId,
      content_id: cleanId,
      language: record.language,
      video_type: record.video_type,
      title: record.short_title || record.expression,
      local_script_title: record.short_title || record.expression,
      youtube_video_id: record.youtube_video_id || '',
      youtube_url: record.youtube_url || '',
      exercise_json_found: false,
      exercise_json_path: '',
    },
    status: 'DRAFT',
    ready_to_export: false,
    missing_fields: [
      {
        field: 'exercise_json',
        message: `Full LingoVerse export sample is bundled for the 16 showcase IDs (${store.showcaseIds.slice(0, 6).join(', ')}…).`,
      },
    ],
    package_preview: {
      id: cleanId,
      language: LANG_LABEL_FOR_UI[record.language] || record.language,
      video_type: record.video_type.toUpperCase(),
      title: record.short_title || record.expression,
      youtubeVideoId: record.youtube_video_id || '',
      pedagogy: {
        target_expression: record.expression,
      },
    },
    catalogs: {
      themes: ['idioms_expressions', 'common_mistakes', 'cultural_facts'],
      difficulties: ['Beginner', 'Intermediate', 'Advanced'],
    },
  };
}
