export interface ScriptRecord {
  ID: string;
  row_number?: number;
  expression: string;
  script: string;
  SCRIPT_CHANGED: string;
  script_ready: boolean;
  script_date: string;
  video_ready?: boolean;
  video_date?: string;
  short_description: string;
  short_title: string;
  youtube_video_id?: string;
  youtube_url?: string;
  variant?: string;
  scheduled_publish_at?: string;
  language: string;
  video_type: string;
  sheet_url?: string;
}

export interface UpdateScriptPayload {
  script_id: string;
  SCRIPT_CHANGED: string;
  script_ready: boolean;
  script_date: string;
}

export interface UpdateDescriptionPayload {
  script_id: string;
  short_description: string;
}

export interface UpdateTitlePayload {
  script_id: string;
  short_title: string;
}

export interface GeminiGeneratePayload {
  script_id: string;
  expression: string;
  script_changed: string;
}

export interface GeminiGenerateResult {
  script_id: string;
  short_description: string;
  word_count: number;
  character_count: number;
  hashtags: string[];
}

export interface GeminiTitleGeneratePayload {
  script_id: string;
  expression: string;
  script_changed: string;
  previous_titles?: string[];
}

export interface GeminiTitleGenerateResult {
  script_id: string;
  short_title: string;
  word_count: number;
  character_count: number;
  angle_used?: string;
}

export interface DoctorScriptPayload {
  script_id: string;
  expression: string;
  original_script: string;
}

export interface DoctorScriptResult {
  script_id: string;
  expression: string;
  doctored_script: string;
  word_count: number;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
}

export type ActiveTab =
  | 'script_auditor'
  | 'description_creation'
  | 'id_checklist'
  | 'launch_calendar'
  | 'youtube_upload'
  | 'social_media';

export type MatrixStatus = 'violet' | 'green' | 'yellow' | 'grey';

export interface MatrixItem {
  id: string;
  script_ready: boolean;
  video_ready: boolean;
  expression: string;
  script_date: string;
  launch_date?: string;
  launch_date_iso?: string;
  has_script_changed: boolean;
  has_short_description: boolean;
  short_title?: string;
  has_short_title?: boolean;
  status: MatrixStatus;
}

export interface MatrixCategoryData {
  language: string;
  video_type: string;
  sheet_url?: string;
  count: number;
  items: MatrixItem[];
}

export interface BatchUpdateReadyItem {
  id: string;
  script_ready: boolean;
  script_date?: string;
}

export interface BatchUpdateReadyPayload {
  language: string;
  video_type: string;
  updates: BatchUpdateReadyItem[];
}

export interface CalendarEntry {
  id: string;
  launch_date: string;      // YYYY-MM-DD
  sheet_date: string;       // DD/MM/YY
  language: string;
  video_type: string;
  expression: string;
  script_ready: boolean;
  video_ready: boolean;
  sheet_synced: boolean;
  scheduled_at: string;
}

export interface CalendarSummary {
  total: number;
  by_language: Record<string, number>;
  by_video_type: Record<string, number>;
  active_day_language_slots: number;
  fun_fact_days: number;
  triad_complete_days: number;
  triad_partial_days: number;
}

export interface CalendarEntriesData {
  entries: CalendarEntry[];
  summary: CalendarSummary;
}

export interface CalendarReadinessEvaluation {
  readiness_ok: boolean;
  has_script_changed: boolean;
  script_ready: boolean;
  has_short_description: boolean;
  can_auto_check_col_e: boolean;
  missing_reasons: string[];
  recommended_action?: 'script_auditor' | 'description_creation' | 'auto_check_col_e' | null;
}

export interface CalendarCadenceEvaluation {
  cadence_ok: boolean;
  warnings: string[];
  day_slot_count: number;
  existing_day_entries: CalendarEntry[];
  already_scheduled_entry?: CalendarEntry | null;
  is_same_date: boolean;
  move_note: string;
}

export interface CalendarPreflightResult {
  record: ScriptRecord;
  iso_date: string;
  sheet_date: string;
  readiness: CalendarReadinessEvaluation;
  cadence: CalendarCadenceEvaluation;
}

export interface CalendarSchedulePayload {
  script_id: string;
  launch_date: string;
  auto_check_script_ready?: boolean;
  force_override?: boolean;
  allow_move?: boolean;
}

