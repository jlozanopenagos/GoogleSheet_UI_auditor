import { GeminiProposal } from '../components/GeminiProposal';
import { useGeminiProposal } from '../hooks/useGeminiProposal';
import { CopyButton } from '../components/CopyButton';
import { useFieldHighlight } from '../hooks/useFieldHighlight';
import React, { useState, useEffect } from 'react';
import { ChevronDown, Check, Save, FileText, Pencil, Loader2, Calendar, Sparkles, AlertCircle } from 'lucide-react';
import { ScriptRecord } from '../types';
import { updateScriptFields, doctorScriptWithGemini } from '../services/api';
import { isDemoModeBlockedError } from '../demo/config';

interface ScriptAuditorViewProps {
  script: ScriptRecord | null;
  recordLookup?: React.ReactNode;
  onDraftChange?: (dirty: boolean) => void;
  onScriptUpdated: (updated: ScriptRecord) => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export const ScriptAuditorView: React.FC<ScriptAuditorViewProps> = ({
  script,
  recordLookup,
  onDraftChange,
  onScriptUpdated,
  onError,
  onSuccess,
}) => {
  const revisionHighlight = useFieldHighlight<HTMLTextAreaElement>(script?.ID);
  const [showReference, setShowReference] = useState(false);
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
  const [saveError, setSaveError] = useState<string | null>(null);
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

  const revisionProposal = useGeminiProposal(scriptChanged, initialScriptChanged, (text) => {
    setScriptChanged(text);
    revisionHighlight.highlight();
  });

  const hasDraft = scriptChanged !== initialScriptChanged || scriptReady !== initialScriptReady || scriptDate !== initialScriptDate;
  useEffect(() => onDraftChange?.(hasDraft), [hasDraft, onDraftChange]);

  if (!script) {
    return (
      <p className="text-sm text-brand-text/80">Open a script to compare the original with its revision.</p>
    );
  }

  // Format language and video type for display
  const formatTag = (record: ScriptRecord) => {
    const lang = record.language ? record.language.charAt(0).toUpperCase() + record.language.slice(1).toLowerCase() : '';
    const vtype = record.video_type ? record.video_type.replace('_', ' ').toLowerCase().replace(/^./, (first) => first.toUpperCase()) : '';
    return `${lang} · ${vtype}`;
  };

  // Check if script text or production metadata (Col E / Col F) has been modified
  const hasScriptChanged = scriptChanged !== initialScriptChanged;
  const hasUnsavedChanges = hasDraft;
  const visibleSaveError = hasUnsavedChanges ? saveError : null;
  const isSaveEnabled = hasUnsavedChanges && !isUpdating && !isDoctoring;

  // Natural placeholder text when Column D is empty
  const placeholderText = `Write or doctor the new version of the script for "${script.expression || script.ID}" here...`;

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

      if (!revisionProposal.receive(res.doctored_script)) return;
      onSuccess(`Script doctored with Gemini (${res.word_count} words). Click 'Save revisions' to push to Google Sheets.`);
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Failed to doctor script with Gemini.');
    } finally {
      setIsDoctoring(false);
    }
  };

  const handleSave = async () => {
    if (!isSaveEnabled) return;
    setSaveError(null);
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
      if (isDemoModeBlockedError(err)) return;
      setSaveError('Couldn’t save to Google Sheets. Your edits are still here.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="record-context flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3">
        <div className="min-w-0">
          <h2 key={script.ID} className="motion-appear break-words text-lg font-bold tracking-tight">
            <span className="mono-font">{script.ID}</span> <span aria-hidden="true">·</span> {script.expression || 'Untitled script'}
          </h2>
          <p className="mt-1 text-xs text-brand-muted">{formatTag(script)}</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {recordLookup}
          {hasDraft && <span className="self-center text-xs text-brand-warning">Unsaved changes</span>}
        </div>
      </header>

      {/* Side-by-Side Dual Script Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4">
        {/* Right Column: Column D (SCRIPT_CHANGED - Editable) */}
        <div className="flex min-w-0 flex-col lg:col-start-2 lg:row-start-1 auditor-revision border rounded-xl p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-brand-border mb-3">
            <div className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              <h3 className="font-bold text-sm text-brand-text">
                Script revision
              </h3>
            </div>
            <button type="button"
              onClick={handleDoctorScript}
              disabled={isDoctoring || isUpdating || !script.script}
              title="change the script with Gemini"
              className="workspace-action"
            >
              {isDoctoring ? (
                <Loader2 className="w-4 h-4 animate-spin text-brand-text" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              {isDoctoring ? 'Rewriting…' : 'Rewrite with Gemini'}
            </button>
          </div>

          <div className="relative flex-1 min-h-[220px]">
            <textarea
              ref={revisionHighlight.ref}
              aria-label="Script revision"
              value={scriptChanged}
              onChange={(e) => setScriptChanged(e.target.value)}
              disabled={isUpdating || isDoctoring}
              placeholder={placeholderText}
              className="w-full h-full min-h-[220px] p-4 auditor-revision-field border focus:border-brand-accent rounded-lg text-brand-text text-sm leading-relaxed resize-y focus:ring-2 focus:ring-brand-accent/40 transition-all"
            />
          </div>

          {revisionProposal.proposal !== null && (
            <GeminiProposal text={revisionProposal.proposal} subject="Gemini script proposal" onApply={revisionProposal.accept} onKeep={revisionProposal.dismiss} />
          )}
          <div className="mt-3 flex items-center justify-between text-xs text-brand-text/75">
            <span>Word count: {scriptChanged ? scriptChanged.trim().split(/\s+/).length : 0} words</span>
            <span>Character count: {scriptChanged.length}</span>
          </div>

          {/* Under-the-box Controls: Column E, Column F and Update Button */}
          <div className="mt-4 flex flex-col gap-3 border-t border-brand-border pt-3">
            <h4 className="text-xs font-semibold text-brand-muted">Production details</h4>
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
                    Script ready date
                  </span>
                  <span className="text-[10px] text-brand-text/75 mono-font">DD/MM/YY</span>
                </div>
                <input
                  type="text"
                  aria-label="Script ready date (DD/MM/YY)"
                  value={scriptDate}
                  onChange={(e) => setScriptDate(e.target.value)}
                  placeholder="31/01/26"
                  maxLength={10}
                  disabled={isUpdating || (!hasScriptChanged && scriptChanged.trim().length === 0)}
                  className="w-full px-2.5 py-1.5 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-xs font-semibold text-brand-text placeholder-brand-muted focus:ring-1 focus:ring-brand-accent mono-font"
                />
              </div>
            </div>

            <div className="auditor-save editor-actions sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 border-t border-brand-border py-2">
              {visibleSaveError ? (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-brand-error-ink">
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  {visibleSaveError}
                </p>
              ) : (
                <p role="status" className={`flex items-center gap-1.5 text-xs ${hasUnsavedChanges ? 'text-brand-warning' : lastSavedId === script.ID ? 'text-brand-ready' : 'text-brand-muted'}`}>
                  {!hasUnsavedChanges && lastSavedId === script.ID && <Check className="motion-confirm size-4" aria-hidden="true" />}
                  {isUpdating ? 'Saving to Google Sheets…' : hasUnsavedChanges ? 'Unsaved changes' : lastSavedId === script.ID ? 'Saved to Google Sheets' : 'No unsaved changes'}
                </p>
              )}
              <button
                onClick={handleSave}
                aria-busy={isUpdating}
                disabled={!isSaveEnabled}
                className="workspace-action workspace-action-primary workspace-action-large max-w-full"
              >
                {isUpdating ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
                <span>{visibleSaveError ? 'Retry save' : 'Save revisions'}</span>
              </button>
            </div>
          </div>
        </div>
        {/* Left Column: Column C (Original Script - Read Only) */}
        <button type="button" className="reference-toggle lg:hidden w-fit px-3 py-2 text-sm font-semibold text-brand-accent" aria-expanded={showReference} aria-controls="editor-reference" onClick={() => setShowReference(!showReference)}>
          <ChevronDown className="size-4" aria-hidden="true" />
          {showReference ? 'Hide original script' : 'Show original script'}
        </button>
        <div id="editor-reference" className={`${showReference ? 'flex' : 'hidden'} lg:flex lg:col-start-1 lg:row-start-1 min-w-0 flex-col rounded-xl border border-brand-border bg-brand-input p-3.5 sm:p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-brand-border mb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-brand-muted" aria-hidden="true" />
              <h3 className="font-bold text-sm text-brand-text">
                Original script
              </h3>
              <span className="text-xs text-brand-muted">Read only</span>
            </div>
            <CopyButton text={script.script} subject="original script" onError={onError} />
          </div>

          <div className="relative flex-1 min-h-[220px]">
            <textarea
              aria-label="Original script"
              readOnly
              value={script.script || ''}
              placeholder="(Original script in Column C is empty)"
              className="w-full h-full min-h-[220px] p-4 bg-brand-dark border border-brand-border rounded-lg text-brand-text/90 text-sm leading-relaxed resize-y selection:bg-brand-accent/40 cursor-text"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-brand-text/75">
            <span>Word count: {script.script ? script.script.trim().split(/\s+/).length : 0} words</span>
            <span>Character count: {script.script.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

