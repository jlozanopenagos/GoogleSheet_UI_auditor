import { useFieldHighlight } from '../hooks/useFieldHighlight';
import React, { useState, useEffect } from 'react';
import { ChevronDown, FileText, Pencil, Sparkles, Copy, Check, Save, Loader2, AlertCircle, RefreshCw, ExternalLink, Type } from 'lucide-react';
import { ScriptRecord } from '../types';
import { updateDescriptionField, updateTitleField, generateGeminiDescription, generateGeminiTitle } from '../services/api';

interface DescriptionCreationViewProps {
  script: ScriptRecord | null;
  onScriptUpdated: (updated: ScriptRecord) => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export const DescriptionCreationView: React.FC<DescriptionCreationViewProps> = ({
  script,
  onScriptUpdated,
  onError,
  onSuccess,
}) => {
  const titleHighlight = useFieldHighlight<HTMLInputElement>(script?.ID);
  const descriptionHighlight = useFieldHighlight<HTMLTextAreaElement>(script?.ID);
  const [showReference, setShowReference] = useState(false);
  const [copied, setCopied] = useState(false);
  const [initialDescription, setInitialDescription] = useState('');
  const [description, setDescription] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [manualModeActive, setManualModeActive] = useState(false);
  const [geminiResult, setGeminiResult] = useState<string | null>(null);
  const [initialTitle, setInitialTitle] = useState('');
  const [shortTitle, setShortTitle] = useState('');
  const [isUpdatingTitle, setIsUpdatingTitle] = useState(false);
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
  const [previousTitles, setPreviousTitles] = useState<string[]>([]);
  const [titleCopied, setTitleCopied] = useState(false);

  // Reset transient mode flags when switching script ID
  useEffect(() => {
    if (script) {
      setManualModeActive(false);
      setGeminiResult(null);
      setPreviousTitles([]);
      setTitleCopied(false);
    }
  }, [script?.ID]);

  // Sync Column I description when ID or fetched description changes
  useEffect(() => {
    if (script) {
      const initialVal = script.short_description || '';
      setInitialDescription(initialVal);
      setDescription(initialVal);
    }
  }, [script?.ID, script?.short_description]);

  // Sync Column J title when ID or fetched title changes
  useEffect(() => {
    if (script) {
      const initialTitleVal = script.short_title || '';
      setInitialTitle(initialTitleVal);
      setShortTitle(initialTitleVal);
    }
  }, [script?.ID, script?.short_title]);

  if (!script) {
    return (
      <p className="text-sm text-brand-text/80">Open a script to edit its Shorts title and description.</p>
    );
  }

  // Format language and video type for display
  const formatTag = (record: ScriptRecord) => {
    const lang = record.language ? record.language.charAt(0).toUpperCase() + record.language.slice(1).toLowerCase() : '';
    const vtype = record.video_type ? record.video_type.replace('_', ' ').toLowerCase() : '';
    return `${lang} · ${vtype}`;
  };

  // Check if existing Column I has content
  const hasExistingDescription = Boolean(initialDescription && initialDescription.trim().length > 0);
  const hasChanged = description !== initialDescription && description.trim().length > 0;
  const isSaveEnabled = (hasChanged || (geminiResult !== null && description.trim().length > 0)) && !isUpdating;

  // Column J (Short Title) derived state
  const hasExistingTitle = initialTitle.trim().length > 0;
  const trimmedTitle = shortTitle.trim();
  const hasTitleChanged = trimmedTitle !== initialTitle.trim();
  const isTitleSaveEnabled = hasTitleChanged && trimmedTitle.length > 0 && !isUpdatingTitle && !isGeneratingTitle;
  const titleCharCount = shortTitle.length;

  const handleGeminiGenerateTitle = async () => {
    if (!script.SCRIPT_CHANGED || !script.SCRIPT_CHANGED.trim()) {
      onError(
        'Column D (script revision) is required to generate a thumbnail title. Please finalize the script first in the Script auditor tab before using Gemini.'
      );
      return;
    }

    setIsGeneratingTitle(true);
    try {
      const avoidList = Array.from(
        new Set(
          [initialTitle.trim(), ...previousTitles, trimmedTitle].filter((t) => t.length > 0)
        )
      );

      const res = await generateGeminiTitle({
        script_id: script.ID,
        expression: script.expression,
        script_changed: script.SCRIPT_CHANGED,
        previous_titles: avoidList,
      });

      setShortTitle(res.short_title);
      titleHighlight.highlight();
      setPreviousTitles((prev) =>
        prev.includes(res.short_title) ? prev : [...prev, res.short_title]
      );
      onSuccess(
        `Gemini generated thumbnail title (${res.word_count} words, ${res.character_count} chars). Click 'Save title' to apply or regenerate for another angle.`
      );
    } catch (err: any) {
      onError(err.message || 'Gemini title generation failed.');
    } finally {
      setIsGeneratingTitle(false);
    }
  };

  const handleCopyTitle = async () => {
    if (!trimmedTitle) return;
    try {
      await navigator.clipboard.writeText(trimmedTitle);
      setTitleCopied(true);
      setTimeout(() => setTitleCopied(false), 2000);
    } catch {
      onError('Failed to copy title to clipboard.');
    }
  };

  const handleSaveTitle = async () => {
    if (!trimmedTitle || !hasTitleChanged || isUpdatingTitle) return;
    setIsUpdatingTitle(true);

    try {
      await updateTitleField({
        script_id: script.ID,
        short_title: trimmedTitle,
      });

      const updated: ScriptRecord = {
        ...script,
        short_title: trimmedTitle,
      };
      setInitialTitle(trimmedTitle);
      setShortTitle(trimmedTitle);
      onScriptUpdated(updated);
      onSuccess(`Successfully saved YouTube Shorts title for ${script.ID} to Column J in Google Sheets.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update title in Google Sheet.');
    } finally {
      setIsUpdatingTitle(false);
    }
  };

  const handleCopy = async (textToCopy: string) => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('Failed to copy description to clipboard.');
    }
  };

  const handleSaveDescription = async () => {
    if (!description.trim() || isUpdating) return;
    setIsUpdating(true);

    try {
      await updateDescriptionField({
        script_id: script.ID,
        short_description: description.trim(),
      });

      const updated: ScriptRecord = {
        ...script,
        short_description: description.trim(),
      };
      setInitialDescription(description.trim());
      onScriptUpdated(updated);
      onSuccess(`Successfully saved YouTube Shorts description for ${script.ID} to Column I in Google Sheets.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update description in Google Sheet.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleGeminiGenerate = async () => {
    // Column D check: must not be empty
    if (!script.SCRIPT_CHANGED || !script.SCRIPT_CHANGED.trim()) {
      onError(
        'Column D (script revision) is required to generate a description. Please finalize the script first in the Script auditor tab before using Gemini.'
      );
      return;
    }

    setIsGenerating(true);
    try {
      const res = await generateGeminiDescription({
        script_id: script.ID,
        expression: script.expression,
        script_changed: script.SCRIPT_CHANGED,
      });

      setGeminiResult(res.short_description);
      setDescription(res.short_description);
      descriptionHighlight.highlight();
      onSuccess(`Gemini generated SEO description (${res.word_count} words, ${res.hashtags.length} hashtags). Click 'Save description' to apply.`);
    } catch (err: any) {
      onError(err.message || 'Gemini generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Determine which UI mode to render
  const showInitialEmptyChoice = !hasExistingDescription && !manualModeActive && geminiResult === null;

  return (
    <div className="space-y-6">
      {/* Target Expression & ID Header Label */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 record-context border rounded-2xl px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-card text-brand-accent border border-brand-border mono-font">
              {formatTag(script)}
            </span>
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-card text-brand-accent border border-brand-border">
              YouTube Shorts SEO
            </span>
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

      {/* Short Title · Column J Card */}
      <div className="editing-panel border rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-brand-border">
          <div className="flex flex-wrap items-center gap-2">
            <Type className="w-4 h-4 text-brand-accent" />
            <h3 className="font-bold text-sm text-brand-text">
              Short title
            </h3>
            {hasExistingTitle ? (
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-ready/20 text-brand-ready border border-brand-ready/40">
                Title saved
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-warning/20 text-brand-warning border border-brand-warning/40">
                No saved title
              </span>
            )}
            {hasTitleChanged && (
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-warning/10 text-brand-text border border-brand-warning/40">
                Unsaved edits
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleCopyTitle}
            disabled={!trimmedTitle}
            className="flex items-center gap-1.5 px-3 py-1 bg-brand-card hover:bg-brand-accent/10 border border-brand-border/60 hover:border-brand-accent/60 disabled:opacity-40 text-xs font-semibold text-brand-text rounded-lg transition-colors"
          >
            {titleCopied ? (
              <>
                <Check className="motion-confirm w-3.5 h-3.5 text-brand-accent" />
                <span className="text-brand-accent">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy title</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            type="text"
            ref={titleHighlight.ref}
            aria-label="Short title"
            value={shortTitle}
            onChange={(e) => setShortTitle(e.target.value)}
            disabled={isUpdatingTitle || isGeneratingTitle}
            placeholder="Enter a YouTube Shorts title or generate one with Gemini"
            className="flex-1 px-4 py-2.5 editing-field border focus:border-brand-accent rounded-xl text-brand-text text-sm focus:ring-2 focus:ring-brand-accent/40 transition-all"
          />
          <button
            type="button"
            onClick={handleGeminiGenerateTitle}
            disabled={isGeneratingTitle || isUpdatingTitle}
            title="Generate a fresh thumbnail title from Column D using Gemini"
            className="px-4 py-2.5 bg-brand-card hover:bg-brand-accent/10 border border-brand-border hover:border-brand-accent text-brand-text rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            {isGeneratingTitle ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-brand-accent" />
                <span>Generating...</span>
              </>
            ) : previousTitles.length > 0 ? (
              <>
                <RefreshCw className="w-4 h-4 text-brand-accent" />
                <span>New title with Gemini</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-brand-accent" />
                <span>Generate title with Gemini</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleSaveTitle}
            disabled={!isTitleSaveEnabled}
            className={`px-5 py-2.5 rounded-xl font-bold text-sm  flex items-center justify-center gap-2 transition-all duration-200 whitespace-nowrap ${
              isTitleSaveEnabled
                ? 'workspace-action-primary cursor-pointer'
                : 'bg-brand-card/60 text-brand-text/65 cursor-not-allowed border border-brand-border'
            }`}
          >
            {isUpdatingTitle ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-brand-text" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save title</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-brand-text/60">
          <span className="truncate max-w-xl">
            {hasExistingTitle ? (
              <>Current in sheet: <span className="text-brand-text/90 font-medium">"{initialTitle}"</span></>
            ) : (
              'Enter a title or generate one from Column D with Gemini, then click Save title.'
            )}
          </span>
          <span className={`mono-font font-semibold ${titleCharCount > 65 ? 'text-brand-warning' : 'text-brand-text/75'}`}>
            {titleCharCount} / 100 chars
            {titleCharCount > 100
              ? ' (exceeds YouTube 100-char limit)'
              : titleCharCount > 65
              ? ' (long for thumbnail)'
              : titleCharCount > 0 && titleCharCount <= 45
              ? ' · Ideal for thumbnail'
              : ''}
          </span>
        </div>
      </div>

      {/* CASE A: Column I is Empty & No Choice made yet */}
      {showInitialEmptyChoice ? (
        <section className="border-t border-brand-border pt-4">
          <h3 className="text-base font-semibold text-brand-text">Shorts description</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setManualModeActive(true)} className="workspace-action workspace-action-primary">
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Write description
            </button>
            <button type="button" onClick={handleGeminiGenerate} disabled={isGenerating || !script.SCRIPT_CHANGED?.trim()} className="workspace-action">
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {isGenerating ? 'Generating…' : 'Generate with Gemini'}
            </button>
          </div>
          {!script.SCRIPT_CHANGED?.trim() && (
            <p className="mt-2 text-sm text-brand-text/80">Save a script revision to generate a description.</p>
          )}
        </section>
      ) : (
        /* CASE B: Column I has content OR Gemini just created output OR Manual Mode Active */
        <div className={manualModeActive ? "motion-appear space-y-6" : "space-y-6"}>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4">
            {/* Left Column: Read-Only Version (Existing Column I or Gemini Raw Output) */}
            <button type="button" className="reference-toggle lg:hidden order-2 w-fit px-3 py-2 text-sm font-semibold text-brand-accent" aria-expanded={showReference} aria-controls="editor-reference" onClick={() => setShowReference(!showReference)}>
              <ChevronDown className="size-4" aria-hidden="true" />
              {showReference ? 'Hide reference description' : 'Show reference description'}
            </button>
            <div id="editor-reference" className={`${showReference ? 'flex' : 'hidden'} lg:flex order-3 lg:order-none min-w-0 flex-col border border-brand-border rounded-xl p-4`}>
              <div className="flex items-center justify-between pb-3 border-b border-brand-border mb-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-brand-muted" aria-hidden="true" />
                  <h3 className="font-bold text-sm text-brand-text">
                    {geminiResult ? 'Gemini generated description' : 'Current description'}{' '}
                    <span className="text-xs text-brand-text/75 font-normal">(read-only)</span>
                  </h3>
                </div>
                <button
                  onClick={() => handleCopy(geminiResult || initialDescription)}
                  disabled={!(geminiResult || initialDescription)}
                  className="flex items-center gap-1.5 px-3 py-1 bg-brand-card hover:bg-brand-accent/10 border border-brand-border/60 hover:border-brand-accent/60 disabled:opacity-40 text-xs font-semibold text-brand-text rounded-lg transition-colors"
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
                  value={geminiResult || initialDescription || '(No description previously saved)'}
                  className="w-full h-full min-h-[220px] p-4 bg-brand-input border border-brand-border rounded-xl text-brand-text/90 text-sm leading-relaxed resize-y selection:bg-brand-accent/40 cursor-text"
                />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-brand-text/75">
                <span>
                  Word count: {(geminiResult || initialDescription || '').trim().split(/\s+/).filter(Boolean).length} words
                </span>
                <span>Character count: {(geminiResult || initialDescription || '').length}</span>
              </div>
            </div>

            {/* Right Column: Editable Column I Description */}
            <div className="flex min-w-0 flex-col editing-panel border rounded-xl p-4">
              <div className="flex items-center justify-between pb-3 border-b border-brand-border mb-3">
                <div className="flex items-center gap-2">
                  <Pencil className="h-4 w-4 text-brand-accent" aria-hidden="true" />
                  <h3 className="font-bold text-sm text-brand-text">
                    Description <span className="text-xs text-brand-accent font-normal">(editable)</span>
                  </h3>
                </div>
                {hasChanged && (
                  <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-brand-warning/10 text-brand-text border border-brand-warning/40">
                    Unsaved edits
                  </span>
                )}
              </div>

              <div className="relative flex-1 min-h-[220px]">
                <textarea
                  ref={descriptionHighlight.ref}
                  aria-label="Description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={isUpdating}
                  placeholder="Write a YouTube Shorts description…"
                  className="w-full h-full min-h-[220px] p-4 editing-field border focus:border-brand-accent rounded-xl text-brand-text text-sm leading-relaxed resize-y focus:ring-2 focus:ring-brand-accent/40 transition-all"
                />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-brand-text/75">
                <span>Word count: {description.trim().split(/\s+/).filter(Boolean).length} words</span>
                <span>Character count: {description.length}</span>
              </div>

              {/* Action Buttons under right box */}
              <div className="editor-actions sticky bottom-0 z-20 mt-3 py-2 editing-footer border-t border-brand-border flex flex-wrap items-center gap-2">
                <p role="status" className="w-full text-xs text-brand-text/80">{hasChanged || geminiResult !== null ? 'Unsaved changes' : 'No unsaved changes'}</p>
                <button
                  type="button"
                  onClick={handleGeminiGenerate}
                  disabled={isGenerating || isUpdating || !script.SCRIPT_CHANGED}
                  className="w-full sm:w-auto px-4 py-3 bg-brand-card hover:bg-brand-accent/10 border border-brand-border hover:border-brand-accent text-brand-text rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-40"
                  title="Generate a new description with Gemini"
                >
                  {isGenerating ? (
                    <Loader2 className="w-4 h-4 animate-spin text-brand-accent" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-brand-accent" />
                  )}
                  <span>Regenerate with Gemini</span>
                </button>

                {/* Save to Column I Button */}
                <button
                  type="button"
                  onClick={handleSaveDescription}
                  disabled={!isSaveEnabled}
                  className={`flex-1 w-full py-3 px-6 rounded-xl font-bold text-sm  flex items-center justify-center gap-2 transition-all duration-200 ${
                    isSaveEnabled
                      ? 'workspace-action-primary cursor-pointer'
                      : 'bg-brand-card/60 text-brand-text/65 cursor-not-allowed border border-brand-border'
                  }`}
                >
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-brand-text" />
                      <span>Saving description to Google Sheets...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>
                        {hasChanged || geminiResult !== null
                          ? `Save description to Google Sheets (${script.ID})`
                          : 'No changes to save'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