export interface CalendarScheduleResult {
  entry?: CalendarEntry;
  sheet_synced?: boolean;
  sheet_sync_warning?: string;
  requires_readiness?: boolean;
  requires_override?: boolean;
  iso_date?: string;
  sheet_date?: string;
  readiness: CalendarReadinessEvaluation;
  cadence: CalendarCadenceEvaluation;
  record: ScriptRecord;
}

export interface YouTubeTargetStatus {
  target: string;
  connected: boolean;
  channel_id: string;
  channel_title: string;
  channel_thumbnail: string;
  account_email: string;
  connected_at: string;
  has_playlist_scope?: boolean;
}

export interface YouTubePlaylistItem {
  playlist_id: string;
  title: string;
}

export interface YouTubeAuthStatusData {
  client_secret_configured: boolean;
  client_secret_path: string;
  targets: Record<string, YouTubeTargetStatus>;
}

export interface DriveAssetItem {
  file_id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  variant: string;
  preview_url: string;
}

export interface DriveScriptAssets {
  folder_id: string;
  folder_url: string;
  video: DriveAssetItem | null;
  thumbnails: DriveAssetItem[];
  requires_thumbnail_choice: boolean;
}

export interface YouTubeUploadHistoryRecord {
  script_id: string;
  video_id: string;
  studio_url: string;
  watch_url: string;
  language: string;
  channel_title: string;
  title: string;
  visibility_mode: string;
  publish_at_utc: string;
  publish_at_bogota: string;
  playlist_id?: string;
  playlist_title?: string;
  playlist_added?: boolean;
  thumbnail_file_id: string;
  thumbnail_variant: string;
  thumbnail_applied: boolean;
  uploaded_at: string;
}

export interface YouTubePreflightData {
  record: ScriptRecord;
  channel_status: YouTubeTargetStatus;
  drive_status: YouTubeTargetStatus;
  drive_assets: DriveScriptAssets | null;
  drive_error: string;
  playlists?: YouTubePlaylistItem[];
  recommended_playlist_id?: string;
  playlists_error?: string;
  suggested_launch_date: string;
  prior_upload: YouTubeUploadHistoryRecord | null;
}

export interface YouTubeUploadPayload {
  script_id: string;
  thumbnail_file_id: string;
  playlist_id?: string;
  playlist_title?: string;
  visibility_mode: 'scheduled' | 'public' | 'private';
  scheduled_date: string;
  scheduled_time: string;
  timezone_name: string;
}

export interface YouTubeUploadJob {
  job_id: string;
  script_id: string;
  language: string;
  channel_title: string;
  stage: 'queued' | 'downloading_drive' | 'uploading_video' | 'adding_to_playlist' | 'waiting_processing' | 'setting_thumbnail' | 'completed' | 'failed';
  progress_pct: number;
  message: string;
  video_id: string;
  studio_url: string;
  watch_url: string;
  visibility_mode: string;
  publish_at_utc: string;
  publish_at_bogota: string;
  playlist_id?: string;
  playlist_title?: string;
  playlist_added?: boolean;
  playlist_warning?: string;
  thumbnail_file_id: string;
  thumbnail_variant: string;
  thumbnail_applied: boolean;
  thumbnail_warning: string;
  error: string;
}

export type SocialMediaLanguageVariant =
  | 'english'
  | 'french'
  | 'spanish_spain'
  | 'spanish_latam'
  | 'italian';

export type SocialMediaCategory = 'expression' | 'game' | 'roleplay' | 'fun_fact';

export interface SocialDialogueTurn {
  speaker: string;
  line: string;
}

export interface SocialMediaTemplateSlot {
  language_variant: SocialMediaLanguageVariant;
  language_label: string;
  category: SocialMediaCategory;
  surface_color: string;
  exists: boolean;
  filename: string;
  width: number;
  height: number;
}

export interface SocialMediaTemplateMatrixData {
  ready_count: number;
  total_count: number;
  language_variants: SocialMediaLanguageVariant[];
  categories: SocialMediaCategory[];
  category_surface_colors: Record<SocialMediaCategory, string>;
  canvas: number[];
  slots: SocialMediaTemplateSlot[];
}

