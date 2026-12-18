import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  Layers,
  Loader2,
  PackageCheck,
  Save,
} from 'lucide-react';
import {
  LingoVerseBatchExportResult,
  LingoVerseEditorialResponse,
  LingoVerseExportResult,
  ScriptRecord,
} from '../types';
import {
  batchExportForLingoVerse,
  exportForLingoVerse,
  fetchLingoVerseEditorial,
  saveLingoVerseEditorial,
} from '../services/api';
import { IS_DEMO_MODE, isDemoModeBlockedError, triggerDemoBlockedAction } from '../demo/config';

interface LingoVerseExportPanelProps {
  script: ScriptRecord | null;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export const LingoVerseExportPanel: React.FC<LingoVerseExportPanelProps> = ({
  script,
  onError,
  onSuccess,
}) => {
  const [editorialData, setEditorialData] = useState<LingoVerseEditorialResponse | null>(null);
  const [isLoadingEditorial, setIsLoadingEditorial] = useState(false);
  const [isSavingEditorial, setIsSavingEditorial] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportResult, setExportResult] = useState<LingoVerseExportResult | null>(null);

  const [title, setTitle] = useState('');
  const [youtubeVideoId, setYoutubeVideoId] = useState('');
  const [syncSheet, setSyncSheet] = useState(true);

  const [batchIdsInput, setBatchIdsInput] = useState('');
  const [isBatchExporting, setIsBatchExporting] = useState(false);
  const [batchResult, setBatchResult] = useState<LingoVerseBatchExportResult | null>(null);

  const applyEditorialResponse = (data: LingoVerseEditorialResponse) => {
    setEditorialData(data);
    const st = data.editorial_state;
    setTitle(st.title || '');
    setYoutubeVideoId(st.youtube_video_id || '');
  };

  const loadEditorial = async (scriptId: string) => {
    setIsLoadingEditorial(true);
    setExportResult(null);
    try {
      const data = await fetchLingoVerseEditorial(scriptId);
      applyEditorialResponse(data);
    } catch (err: any) {
      setEditorialData(null);
      onError(err.message || `No se pudo cargar la ficha de ${scriptId}.`);
    } finally {
      setIsLoadingEditorial(false);
    }
  };

  useEffect(() => {
    if (script?.ID) {
      loadEditorial(script.ID);
    } else {
      setEditorialData(null);
      setExportResult(null);
    }
  }, [script?.ID]);

  const handleSaveEditorial = async () => {
    if (!script?.ID) return;
    setIsSavingEditorial(true);
    try {
      const saved = await saveLingoVerseEditorial(script.ID, {
        sync_sheet: syncSheet,
        title,
        youtube_video_id: youtubeVideoId,
      });
      applyEditorialResponse(saved);
      if (saved.sheet_sync_warning) {
        onError(`Guardado local OK, pero falló sincronización con Sheets: ${saved.sheet_sync_warning}`);
      } else {
        onSuccess(`Datos de YouTube guardados para ${script.ID}.`);
      }
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Error guardando la ficha.');
    } finally {
      setIsSavingEditorial(false);
    }
  };

