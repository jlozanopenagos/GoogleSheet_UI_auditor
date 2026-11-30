import { useFieldHighlight } from '../hooks/useFieldHighlight';
import React, { useState, useEffect } from 'react';
import { ChevronDown, Copy, Check, Save, FileText, Pencil, Loader2, Calendar, Sparkles, ExternalLink } from 'lucide-react';
import { ScriptRecord } from '../types';
import { updateScriptFields, doctorScriptWithGemini } from '../services/api';

interface ScriptAuditorViewProps {
  script: ScriptRecord | null;
  onScriptUpdated: (updated: ScriptRecord) => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export const ScriptAuditorView: React.FC<ScriptAuditorViewProps> = ({
  script,
  onScriptUpdated,
  onError,
  onSuccess,
}) => {
  const revisionHighlight = useFieldHighlight<HTMLTextAreaElement>(script?.ID);
  const [showReference, setShowReference] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);

  useEffect(() => {
    if (!lastSavedId) return;
    const timeout = window.setTimeout(() => setLastSavedId(null), 2500);
    return () => window.clearTimeout(timeout);
  }, [lastSavedId]);
  const [initialScriptChanged, setInitialScriptChanged] = useState('');
  const [scriptChanged, setScriptChanged] = useState('');
  const [initialScriptReady, setInitialScriptReady] = useState(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [initialScriptDate, setInitialScriptDate] = useState('');
  const [scriptDate, setScriptDate] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDoctoring, setIsDoctoring] = useState(false);

  // Sync state when script or its fetched values change
  useEffect(() => {
    if (script) {
      const initialVal = script.SCRIPT_CHANGED || '';
      const initialReady = script.script_ready || false;
      const initialDate = script.script_date || '';
      setInitialScriptChanged(initialVal);
      setScriptChanged(initialVal);
      setInitialScriptReady(initialReady);
      setScriptReady(initialReady);
      setInitialScriptDate(initialDate);
      setScriptDate(initialDate);
    }
  }, [script?.ID, script?.SCRIPT_CHANGED, script?.script_ready, script?.script_date]);

  if (!script) {
    return (
      <p className="text-sm text-brand-text/80">Open a script to compare the original with its revision.</p>
    );
  }

  // Format language and video type for display
  const formatTag = (record: ScriptRecord) => {
    const lang = record.language ? record.language.charAt(0).toUpperCase() + record.language.slice(1).toLowerCase() : '';
    const vtype = record.video_type ? record.video_type.replace('_', ' ').toLowerCase() : '';
    return `${lang} · ${vtype}`;
  };

  // Check if script text or production metadata (Col E / Col F) has been modified
  const hasScriptChanged = scriptChanged !== initialScriptChanged;
  const hasMetaChanged = scriptReady !== initialScriptReady || scriptDate !== initialScriptDate;
  const hasUnsavedChanges = hasScriptChanged || hasMetaChanged;
  const isSaveEnabled = hasUnsavedChanges && !isUpdating && !isDoctoring;

  // Natural placeholder text when Column D is empty
  const placeholderText = `Write or doctor the new version of the script for "${script.expression || script.ID}" here...`;

