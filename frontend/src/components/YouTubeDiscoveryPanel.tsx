import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Radar,
  Save,
  Search,
} from 'lucide-react';
import {
  YouTubeAuthStatusData,
  YouTubeDiscoverUploadsResult,
  YouTubeDiscoveredMatch,
  YouTubeUnmatchedVideo,
} from '../types';
import { backfillYouTubeMetaToSheets, discoverYouTubeUploads } from '../services/api';
import { isDemoModeBlockedError } from '../demo/config';

interface YouTubeDiscoveryPanelProps {
  authStatus: YouTubeAuthStatusData | null;
  preferredLanguage?: string;
  onBackfillComplete?: () => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

const LANGUAGES: { id: string; label: string }[] = [
  { id: 'english', label: 'English' },
  { id: 'french', label: 'French' },
  { id: 'spanish', label: 'Spanish' },
  { id: 'italian', label: 'Italian' },
];

export const YouTubeDiscoveryPanel: React.FC<YouTubeDiscoveryPanelProps> = ({
  authStatus,
  preferredLanguage,
  onBackfillComplete,
  onError,
  onSuccess,
}) => {
  const [selectedLang, setSelectedLang] = useState<string>('english');
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<YouTubeDiscoverUploadsResult | null>(null);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [overrideIdByVideo, setOverrideIdByVideo] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [manualIdByVideo, setManualIdByVideo] = useState<Record<string, string>>({});
  const [savingManualVideoId, setSavingManualVideoId] = useState<string | null>(null);

  const getEffectiveScriptId = (m: YouTubeDiscoveredMatch): string =>
    (overrideIdByVideo[m.video_id] ?? m.script_id).trim().toUpperCase();

  useEffect(() => {
    const cleanPref = String(preferredLanguage || '').trim().toLowerCase();
    if (LANGUAGES.some((l) => l.id === cleanPref)) {
      setSelectedLang(cleanPref);
      return;
    }
    if (authStatus?.targets) {
      const firstConnected = LANGUAGES.find((l) => authStatus.targets[l.id]?.connected);
      if (firstConnected) {
        setSelectedLang(firstConnected.id);
      }
    }
  }, [preferredLanguage, authStatus]);

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const data = await discoverYouTubeUploads(selectedLang);
      setScanResult(data);
      const initialSelected: Record<string, boolean> = {};
      for (const m of data.matches) {
        if (!m.already_in_sheet && m.confidence === 'high') {
          initialSelected[m.video_id] = true;
        }
      }
      setOverrideIdByVideo({});
      setSelectedMap(initialSelected);
      onSuccess(
        `Detectados ${data.total_youtube_videos} videos en YouTube; ${data.matched_count} coincidencias con Google Sheets.`
      );
    } catch (err: any) {
      onError(err.message || 'No se pudieron detectar los videos subidos en YouTube.');
    } finally {
      setIsScanning(false);
    }
  };

  const toggleSelect = (videoId: string, checked: boolean) => {
    setSelectedMap((prev) => ({ ...prev, [videoId]: checked }));
  };

  const handleOverrideScriptId = (videoId: string, rawVal: string) => {
    const clean = rawVal.toUpperCase();
    setOverrideIdByVideo((prev) => ({ ...prev, [videoId]: clean }));
    if (clean.trim()) {
      setSelectedMap((prev) => ({ ...prev, [videoId]: true }));
    }
  };

  const selectedMatches: YouTubeDiscoveredMatch[] = (scanResult?.matches || []).filter((m) =>
    Boolean(selectedMap[m.video_id])
  );

  const handleSaveSelected = async () => {
    if (!scanResult || selectedMatches.length === 0) return;
    const emptyEntry = selectedMatches.find((m) => !getEffectiveScriptId(m));
    if (emptyEntry) {
      onError(`El video ${emptyEntry.video_id} tiene el ID local vacío.`);
      return;
    }

    setIsSaving(true);
    try {
      const res = await backfillYouTubeMetaToSheets(
        selectedMatches.map((m) => ({
          script_id: getEffectiveScriptId(m),
          video_id: m.video_id,
          youtube_url: m.youtube_url,
          publish_at: m.publish_at || m.published_at || '',
        }))
      );

      const updatedByVid = new Map(res.updated.map((u) => [u.video_id, u.script_id]));
      const updatedMatches = scanResult.matches.map((m) => {
        const savedSid = updatedByVid.get(m.video_id);
        if (!savedSid) return m;
        const wasOverridden = savedSid !== m.script_id;
        return {
          ...m,
          script_id: savedSid,
          already_in_sheet: true,
          ...(wasOverridden
            ? {
                match_reason: 'Confirmado manualmente',
                confidence: 'high' as const,
                score: 1,
                expression: '',
              }
            : {}),
        };
      });

      const clearedSelection: Record<string, boolean> = { ...selectedMap };
      const clearedOverrides: Record<string, string> = { ...overrideIdByVideo };
      updatedByVid.forEach((_, vid) => {
        delete clearedSelection[vid];
        delete clearedOverrides[vid];
      });
      setSelectedMap(clearedSelection);
      setOverrideIdByVideo(clearedOverrides);

      const alreadyCount = updatedMatches.filter((m) => m.already_in_sheet).length;
      setScanResult({
        ...scanResult,
        matches: updatedMatches,
        already_in_sheet_count: alreadyCount,
        pending_sync_count: updatedMatches.length - alreadyCount,
      });

      onSuccess(
        `Guardados ${res.updated_count} ID(s) en Google Sheets (Columnas K y L)` +
          (res.failed_count ? ` (${res.failed_count} con error).` : '.')
      );
      if (res.updated_count > 0 && onBackfillComplete) {
        onBackfillComplete();
      }
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Error guardando coincidencias en Google Sheets.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLinkManual = async (video: YouTubeUnmatchedVideo) => {
    const rawSid = (manualIdByVideo[video.video_id] || '').trim().toUpperCase();
    if (!rawSid) {
      onError('Escribe primero un ID canónico (ej. EE01) para vincular.');
      return;
    }
    setSavingManualVideoId(video.video_id);
    try {
      const res = await backfillYouTubeMetaToSheets([
        {
          script_id: rawSid,
          video_id: video.video_id,
          youtube_url: video.youtube_url,
          publish_at: video.publish_at || video.published_at || '',
        },
      ]);
      if (res.updated_count > 0 && scanResult) {
        const linkedMatch: YouTubeDiscoveredMatch = {
          script_id: rawSid,
          language: scanResult.language,
          video_type: '',
          expression: '',
          sheet_title: '',
          video_id: video.video_id,
          youtube_url: video.youtube_url,
          youtube_title: video.title,
          privacy_status: video.privacy_status,
          publish_at: video.publish_at,
          published_at: video.published_at,
          thumbnail_url: video.thumbnail_url,
          score: 1,
          confidence: 'high',
          match_reason: 'Vinculado manualmente',
          already_in_sheet: true,
        };
        const updatedMatches = [linkedMatch, ...scanResult.matches];
        const remainingUnmatched = scanResult.unmatched_videos.filter(
          (v) => v.video_id !== video.video_id
        );
        const alreadyCount = updatedMatches.filter((m) => m.already_in_sheet).length;
        setScanResult({
          ...scanResult,
          matches: updatedMatches,
          unmatched_videos: remainingUnmatched,
          matched_count: updatedMatches.length,
          already_in_sheet_count: alreadyCount,
          pending_sync_count: updatedMatches.length - alreadyCount,
        });
        setManualIdByVideo((prev) => {
          const next = { ...prev };
          delete next[video.video_id];
          return next;
        });
        onSuccess(`Vinculado ${rawSid} -> ${video.video_id} en Columnas K y L.`);
        if (onBackfillComplete) onBackfillComplete();
      }
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || `No se pudo vincular ${rawSid}.`);
    } finally {
      setSavingManualVideoId(null);
    }
  };

  const targetConnected = authStatus?.targets?.[selectedLang]?.connected;

  return (
    <details
      id="youtube-discovery-panel"
      className="rounded-xl border border-brand-border bg-brand-surface p-3"
    >
      <summary className="cursor-pointer px-1 py-1 text-sm font-semibold text-brand-text flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <Radar className="w-4 h-4 text-brand-accent" />
          <span>Detectar videos ya subidos en YouTube (Solo lectura)</span>
        </span>
        <span className="text-xs font-normal text-brand-muted">
          Cruza videos del canal contra Columna J, I y B para rellenar Columnas K y L
        </span>
      </summary>

      <div className="mt-3 space-y-4 border-t border-brand-border pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="yt-discover-language"
              className="text-xs font-semibold text-brand-text/80"
            >
              Canal:
            </label>
            <select
              id="yt-discover-language"
              value={selectedLang}
              onChange={(e) => setSelectedLang(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-brand-input border border-brand-border text-xs text-brand-text"
            >
              {LANGUAGES.map((l) => {
                const conn = authStatus?.targets?.[l.id]?.connected;
                return (
                  <option key={l.id} value={l.id}>
                    {l.label} ({conn ? 'Conectado' : 'Sin conectar'})
                  </option>
                );
              })}
            </select>
            {targetConnected === false && (
              <span className="text-xs text-brand-warning inline-flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Conecta este canal primero en Connections</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleScan}
            disabled={isScanning}
            className="workspace-action workspace-action-primary"
          >
            {isScanning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>
              {isScanning ? 'Escaneando canal...' : 'Detectar videos ya subidos en YouTube'}
            </span>
          </button>
        </div>

        {scanResult && (
          <div className="space-y-4">
            {/* Summary Pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-brand-card border border-brand-border text-brand-text font-semibold">
                Videos en YouTube: {scanResult.total_youtube_videos}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-brand-accent/15 border border-brand-accent/40 text-brand-text font-semibold">
                Coincidencias: {scanResult.matched_count}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-brand-ready/15 border border-brand-ready/40 text-brand-ready font-semibold">
                Ya en Col K: {scanResult.already_in_sheet_count}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-brand-warning/15 border border-brand-warning/40 text-brand-warning font-semibold">
                Pendientes: {scanResult.pending_sync_count}
              </span>
            </div>

            {scanResult.sheet_errors.length > 0 && (
              <div className="rounded-lg border border-brand-warning/40 bg-brand-warning/10 p-2.5 text-xs text-brand-warning">
                Errores al leer alguna hoja: {scanResult.sheet_errors.join(' | ')}
              </div>
            )}

            {/* Matches Table */}
            {scanResult.matches.length === 0 ? (
              <p className="text-xs text-brand-muted">
                No se encontraron coincidencias automáticas entre YouTube y Google Sheets.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-brand-muted">
                    Selecciona los registros que deseas escribir en Columnas K (ID) y L (URL):
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveSelected}
                    disabled={isSaving || selectedMatches.length === 0}
                    className="workspace-action workspace-action-primary workspace-action-small"
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>
                      Guardar seleccionados en Google Sheets (Col K y L) ({selectedMatches.length})
                    </span>
                  </button>
                </div>

                <div className="rounded-xl border border-brand-border overflow-hidden">
                  <div className="hidden md:grid md:grid-cols-[2.25rem_8.5rem_minmax(0,1fr)_11rem_7rem] gap-3 bg-brand-card px-3 py-2 text-xs font-semibold text-brand-text/80 border-b border-brand-border">
                    <div>Sel</div>
                    <div>ID Guion</div>
                    <div>Video YouTube</div>
                    <div>Coincidencia</div>
                    <div>Estado</div>
                  </div>
                  <div className="divide-y divide-brand-border bg-brand-surface/50">
                    {scanResult.matches.map((m) => {
                      const effectiveId = getEffectiveScriptId(m);
                      const isOverridden =
                        overrideIdByVideo[m.video_id] !== undefined &&
                        effectiveId !== m.script_id;
                      return (
                        <div
                          key={m.video_id}
                          className="grid grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[2.25rem_8.5rem_minmax(0,1fr)_11rem_7rem] gap-2.5 md:gap-3 p-3 text-xs hover:bg-brand-card/40 items-start"
                        >
                          <div className="col-start-1 row-start-1 pt-1 md:pt-0.5">
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar ${effectiveId || m.video_id}`}
                              checked={Boolean(selectedMap[m.video_id])}
                              onChange={(e) => toggleSelect(m.video_id, e.target.checked)}
                            />
                          </div>

                          <div className="col-start-2 row-start-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 md:block">
                              <input
                                type="text"
                                aria-label={`ID local para ${m.video_id}`}
                                value={overrideIdByVideo[m.video_id] ?? m.script_id}
                                onChange={(e) => handleOverrideScriptId(m.video_id, e.target.value)}
                                disabled={isSaving}
                                placeholder="EE01"
                                className="w-24 px-2 py-1 rounded bg-brand-input border border-brand-border text-xs font-bold mono-font text-brand-accent focus:outline-none focus:border-brand-accent"
                              />
                              {isOverridden ? (
                                <div className="text-[11px] text-brand-warning md:mt-0.5">
                                  Corregido (era {m.script_id})
                                </div>
                              ) : (
                                m.expression && (
                                  <div className="text-[11px] text-brand-muted truncate max-w-full md:mt-0.5">
                                    {m.expression}
                                  </div>
                                )
                              )}
                            </div>
                          </div>

                          <div className="col-span-3 md:col-span-1 md:col-start-3 md:row-start-1 min-w-0">
                            <div className="font-semibold text-brand-text break-words">
                              {m.youtube_title || '(Sin título)'}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-brand-muted">
                              <a
                                href={m.youtube_url}
                                target="_blank"
                                rel="noreferrer"
                                className="mono-font text-brand-accent hover:underline inline-flex items-center gap-1"
                              >
                                <span>{m.video_id}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              {m.privacy_status && (
                                <span className="px-1.5 py-0.5 rounded bg-brand-card border border-brand-border uppercase text-[10px]">
                                  {m.privacy_status}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="col-span-3 md:col-span-1 md:col-start-4 md:row-start-1 min-w-0">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md font-semibold text-[10px] mr-1.5 ${
                                m.confidence === 'high'
                                  ? 'bg-brand-ready/15 text-brand-ready'
                                  : 'bg-brand-warning/15 text-brand-warning'
                              }`}
                            >
                              {m.confidence === 'high' ? 'Alta' : 'Media'} ({Math.round(m.score * 100)}%)
                            </span>
                            <div className="text-[11px] text-brand-muted mt-0.5 break-words">{m.match_reason}</div>
                          </div>

                          <div className="col-start-3 row-start-1 justify-self-end md:col-start-5 md:row-start-1 md:justify-self-start">
                            {m.already_in_sheet ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-ready/15 text-brand-ready font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Ya en Col K</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-warning/15 text-brand-warning font-semibold">
                                <span>Pendiente</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Unmatched Videos */}
            {scanResult.unmatched_videos.length > 0 && (
              <details className="rounded-lg border border-brand-border bg-brand-card/40 p-2.5">
                <summary className="cursor-pointer text-xs font-semibold text-brand-text">
                  Videos sin coincidencia automática ({scanResult.unmatched_videos.length})
                </summary>
                <div className="mt-2.5 space-y-2">
                  {scanResult.unmatched_videos.map((v) => (
                    <div
                      key={v.video_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-border bg-brand-surface p-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-brand-text truncate">
                          {v.title || '(Sin título)'}
                        </div>
                        <a
                          href={v.youtube_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mono-font text-[11px] text-brand-accent hover:underline inline-flex items-center gap-1"
                        >
                          <span>{v.video_id}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={manualIdByVideo[v.video_id] || ''}
                          onChange={(e) =>
                            setManualIdByVideo((prev) => ({
                              ...prev,
                              [v.video_id]: e.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="ID (ej. EE01)"
                          aria-label={`ID manual para ${v.video_id}`}
                          className="w-24 px-2 py-1 rounded bg-brand-input border border-brand-border text-xs mono-font text-brand-text"
                        />
                        <button
                          type="button"
                          onClick={() => handleLinkManual(v)}
                          disabled={savingManualVideoId === v.video_id}
                          className="workspace-action workspace-action-small"
                        >
                          {savingManualVideoId === v.video_id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Link2 className="w-3 h-3" />
                          )}
                          <span>Vincular</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </div>
    </details>
  );
};
