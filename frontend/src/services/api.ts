import {
  ScriptRecord,
  UpdateScriptPayload,
  UpdateDescriptionPayload,
  UpdateTitlePayload,
  GeminiGeneratePayload,
  GeminiGenerateResult,
  GeminiTitleGeneratePayload,
  GeminiTitleGenerateResult,
  DoctorScriptPayload,
  DoctorScriptResult,
  MatrixCategoryData,
  BatchUpdateReadyPayload,
  CalendarEntriesData,
  CalendarPreflightResult,
  CalendarSchedulePayload,
  CalendarScheduleResult,
  YouTubeAuthStatusData,
  YouTubePreflightData,
  YouTubeUploadPayload,
  YouTubeUploadJob,
  SocialMediaLanguageVariant,
  SocialMediaCategory,
  SocialMediaTemplateMatrixData,
  SocialMediaContentPayload,
  SocialMediaPreviewResult,
  SocialMediaDraftResult,
  SocialMediaAssetRecord,
  LingoVerseEditorialResponse,
  LingoVerseExportResult,
  LingoVerseBatchExportResult,
  YouTubeDiscoverUploadsResult,
  YouTubeBackfillResult,
  ApiResponse,
} from '../types';

import {
  IS_DEMO_MODE,
  triggerDemoBlockedAction,
} from '../demo/config';
import {
  demoCheckCalendarId,
  demoDiscoverYouTubeUploads,
  demoFetchCalendarEntries,
  demoFetchLingoVerseEditorial,
  demoFetchMatrixCategory,
  demoFetchScriptById,
  demoFetchSocialMediaAssets,
  demoFetchSocialMediaTemplatesStatus,
  demoFetchYouTubeAuthStatus,
  demoFetchYouTubePreflight,
} from '../demo/demoApi';

const API_BASE = '/api';

export async function fetchScriptById(scriptId: string): Promise<ScriptRecord> {
  if (IS_DEMO_MODE) return demoFetchScriptById(scriptId);
  const cleanId = scriptId.trim().toUpperCase();
  const resp = await fetch(`${API_BASE}/sheets/script/${encodeURIComponent(cleanId)}`);
  const json: ApiResponse<ScriptRecord> = await resp.json();

  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.message || json.error || `Script ID '${cleanId}' not found.`);
  }

  return json.data;
}

export async function updateScriptFields(payload: UpdateScriptPayload): Promise<any> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('save_script', payload.script_id);
  const resp = await fetch(`${API_BASE}/sheets/script/${encodeURIComponent(payload.script_id)}/update-script`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json: ApiResponse = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.message || json.error || 'Failed to update script.');
  }

  return json.data;
}

export async function updateDescriptionField(payload: UpdateDescriptionPayload): Promise<any> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('save_description', payload.script_id);
  const resp = await fetch(`${API_BASE}/sheets/script/${encodeURIComponent(payload.script_id)}/update-description`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json: ApiResponse = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.message || json.error || 'Failed to update description.');
  }

  return json.data;
}

export async function updateTitleField(payload: UpdateTitlePayload): Promise<any> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('save_title', payload.script_id);
  const resp = await fetch(`${API_BASE}/sheets/script/${encodeURIComponent(payload.script_id)}/update-title`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      script_id: payload.script_id,
      short_title: payload.short_title,
    }),
  });

  const json: ApiResponse & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.detail || json.message || json.error || 'Failed to update title.');
  }

  return json.data;
}

export async function generateGeminiDescription(payload: GeminiGeneratePayload): Promise<GeminiGenerateResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('gemini_description', payload.script_id);
  const resp = await fetch(`${API_BASE}/gemini/generate-description`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json: ApiResponse<GeminiGenerateResult> = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.message || json.error || 'Gemini generation failed.');
  }

  return json.data;
}

export async function generateGeminiTitle(payload: GeminiTitleGeneratePayload): Promise<GeminiTitleGenerateResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('gemini_title', payload.script_id);
  const resp = await fetch(`${API_BASE}/gemini/generate-title`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json: ApiResponse<GeminiTitleGenerateResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Gemini title generation failed.');
  }

  return json.data;
}

export async function doctorScriptWithGemini(payload: DoctorScriptPayload): Promise<DoctorScriptResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('gemini_doctor', payload.script_id);
  const resp = await fetch(`${API_BASE}/gemini/doctor-script`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json: ApiResponse<DoctorScriptResult> = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.message || json.error || 'Gemini script doctoring failed.');
  }

  return json.data;
}