  const handleCopyOriginal = async () => {
    if (!script.script) return;
    try {
      await navigator.clipboard.writeText(script.script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('Failed to copy text to clipboard.');
    }
  };

  const handleDoctorScript = async () => {
    if (!script.script || !script.script.trim()) {
      onError('Cannot doctor script: Original script in Column C is empty.');
      return;
    }

    setIsDoctoring(true);
    try {
      const res = await doctorScriptWithGemini({
        script_id: script.ID,
        expression: script.expression,
        original_script: script.script,
      });

      setScriptChanged(res.doctored_script);
      revisionHighlight.highlight();
      onSuccess(`Script doctored with Gemini (${res.word_count} words). Click 'Save revisions' to push to Google Sheets.`);
    } catch (err: any) {
      onError(err.message || 'Failed to doctor script with Gemini.');
    } finally {
      setIsDoctoring(false);
    }
  };

  const handleSave = async () => {
    if (!isSaveEnabled) return;
    setIsUpdating(true);

    try {
      await updateScriptFields({
        script_id: script.ID,
        SCRIPT_CHANGED: scriptChanged,
        script_ready: scriptReady,
        script_date: scriptDate,
      });

      // Update parent record
      const updated: ScriptRecord = {
        ...script,
        SCRIPT_CHANGED: scriptChanged,
        script_ready: scriptReady,
        script_date: scriptDate,
      };
      setInitialScriptChanged(scriptChanged);
      setInitialScriptReady(scriptReady);
      setInitialScriptDate(scriptDate);
      setLastSavedId(script.ID);
      onScriptUpdated(updated);
      onSuccess(`Successfully updated script revisions and status for ${script.ID} in Google Sheets.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update Google Sheet.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Target Expression & ID Header Label */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 record-context border rounded-2xl px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-card text-brand-accent border border-brand-border mono-font">
              {formatTag(script)}
            </span>
            {script.row_number && (
              <span className="text-xs text-brand-muted mono-font font-medium">
                Row #{script.row_number}
              </span>
            )}
          </div>
          <h2 key={script.ID} className="motion-appear text-lg font-bold text-brand-text mt-1.5 tracking-tight">
            Editing <span className="text-brand-accent mono-font font-extrabold">{script.ID}</span> · <span className="text-brand-text font-medium">"{script.expression || 'No expression label'}"</span>
          </h2>
        </div>

        {script.sheet_url && (
          <a
            href={script.sheet_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-brand-accent hover:text-brand-text bg-brand-card border border-brand-border px-3 py-1.5 rounded-xl hover:border-brand-accent transition-colors font-semibold"
          >
            <span>Open in Google Sheet</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* Side-by-Side Dual Script Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4">
        {/* Left Column: Column C (Original Script - Read Only) */}
        <button type="button" className="reference-toggle lg:hidden order-2 w-fit px-3 py-2 text-sm font-semibold text-brand-accent" aria-expanded={showReference} aria-controls="editor-reference" onClick={() => setShowReference(!showReference)}>
              <ChevronDown className="size-4" aria-hidden="true" />
              {showReference ? 'Hide original script' : 'Show original script'}
            </button>
            <div id="editor-reference" className={`${showReference ? 'flex' : 'hidden'} lg:flex order-3 lg:order-none min-w-0 flex-col border border-brand-border rounded-xl p-4`}>
          <div className="flex items-center justify-between pb-3 border-b border-brand-border mb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand-muted" aria-hidden="true" />
              <h3 className="font-bold text-sm text-brand-text">
                Original script <span className="text-xs text-brand-text/75 font-normal">(read-only)</span>
              </h3>
            </div>
            <button
              onClick={handleCopyOriginal}
              disabled={!script.script}
              className="flex items-center gap-1.5 px-3 py-1 bg-brand-card hover:bg-brand-accent/10 border border-brand-border/60 hover:border-brand-accent/60 disabled:opacity-40 text-xs font-semibold text-brand-text rounded-lg transition-colors"
              title="Copy original script"
            >
              {copied ? (
                <>
                  <Check className="motion-confirm w-3.5 h-3.5 text-brand-accent" />
                  <span className="text-brand-accent">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <div className="relative flex-1 min-h-[220px]">
            <textarea
              readOnly
              value={script.script || ''}
              placeholder="(Original script in Column C is empty)"
              className="w-full h-full min-h-[220px] p-4 bg-brand-input border border-brand-border rounded-xl text-brand-text/90 text-sm leading-relaxed resize-y selection:bg-brand-accent/40 cursor-text"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-brand-text/75">
            <span>Word count: {script.script ? script.script.trim().split(/\s+/).length : 0} words</span>
            <span>Character count: {script.script.length}</span>
          </div>
        </div>

        {/* Right Column: Column D (SCRIPT_CHANGED - Editable) */}
        <div className="flex min-w-0 flex-col editing-panel border rounded-xl p-4">
          <div className="flex items-center justify-between pb-3 border-b border-brand-border mb-3">
            <div className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              <h3 className="font-bold text-sm text-brand-text">
                Script revision <span className="text-xs text-brand-accent font-normal">(editable)</span>
              </h3>
            </div>
            {hasUnsavedChanges && (
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-warning/10 text-brand-text border border-brand-warning/40">
                Unsaved edits
              </span>
            )}
          </div>

          <div className="relative flex-1 min-h-[220px]">
            <textarea
              ref={revisionHighlight.ref}
              aria-label="Script revision"
              value={scriptChanged}
              onChange={(e) => setScriptChanged(e.target.value)}
              disabled={isUpdating || isDoctoring}
              placeholder={placeholderText}
              className="w-full h-full min-h-[220px] p-4 editing-field border focus:border-brand-accent rounded-xl text-brand-text text-sm leading-relaxed resize-y focus:ring-2 focus:ring-brand-accent/40 transition-all"
            />
          </div>
          <button
            onClick={handleDoctorScript}
            disabled={isDoctoring || isUpdating || !script.script}
            title="change the script with Gemini"
            className="workspace-action mt-2 self-start"
          >
            {isDoctoring ? (
              <Loader2 className="w-4 h-4 animate-spin text-brand-text" />
            ) : (
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            )}
            {isDoctoring ? 'Rewriting…' : 'Rewrite with Gemini'}
          </button>

          <div className="mt-3 flex items-center justify-between text-xs text-brand-text/75">
            <span>Word count: {scriptChanged ? scriptChanged.trim().split(/\s+/).length : 0} words</span>
            <span>Character count: {scriptChanged.length}</span>
          </div>

          {/* Under-the-box Controls: Column E, Column F and Update Button */}
          <div className="mt-5 pt-4 border-t border-brand-border flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Column E Checkbox: script_ready */}
              <label
                className={`flex items-center gap-3 p-3.5 rounded-xl border transition-all ${
                  hasScriptChanged || scriptChanged.trim().length > 0
                    ? 'bg-brand-card border-brand-border hover:border-brand-accent/60 cursor-pointer'
                    : 'bg-brand-card/40 border-brand-border/40 opacity-40 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  checked={scriptReady}
                  onChange={(e) => setScriptReady(e.target.checked)}
                  disabled={isUpdating || (!hasScriptChanged && scriptChanged.trim().length === 0)}
                  className="w-4 h-4 rounded accent-brand-accent bg-brand-dark border-brand-border focus:ring-brand-accent focus:ring-offset-brand-dark"
                />
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-brand-text">
                    Ready for production
                  </span>
                  <span className="text-[11px] text-brand-text/60">
                    Mark script finalized for production
                  </span>
                </div>
              </label>

              {/* Column F Date Input: script_date (DD/MM/YY) */}
              <div
                className={`flex flex-col p-3.5 rounded-xl border transition-all ${
                  hasScriptChanged || scriptChanged.trim().length > 0
                    ? 'bg-brand-card border-brand-border'
                    : 'bg-brand-card/40 border-brand-border/40 opacity-40'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-brand-text flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-accent" />
                    Scheduled date
                  </span>
                  <span className="text-[10px] text-brand-text/75 mono-font">DD/MM/YY</span>
                </div>
                <input
                  type="text"
                  aria-label="Scheduled date (DD/MM/YY)"
                  value={scriptDate}
                  onChange={(e) => setScriptDate(e.target.value)}
                  placeholder="31/01/26"
                  maxLength={10}
                  disabled={isUpdating || (!hasScriptChanged && scriptChanged.trim().length === 0)}
                  className="w-full px-2.5 py-1.5 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-xs font-semibold text-brand-text placeholder-brand-muted focus:ring-1 focus:ring-brand-accent mono-font"
                />
              </div>
            </div>

            <div className="editor-actions sticky bottom-0 z-20 editing-footer py-2">
            <p role="status" className="mb-1 flex items-center gap-1.5 text-xs text-brand-text/80">
              {!hasUnsavedChanges && lastSavedId === script.ID && <Check className="motion-confirm h-4 w-4 text-brand-ready" aria-hidden="true" />}
              {hasUnsavedChanges ? 'Unsaved changes' : lastSavedId === script.ID ? 'Saved to Google Sheets' : 'No unsaved changes'}
            </p>
            <button
              onClick={handleSave}
              disabled={!isSaveEnabled}
              className={`w-full py-3.5 px-6 rounded-xl font-bold text-sm  flex items-center justify-center gap-2 transition-all duration-200 ${
                isSaveEnabled
                  ? 'workspace-action-primary cursor-pointer'
                  : 'bg-brand-card/60 text-brand-text/65 cursor-not-allowed border border-brand-border'
              }`}
            >
              {isUpdating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-brand-text" />
                  <span>Saving changes to Google Sheets...</span>
                </>
              ) : isDoctoring ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-brand-text" />
                  <span>Doctoring script with Gemini...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>
                    {hasUnsavedChanges
                      ? `Save revisions to Google Sheets (${script.ID})`
                      : 'No changes to save'}
                  </span>
                </>
              )}
            </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