export interface SocialMediaContentPayload {
  language_variant: SocialMediaLanguageVariant;
  category: SocialMediaCategory;
  heading?: string;
  expression?: string;
  explanation?: string;
  example?: string;
  question?: string;
  options?: string[];
  correct_answer?: string;
  dialogue?: SocialDialogueTurn[];
  prompt_gap?: string;
  fact?: string;
  additional_context?: string;
  engagement_question?: string;
  show_guides?: boolean;
  use_placeholder_if_missing?: boolean;
  script_id?: string;
}

export interface SocialMediaLayoutReport {
  width: number;
  height: number;
  language_variant: SocialMediaLanguageVariant;
  category: SocialMediaCategory;
  surface_color: string;
  used_placeholder: boolean;
  template_exists: boolean;
  text_region_px: number[];
  content_height_px: number;
  max_height_px: number;
  utilization_pct: number;
  font_sizes_px: { role: string; size_px: number }[];
}

export interface SocialMediaPreviewResult {
  image_base64: string;
  layout_report: SocialMediaLayoutReport;
  used_placeholder: boolean;
  template_exists: boolean;
}

export interface SocialMediaDraftResult extends SocialMediaContentPayload {
  model_used?: string;
}

export interface SocialMediaAssetRecord {
  asset_id: string;
  language_variant: SocialMediaLanguageVariant;
  category: SocialMediaCategory;
  surface_color: string;
  filename: string;
  relative_path: string;
  image_url: string;
  download_url: string;
  script_id: string;
  correct_answer: string;
  content: SocialMediaContentPayload;
  layout_report: SocialMediaLayoutReport;
  created_at: string;
  status: string;
}

export interface LingoVerseMissingField {
  field: string;
  message: string;
}

export interface LingoVerseEditorialState {
  editorial_code: string;
  content_id: string;
  language: string;
  video_type: string;
  title: string;
  local_script_title: string;
  youtube_video_id: string;
  youtube_url: string;
  exercise_json_found: boolean;
  exercise_json_path: string;
}

export interface LingoVersePackage {
  id: string;
  language: string;
  video_type: string;
  title: string;
  youtubeVideoId: string;
  [key: string]: any;
}

export interface LingoVerseEditorialResponse {
  record?: ScriptRecord;
  editorial_state: LingoVerseEditorialState;
  status: 'READY' | 'DRAFT';
  ready_to_export: boolean;
  missing_fields: LingoVerseMissingField[];
  package_preview: LingoVersePackage;
  catalogs: Record<string, any>;
  sheet_sync_warning?: string;
}

export interface LingoVerseExportResult {
  exported: boolean;
  status: 'READY' | 'DRAFT';
  content_id: string;
  editorial_code: string;
  missing_fields: LingoVerseMissingField[];
  package_path: string;
  package: LingoVersePackage;
}

export interface LingoVerseBatchExportResult {
  exported_count: number;
  draft_count: number;
  error_count: number;
  batch_path?: string;
  exported: { script_id: string; content_id: string; package: LingoVersePackage }[];
  drafts: { script_id: string; missing_fields: LingoVerseMissingField[] }[];
  errors: { script_id: string; error: string }[];
}

export interface YouTubeDiscoveredMatch {
  script_id: string;
  language: string;
  video_type: string;
  expression: string;
  sheet_title: string;
  video_id: string;
  youtube_url: string;
  youtube_title: string;
  privacy_status: string;
  publish_at: string;
  published_at: string;
  thumbnail_url: string;
  score: number;
  confidence: 'high' | 'medium';
  match_reason: string;
  already_in_sheet: boolean;
}

export interface YouTubeUnmatchedVideo {
  video_id: string;
  youtube_url: string;
  title: string;
  description: string;
  privacy_status: string;
  publish_at: string;
  published_at: string;
  thumbnail_url: string;
}

export interface YouTubeDiscoverUploadsResult {
  language: string;
  channel_id: string;
  channel_title: string;
  total_youtube_videos: number;
  total_sheet_rows: number;
  matched_count: number;
  already_in_sheet_count: number;
  pending_sync_count: number;
  matches: YouTubeDiscoveredMatch[];
  unmatched_videos: YouTubeUnmatchedVideo[];
  sheet_errors: string[];
}

export interface YouTubeBackfillResult {
  updated_count: number;
  failed_count: number;
  updated: { script_id: string; video_id: string; youtube_url: string }[];
  failed: { script_id: string; video_id: string; error: string }[];
}