export async function fetchMatrixCategory(language: string, videoType: string): Promise<MatrixCategoryData> {
  if (IS_DEMO_MODE) return demoFetchMatrixCategory(language, videoType);
  const resp = await fetch(`${API_BASE}/sheets/matrix/${encodeURIComponent(language.toLowerCase())}/${encodeURIComponent(videoType.toLowerCase())}`);
  const json: ApiResponse<MatrixCategoryData> = await resp.json();

  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.message || json.error || `Failed to fetch matrix for ${language} ${videoType}.`);
  }

  return json.data;
}

export async function batchUpdateReady(payload: BatchUpdateReadyPayload): Promise<any> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('batch_ready', `${payload.language} / ${payload.video_type}`);
  const resp = await fetch(`${API_BASE}/sheets/matrix/batch-update-ready`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json: ApiResponse = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.message || json.error || 'Failed to update ready state in Google Sheet.');
  }

  return json.data;
}

export async function fetchCalendarEntries(
  month?: string,
  language?: string
): Promise<CalendarEntriesData> {
  if (IS_DEMO_MODE) return demoFetchCalendarEntries(month, language);
  const params = new URLSearchParams();
  if (month) params.set('month', month);
  if (language && language !== 'all') params.set('language', language);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const resp = await fetch(`${API_BASE}/calendar/entries${qs}`);
  const json: ApiResponse<CalendarEntriesData> = await resp.json();

  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.message || json.error || 'Failed to fetch launch calendar.');
  }

  return json.data;
}

export async function checkCalendarId(
  scriptId: string,
  launchDate: string
): Promise<CalendarPreflightResult> {
  if (IS_DEMO_MODE) return demoCheckCalendarId(scriptId, launchDate);
  const resp = await fetch(`${API_BASE}/calendar/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ script_id: scriptId.trim().toUpperCase(), launch_date: launchDate }),
  });

  const json: ApiResponse<CalendarPreflightResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || `Failed to check ID '${scriptId}'.`);
  }

  return json.data;
}

export async function scheduleCalendarId(
  payload: CalendarSchedulePayload
): Promise<ApiResponse<CalendarScheduleResult>> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('calendar_schedule', payload.script_id);
  const resp = await fetch(`${API_BASE}/calendar/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      script_id: payload.script_id.trim().toUpperCase(),
    }),
  });

  const json: ApiResponse<CalendarScheduleResult> & { detail?: string } = await resp.json();
  if (!resp.ok) {
    throw new Error(json.detail || json.message || json.error || 'Failed to schedule script on Launch Calendar.');
  }

  return json;
}

export async function unscheduleCalendarId(scriptId: string): Promise<any> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('calendar_unschedule', scriptId);
  const cleanId = scriptId.trim().toUpperCase();
  const resp = await fetch(`${API_BASE}/calendar/entries/${encodeURIComponent(cleanId)}`, {
    method: 'DELETE',
  });

  const json: ApiResponse & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.detail || json.message || json.error || `Failed to remove '${cleanId}' from calendar.`);
  }

  return json.data;
}

export async function syncCalendarFromSheets(
  month?: string,
  language?: string
): Promise<
  CalendarEntriesData & {
    synced_added: number;
    tabs_checked: number;
    errors: string[];
  }
> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('calendar_sync', month || undefined);
  const params = new URLSearchParams();
  if (month) params.set('month', month);
  if (language && language !== 'all') params.set('language', language);
  const qs = params.toString();

  const resp = await fetch(`${API_BASE}/calendar/sync${qs ? `?${qs}` : ''}`, {
    method: 'POST',
  });
  const json: ApiResponse & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.detail || json.message || json.error || 'Failed to sync Launch Calendar from Google Sheets.');
  }
  return json.data;
}

export async function fetchYouTubeAuthStatus(): Promise<YouTubeAuthStatusData> {
  if (IS_DEMO_MODE) return demoFetchYouTubeAuthStatus();
  const resp = await fetch(`${API_BASE}/youtube/auth/status`);
  const json: ApiResponse<YouTubeAuthStatusData> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed to load YouTube auth status.');
  }
  return json.data;
}

export async function startYouTubeOAuth(target: string): Promise<{ auth_url: string; state: string; target: string }> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('youtube_oauth', target);
  const resp = await fetch(`${API_BASE}/youtube/auth/start/${encodeURIComponent(target)}`, {
    method: 'POST',
  });
  const json: ApiResponse<{ auth_url: string; state: string; target: string }> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || `Failed to start OAuth for ${target}.`);
  }
  return json.data;
}