  const handleExport = async () => {
    if (!script?.ID) return;
    setIsExporting(true);
    try {
      const saved = await saveLingoVerseEditorial(script.ID, {
        sync_sheet: syncSheet,
        title,
        youtube_video_id: youtubeVideoId,
      });
      applyEditorialResponse(saved);

      const res = await exportForLingoVerse(script.ID);
      setExportResult(res);
      if (res.exported) {
        onSuccess(`Exportado paquetes/${res.content_id}.json y actualizado batch.json.`);
      } else {
        onError(
          `${script.ID} quedó como borrador: faltan ${res.missing_fields.length} campo(s).`
        );
      }
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Error al exportar JSON.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleBatchExport = async () => {
    const ids = batchIdsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (ids.length === 0) {
      onError('Ingresa al menos un ID canónico (ej. EE01, FF04) para exportar el lote.');
      return;
    }
    setIsBatchExporting(true);
    try {
      const res = await batchExportForLingoVerse(ids);
      setBatchResult(res);
      onSuccess(
        `Lote completado: ${res.exported_count} exportado(s), ${res.draft_count} pendiente(s), ${res.error_count} error(es).`
      );
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Error ejecutando exportación por lotes.');
    } finally {
      setIsBatchExporting(false);
    }
  };

  const missingFields = exportResult?.missing_fields || editorialData?.missing_fields || [];
  const livePreview = editorialData
    ? {
        ...editorialData.package_preview,
        title: title.trim(),
        youtubeVideoId: youtubeVideoId.trim(),
      }
    : null;

  return (
    <div className="space-y-6">
      {/* 1. Single Script Enriched Exercise JSON Exporter */}
      {!script ? (
        <div className="rounded-2xl border border-brand-border bg-brand-surface/70 p-8 text-center">
          <FileJson className="w-8 h-8 text-brand-accent mx-auto mb-2" />
          <h3 className="text-base font-bold text-brand-text">Selecciona un ID para completar su JSON de ejercicios</h3>
          <p className="text-xs text-brand-muted max-w-md mx-auto mt-1">
            Carga el JSON base de <span className="mono-font">D:\AI\output\exercise_exports</span>, agrega{' '}
            <span className="mono-font text-brand-accent">title</span> (Short en YouTube) y{' '}
            <span className="mono-font text-brand-accent">youtubeVideoId</span>, y exporta{' '}
            <span className="mono-font">paquetes/&lt;ID&gt;.json</span> + <span className="mono-font">batch.json</span>.
          </p>
        </div>
      ) : isLoadingEditorial && !editorialData ? (
        <div className="flex flex-col items-center justify-center p-10 bg-brand-surface border border-brand-border rounded-2xl">
          <Loader2 className="w-6 h-6 text-brand-accent animate-spin mb-2" />
          <p className="text-xs font-semibold text-brand-text">Cargando JSON base y título en YouTube de {script.ID}...</p>
        </div>
      ) : editorialData ? (
        <div className="rounded-xl border border-brand-border bg-brand-surface p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-brand-border">
            <div>
              <h3 className="text-base font-bold text-brand-text flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-brand-accent" />
                <span>
                  Paquete LingoVerse:{' '}
                  <span className="mono-font text-brand-accent">{editorialData.editorial_state.content_id}.json</span>
                </span>
              </h3>
              <p className="text-xs text-brand-muted mt-0.5">
                Conserva intactos <span className="mono-font">pedagogy</span>, <span className="mono-font">context</span>,{' '}
                <span className="mono-font">script</span> (<span className="mono-font">script.title</span> local) y{' '}
                <span className="mono-font">exercise_config</span>, y añade <span className="mono-font">title</span> +{' '}
                <span className="mono-font">youtubeVideoId</span>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  editorialData.status === 'READY'
                    ? 'bg-brand-ready/15 border-brand-ready/40 text-brand-ready'
                    : 'bg-brand-warning/15 border-brand-warning/40 text-brand-warning'
                }`}
              >
                {editorialData.status}
              </span>
              {exportResult?.exported && (
                <a
                  href={`/api/lingoverse/export/${encodeURIComponent(script.ID)}/download`}
                  download={`${exportResult.content_id}.json`}
                  onClick={(e) => {
                    if (IS_DEMO_MODE) {
                      e.preventDefault();
                      triggerDemoBlockedAction('lingoverse_export', script.ID);
                    }
                  }}
                  className="workspace-action workspace-action-primary workspace-action-small"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar {exportResult.content_id}.json</span>
                </a>
              )}
            </div>
          </div>

          {missingFields.length > 0 && (
            <div className="rounded-xl border border-brand-warning/40 bg-brand-warning/10 p-3.5 space-y-1.5">
              <div className="text-xs font-bold text-brand-warning flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>Faltan datos obligatorios ({missingFields.length}):</span>
              </div>
              <ul className="list-disc pl-5 text-xs text-brand-text/90 space-y-0.5">
                {missingFields.map((m, idx) => (
                  <li key={`${m.field}-${idx}`}>
                    <span className="mono-font font-semibold">{m.field}</span>: {m.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {exportResult?.exported && (
            <div className="rounded-xl border border-brand-ready/40 bg-brand-ready/10 p-3 flex items-center gap-2 text-xs text-brand-ready font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="break-all">Exportado correctamente en: {exportResult.package_path}</span>
            </div>
          )}

          {/* Read-only source metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-brand-border bg-brand-card/50 px-3 py-2">
              <div className="text-brand-muted">id</div>
              <div className="font-bold mono-font text-brand-text mt-0.5">
                {editorialData.editorial_state.content_id}
              </div>
            </div>
            <div className="rounded-lg border border-brand-border bg-brand-card/50 px-3 py-2">
              <div className="text-brand-muted">language / video_type</div>
              <div className="font-bold mono-font text-brand-text mt-0.5">
                {editorialData.editorial_state.language} / {editorialData.editorial_state.video_type}
              </div>
            </div>
            <div className="rounded-lg border border-brand-border bg-brand-card/50 px-3 py-2">
              <div className="text-brand-muted">script.title (título local)</div>
              <div className="font-semibold text-brand-text mt-0.5 truncate" title={editorialData.editorial_state.local_script_title}>
                {editorialData.editorial_state.local_script_title || '(N/A)'}
              </div>
            </div>
            <div className="rounded-lg border border-brand-border bg-brand-card/50 px-3 py-2">
              <div className="text-brand-muted">JSON base</div>
              <div
                className={`font-semibold mt-0.5 truncate ${
                  editorialData.editorial_state.exercise_json_found ? 'text-brand-ready' : 'text-brand-warning'
                }`}
                title={editorialData.editorial_state.exercise_json_path || 'No encontrado'}
              >
                {editorialData.editorial_state.exercise_json_found
                  ? `${editorialData.editorial_state.editorial_code}_exercise.json`
                  : 'No encontrado'}
              </div>
            </div>
          </div>

          {/* Editable YouTube Short fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="lv-title" className="text-xs font-bold text-brand-muted">
                Título publicado en YouTube Short (`title`) *
              </label>
              <input
                id="lv-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="The old theater lucky secret"
                className="w-full px-3 py-2 bg-brand-input border border-brand-border rounded-lg text-xs text-brand-text"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lv-youtube-id" className="text-xs font-bold text-brand-muted">
                YouTube Video ID (`youtubeVideoId`) *
              </label>
              <input
                id="lv-youtube-id"
                type="text"
                value={youtubeVideoId}
                onChange={(e) => setYoutubeVideoId(e.target.value)}
                placeholder="vx6LmScBjms"
                className="w-full px-3 py-2 bg-brand-input border border-brand-border rounded-lg text-xs text-brand-text mono-font"
              />
            </div>
          </div>

          {/* Live enriched JSON preview */}
          {livePreview && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-brand-muted">Vista previa del JSON enriquecido</div>
              <pre className="p-3 rounded-xl border border-brand-border bg-brand-card/60 text-xs text-brand-text mono-font overflow-x-auto max-h-72">
                {JSON.stringify(livePreview, null, 2)}
              </pre>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-brand-border">
            <label className="inline-flex items-center gap-2 text-xs text-brand-muted cursor-pointer">
              <input
                type="checkbox"
                checked={syncSheet}
                onChange={(e) => setSyncSheet(e.target.checked)}
              />
              <span>Guardar también `youtube_video_id` y `youtube_url` en Google Sheets (Col K y L)</span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSaveEditorial}
                disabled={isSavingEditorial}
                className="workspace-action"
              >
                {isSavingEditorial ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Guardar borrador</span>
              </button>

              <button
                type="button"
                onClick={handleExport}
                disabled={isExporting}
                className="workspace-action workspace-action-primary"
              >
                {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
                <span>Exportar JSON</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 2. Batch Exporter */}
      <details className="rounded-xl border border-brand-border bg-brand-surface p-4">
        <summary className="cursor-pointer flex items-center gap-2 text-sm font-semibold text-brand-text">
          <Layers className="w-4 h-4 text-brand-accent" />
          <span>Exportar varios IDs por lotes (`paquetes/*.json` + `batch.json`)</span>
        </summary>
        <div className="mt-3 pt-3 border-t border-brand-border space-y-3">
          <textarea
            rows={3}
            value={batchIdsInput}
            onChange={(e) => setBatchIdsInput(e.target.value)}
            placeholder="Pega IDs separados por coma o espacio, ej: EE01, EG01, ER01, EF01..."
            aria-label="IDs para exportación por lotes"
            className="w-full p-2.5 bg-brand-input border border-brand-border rounded-lg text-xs text-brand-text mono-font"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-brand-muted">
              Toma cada <span className="mono-font">*_exercise.json</span>, lee <span className="mono-font">youtubeVideoId</span> de Columna K y el título publicado de YouTube (oEmbed).
            </span>
            <div className="flex items-center gap-2">
              {batchResult && batchResult.exported_count > 0 && (
                <a
                  href="/api/lingoverse/batch-export/download"
                  download="batch.json"
                  onClick={(e) => {
                    if (IS_DEMO_MODE) {
                      e.preventDefault();
                      triggerDemoBlockedAction('lingoverse_export', 'batch.json');
                    }
                  }}
                  className="workspace-action workspace-action-small"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar batch.json</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleBatchExport}
                disabled={isBatchExporting}
                className="workspace-action workspace-action-primary workspace-action-small"
              >
                {isBatchExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PackageCheck className="w-3.5 h-3.5" />}
                <span>{isBatchExporting ? 'Exportando lote...' : 'Exportar lote'}</span>
              </button>
            </div>
          </div>
          {batchResult && (
            <div className="rounded-lg border border-brand-border bg-brand-card/50 p-3 text-xs space-y-1">
              <div className="font-semibold text-brand-text">
                Exportados: {batchResult.exported_count} | Pendientes (sin YouTube ID):{' '}
                {batchResult.draft_count} | Errores: {batchResult.error_count}
              </div>
              {batchResult.drafts.length > 0 && (
                <div className="text-brand-warning">
                  Pendientes: {batchResult.drafts.map((d) => d.script_id).join(', ')}
                </div>
              )}
              {batchResult.errors.length > 0 && (
                <div className="text-brand-missing">
                  Errores: {batchResult.errors.map((e) => `${e.script_id} (${e.error})`).join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      </details>
    </div>
  );
};