export async function disconnectYouTubeTarget(target: string): Promise<void> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('youtube_oauth', target);
  const resp = await fetch(`${API_BASE}/youtube/auth/${encodeURIComponent(target)}`, {
    method: 'DELETE',
  });
  const json: ApiResponse & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.detail || json.message || json.error || `Failed to disconnect ${target}.`);
  }
}

export async function fetchYouTubePreflight(scriptId: string): Promise<YouTubePreflightData> {
  if (IS_DEMO_MODE) return demoFetchYouTubePreflight(scriptId);
  const cleanId = scriptId.trim().toUpperCase();
  const resp = await fetch(`${API_BASE}/youtube/preflight/${encodeURIComponent(cleanId)}`);
  const json: ApiResponse<YouTubePreflightData> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || `Failed to load YouTube preflight for ${cleanId}.`);
  }
  return json.data;
}

export async function startYouTubeUpload(payload: YouTubeUploadPayload): Promise<YouTubeUploadJob> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('youtube_upload', payload.script_id);
  const resp = await fetch(`${API_BASE}/youtube/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      script_id: payload.script_id.trim().toUpperCase(),
    }),
  });
  const json: ApiResponse<YouTubeUploadJob> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed to start YouTube upload.');
  }
  return json.data;
}

export async function fetchYouTubeJob(jobId: string): Promise<YouTubeUploadJob> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('youtube_upload', jobId);
  const resp = await fetch(`${API_BASE}/youtube/jobs/${encodeURIComponent(jobId)}`);
  const json: ApiResponse<YouTubeUploadJob> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed to load upload job status.');
  }
  return json.data;
}

export async function retryYouTubeThumbnail(payload: {
  script_id: string;
  video_id: string;
  thumbnail_file_id: string;
}): Promise<any> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('youtube_upload', payload.script_id);
  const resp = await fetch(`${API_BASE}/youtube/retry-thumbnail`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json: ApiResponse & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.detail || json.message || json.error || 'Failed to apply custom thumbnail.');
  }
  return json.data;
}

export async function fetchSocialMediaTemplatesStatus(): Promise<SocialMediaTemplateMatrixData> {
  if (IS_DEMO_MODE) return demoFetchSocialMediaTemplatesStatus();
  const resp = await fetch(`${API_BASE}/social-media/templates/status`);
  const json: ApiResponse<SocialMediaTemplateMatrixData> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed to load social media template status.');
  }
  return json.data;
}

export async function uploadSocialMediaTemplate(
  languageVariant: SocialMediaLanguageVariant,
  category: SocialMediaCategory,
  file: File
): Promise<{ filename: string; width: number; height: number; exists: boolean }> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('social_upload_template', `${languageVariant} / ${category}`);
  const form = new FormData();
  form.append('file', file);
  const resp = await fetch(
    `${API_BASE}/social-media/templates/${encodeURIComponent(languageVariant)}/${encodeURIComponent(category)}`,
    { method: 'POST', body: form }
  );
  const json: ApiResponse & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed uploading master template.');
  }
  return json.data;
}

export async function generateSocialMediaContent(payload: {
  language_variant: SocialMediaLanguageVariant;
  category: SocialMediaCategory;
  topic?: string;
  script_id?: string;
}): Promise<SocialMediaDraftResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('social_generate', payload.script_id || payload.category);
  const resp = await fetch(`${API_BASE}/social-media/generate-content`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json: ApiResponse<SocialMediaDraftResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed drafting social media content.');
  }
  return json.data;
}

export async function previewSocialMediaImage(
  payload: SocialMediaContentPayload
): Promise<SocialMediaPreviewResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('social_generate', payload.script_id || payload.category);
  const resp = await fetch(`${API_BASE}/social-media/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json: ApiResponse<SocialMediaPreviewResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed rendering preview image.');
  }
  return json.data;
}

export async function renderSocialMediaImage(
  payload: SocialMediaContentPayload
): Promise<SocialMediaAssetRecord> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('social_generate', payload.script_id || payload.category);
  const resp = await fetch(`${API_BASE}/social-media/render`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json: ApiResponse<SocialMediaAssetRecord> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed rendering final social media image.');
  }
  return json.data;
}

export async function fetchSocialMediaAssets(params?: {
  language_variant?: SocialMediaLanguageVariant;
  category?: SocialMediaCategory;
}): Promise<{ assets: SocialMediaAssetRecord[] }> {
  if (IS_DEMO_MODE) return demoFetchSocialMediaAssets(params);
  const qs = new URLSearchParams();
  if (params?.language_variant) qs.set('language_variant', params.language_variant);
  if (params?.category) qs.set('category', params.category);
  const queryStr = qs.toString();
  const resp = await fetch(`${API_BASE}/social-media/assets${queryStr ? `?${queryStr}` : ''}`);
  const json: ApiResponse<{ assets: SocialMediaAssetRecord[] }> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed loading saved social media images.');
  }
  return json.data;
}

export async function deleteSocialMediaAsset(assetId: string): Promise<void> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('social_delete', assetId);
  const resp = await fetch(`${API_BASE}/social-media/assets/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
  });
  const json: ApiResponse & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success) {
    throw new Error(json.detail || json.message || json.error || 'Failed deleting social media image.');
  }
}

export async function fetchLingoVerseEditorial(scriptId: string): Promise<LingoVerseEditorialResponse> {
  if (IS_DEMO_MODE) return demoFetchLingoVerseEditorial(scriptId);
  const cleanId = scriptId.trim().toUpperCase();
  const resp = await fetch(`${API_BASE}/lingoverse/editorial/${encodeURIComponent(cleanId)}`);
  const json: ApiResponse<LingoVerseEditorialResponse> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || `Failed loading editorial state for ${cleanId}.`);
  }
  return json.data;
}

export async function saveLingoVerseEditorial(
  scriptId: string,
  payload: { sync_sheet?: boolean; title?: string; youtube_video_id?: string }
): Promise<LingoVerseEditorialResponse> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('lingoverse_save', scriptId);
  const cleanId = scriptId.trim().toUpperCase();
  const resp = await fetch(`${API_BASE}/lingoverse/editorial/${encodeURIComponent(cleanId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json: ApiResponse<LingoVerseEditorialResponse> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || `Failed saving settings for ${cleanId}.`);
  }
  return json.data;
}

export async function exportForLingoVerse(scriptId: string): Promise<LingoVerseExportResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('lingoverse_export', scriptId);
  const cleanId = scriptId.trim().toUpperCase();
  const resp = await fetch(`${API_BASE}/lingoverse/export/${encodeURIComponent(cleanId)}`, {
    method: 'POST',
  });
  const json: ApiResponse<LingoVerseExportResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || `Failed exporting ${cleanId}.`);
  }
  return json.data;
}

export async function batchExportForLingoVerse(scriptIds: string[]): Promise<LingoVerseBatchExportResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('lingoverse_export', `${scriptIds.length} IDs`);
  const resp = await fetch(`${API_BASE}/lingoverse/batch-export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ script_ids: scriptIds }),
  });
  const json: ApiResponse<LingoVerseBatchExportResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(json.detail || json.message || json.error || 'Failed batch exporting LingoVerse packages.');
  }
  return json.data;
}

export async function discoverYouTubeUploads(
  language: string,
  maxVideos = 200
): Promise<YouTubeDiscoverUploadsResult> {
  if (IS_DEMO_MODE) return demoDiscoverYouTubeUploads(language);
  const cleanLang = language.trim().toLowerCase();
  const resp = await fetch(
    `${API_BASE}/youtube/discover-uploads/${encodeURIComponent(cleanLang)}?max_videos=${maxVideos}`
  );
  const json: ApiResponse<YouTubeDiscoverUploadsResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(
      json.detail || json.message || json.error || `No se pudieron detectar videos para ${cleanLang}.`
    );
  }
  return json.data;
}

export async function backfillYouTubeMetaToSheets(
  items: { script_id: string; video_id: string; youtube_url?: string; publish_at?: string }[]
): Promise<YouTubeBackfillResult> {
  if (IS_DEMO_MODE) triggerDemoBlockedAction('youtube_backfill', `${items.length} item(s)`);
  const resp = await fetch(`${API_BASE}/youtube/backfill-sheets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  const json: ApiResponse<YouTubeBackfillResult> & { detail?: string } = await resp.json();
  if (!resp.ok || !json.success || !json.data) {
    throw new Error(
      json.detail || json.message || json.error || 'No se pudieron guardar los IDs en Google Sheets.'
    );
  }
  return json.data;
}
