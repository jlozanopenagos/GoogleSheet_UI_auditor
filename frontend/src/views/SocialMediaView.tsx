import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FolderOpen,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ScriptRecord,
  SocialDialogueTurn,
  SocialMediaAssetRecord,
  SocialMediaCategory,
  SocialMediaLanguageVariant,
  SocialMediaPreviewResult,
  SocialMediaTemplateMatrixData,
} from '../types';
import {
  deleteSocialMediaAsset,
  fetchSocialMediaAssets,
  fetchSocialMediaTemplatesStatus,
  generateSocialMediaContent,
  previewSocialMediaImage,
  renderSocialMediaImage,
  uploadSocialMediaTemplate,
} from '../services/api';
import { isDemoModeBlockedError } from '../demo/config';

interface SocialMediaViewProps {
  script: ScriptRecord | null;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

const LANGUAGE_VARIANT_OPTIONS: { id: SocialMediaLanguageVariant; label: string }[] = [
  { id: 'english', label: 'English' },
  { id: 'french', label: 'French' },
  { id: 'spanish_spain', label: 'Spanish (Spain)' },
  { id: 'spanish_latam', label: 'Spanish (LatAm)' },
  { id: 'italian', label: 'Italian' },
];

const CATEGORY_OPTIONS: { id: SocialMediaCategory; label: string; color: string }[] = [
  { id: 'expression', label: 'EXPRESSION', color: '#124D39' },
  { id: 'game', label: 'GAME', color: '#082D83' },
  { id: 'roleplay', label: 'ROLEPLAY', color: '#650D2C' },
  { id: 'fun_fact', label: 'FUN_FACT', color: '#371059' },
];

export const SocialMediaView: React.FC<SocialMediaViewProps> = ({
  script,
  onError,
  onSuccess,
}) => {
  const [matrix, setMatrix] = useState<SocialMediaTemplateMatrixData | null>(null);
  const [isMatrixLoading, setIsMatrixLoading] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadSlotRef = useRef<{
    language_variant: SocialMediaLanguageVariant;
    category: SocialMediaCategory;
  } | null>(null);

  const [languageVariant, setLanguageVariant] = useState<SocialMediaLanguageVariant>('english');
  const [category, setCategory] = useState<SocialMediaCategory>('expression');

  // Draft with Gemini controls
  const [topic, setTopic] = useState('');
  const [draftScriptId, setDraftScriptId] = useState(script?.ID || '');
  const [isDrafting, setIsDrafting] = useState(false);

  // Category-specific content state
  const [heading, setHeading] = useState('');
  const [expression, setExpression] = useState('');
  const [explanation, setExplanation] = useState('');
  const [example, setExample] = useState('');
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '', '']);
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [dialogue, setDialogue] = useState<SocialDialogueTurn[]>([
    { speaker: 'A', line: '' },
    { speaker: 'B', line: '' },
  ]);
  const [promptGap, setPromptGap] = useState('');
  const [fact, setFact] = useState('');
  const [additionalContext, setAdditionalContext] = useState('');
  const [engagementQuestion, setEngagementQuestion] = useState('');

  // Preview & render state
  const [showGuides, setShowGuides] = useState(false);
  const [usePlaceholder, setUsePlaceholder] = useState(false);
  const [preview, setPreview] = useState<SocialMediaPreviewResult | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [layoutError, setLayoutError] = useState<string | null>(null);

  // Saved assets gallery
  const [assets, setAssets] = useState<SocialMediaAssetRecord[]>([]);
  const [isAssetsLoading, setIsAssetsLoading] = useState(false);
  const [copiedAnswerId, setCopiedAnswerId] = useState<string | null>(null);

  useEffect(() => {
    if (script?.ID) {
      setDraftScriptId(script.ID);
    }
  }, [script?.ID]);

  const loadMatrix = async () => {
    setIsMatrixLoading(true);
    try {
      const data = await fetchSocialMediaTemplatesStatus();
      setMatrix(data);
    } catch (err: any) {
      onError(err.message || 'Failed loading template matrix status.');
    } finally {
      setIsMatrixLoading(false);
    }
  };

  const loadAssets = async () => {
    setIsAssetsLoading(true);
    try {
      const data = await fetchSocialMediaAssets();
      setAssets(data.assets || []);
    } catch (err: any) {
      onError(err.message || 'Failed loading saved social media images.');
    } finally {
      setIsAssetsLoading(false);
    }
  };

  useEffect(() => {
    loadMatrix();
    loadAssets();
  }, []);

  const currentSlot = useMemo(() => {
    return matrix?.slots.find(
      (s) => s.language_variant === languageVariant && s.category === category
    );
  }, [matrix, languageVariant, category]);

  const currentCatMeta = useMemo(
    () => CATEGORY_OPTIONS.find((c) => c.id === category) ?? CATEGORY_OPTIONS[0],
    [category]
  );

  const templateExists = currentSlot ? currentSlot.exists : false;

  const buildPayload = () => ({
    language_variant: languageVariant,
    category,
    heading,
    expression,
    explanation,
    example,
    question,
    options: options.map((o) => o.trim()).filter(Boolean),
    correct_answer: correctAnswer,
    dialogue: dialogue
      .map((d) => ({ speaker: d.speaker.trim(), line: d.line.trim() }))
      .filter((d) => d.speaker && d.line),
    prompt_gap: promptGap,
    fact,
    additional_context: additionalContext,
    engagement_question: engagementQuestion,
    show_guides: showGuides,
    use_placeholder_if_missing: usePlaceholder,
    script_id: draftScriptId.trim().toUpperCase(),
  });

  const handleDraftWithGemini = async () => {
    setIsDrafting(true);
    setLayoutError(null);
    try {
      const draft = await generateSocialMediaContent({
        language_variant: languageVariant,
        category,
        topic: topic.trim(),
        script_id: draftScriptId.trim().toUpperCase(),
      });
      setHeading(draft.heading || '');
      setExpression(draft.expression || '');
      setExplanation(draft.explanation || '');
      setExample(draft.example || '');
      setQuestion(draft.question || '');
      if (draft.options && draft.options.length > 0) {
        setOptions(draft.options);
      }
      setCorrectAnswer(draft.correct_answer || '');
      if (draft.dialogue && draft.dialogue.length > 0) {
        setDialogue(draft.dialogue);
      }
      setPromptGap(draft.prompt_gap || '');
      setFact(draft.fact || '');
      setAdditionalContext(draft.additional_context || '');
      setEngagementQuestion(draft.engagement_question || '');
      onSuccess(`Drafted ${category.toUpperCase()} content in ${languageVariant}. Review fields and click Update Preview.`);
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Failed generating draft content.');
    } finally {
      setIsDrafting(false);
    }
  };

  const handlePreview = async () => {
    setIsPreviewLoading(true);
    setLayoutError(null);
    try {
      const res = await previewSocialMediaImage(buildPayload());
      setPreview(res);
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      const msg = err.message || 'Failed generating 4:5 preview.';
      setLayoutError(msg);
      onError(msg);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handleRenderAndSave = async () => {
    setIsRendering(true);
    setLayoutError(null);
    try {
      const saved = await renderSocialMediaImage({
        ...buildPayload(),
        show_guides: false,
        use_placeholder_if_missing: false,
      });
      onSuccess(`Saved 4:5 PNG to backend/data/social_media_outputs/${saved.relative_path}`);
      await loadAssets();
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      const msg = err.message || 'Failed rendering final image.';
      setLayoutError(msg);
      onError(msg);
    } finally {
      setIsRendering(false);
    }
  };

  const handleTriggerSlotUpload = (
    variant: SocialMediaLanguageVariant,
    cat: SocialMediaCategory
  ) => {
    pendingUploadSlotRef.current = { language_variant: variant, category: cat };
    uploadInputRef.current?.click();
  };

  const handleTemplateFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const slot = pendingUploadSlotRef.current;
    pendingUploadSlotRef.current = null;
    if (!file || !slot) return;

    const slotKey = `${slot.language_variant}/${slot.category}`;
    setUploadingSlot(slotKey);
    try {
      const res = await uploadSocialMediaTemplate(slot.language_variant, slot.category, file);
      onSuccess(`Uploaded master template ${res.filename} (${res.width}×${res.height}).`);
      await loadMatrix();
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || `Failed uploading template for ${slotKey}.`);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    try {
      await deleteSocialMediaAsset(assetId);
      setAssets((prev) => prev.filter((a) => a.asset_id !== assetId));
      onSuccess('Deleted saved social media image.');
    } catch (err: any) {
      if (isDemoModeBlockedError(err)) return;
      onError(err.message || 'Failed deleting asset.');
    }
  };

  const handleCopyCorrectAnswer = async (asset: SocialMediaAssetRecord) => {
    if (!asset.correct_answer) return;
    try {
      await navigator.clipboard.writeText(asset.correct_answer);
      setCopiedAnswerId(asset.asset_id);
      window.setTimeout(() => setCopiedAnswerId(null), 1800);
    } catch {
      onError('Clipboard copy failed.');
    }
  };

  return (
    <div className="space-y-6">
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleTemplateFileSelected}
      />

      {/* 1. Collapsible 20-Template Matrix Drawer */}
      <details id="social-media-templates" className="rounded-xl border border-brand-border bg-brand-surface p-3.5">
        <summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 px-1 py-1 text-sm font-semibold text-brand-text">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-brand-rose-ink" />
            <span>20-Template Matrix (Instagram & Facebook · 4:5)</span>
            {matrix && (
              <span
                className={`ml-2 px-2 py-0.5 rounded-md text-xs font-semibold ${
                  matrix.ready_count === matrix.total_count
                    ? 'bg-brand-ready/15 text-brand-ready border border-brand-ready/40'
                    : 'bg-brand-warning/15 text-brand-warning border border-brand-warning/40'
                }`}
              >
                {matrix.ready_count} / {matrix.total_count} templates ready
              </span>
            )}
          </div>
          <span className="text-xs font-normal text-brand-muted">
            Click to view or upload master PNGs
          </span>
        </summary>

        <div className="mt-4 pt-3 border-t border-brand-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-brand-muted">
              Templates live in <span className="mono-font text-brand-text">backend/assets/social_media_templates/&lt;variant&gt;/&lt;category&gt;.png</span>. Missing slots are never silently substituted.
            </p>
            <button
              type="button"
              onClick={loadMatrix}
              disabled={isMatrixLoading}
              className="workspace-action workspace-action-small"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isMatrixLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {matrix && (
            <div className="space-y-1 text-xs">
              <div className="hidden lg:grid lg:grid-cols-[160px_repeat(4,minmax(0,1fr))] gap-2 border-b border-brand-border pb-2 text-brand-muted font-semibold">
                <div className="pr-2">Language Variant</div>
                {CATEGORY_OPTIONS.map((cat) => (
                  <div key={cat.id} className="px-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span>{cat.label}</span>
                    </span>
                  </div>
                ))}
              </div>
              {LANGUAGE_VARIANT_OPTIONS.map((lang) => (
                <div
                  key={lang.id}
                  className="grid grid-cols-1 lg:grid-cols-[160px_repeat(4,minmax(0,1fr))] gap-2 py-2.5 border-b border-brand-border/50 last:border-b-0 items-center"
                >
                  <div className="font-semibold text-brand-text pr-2">
                    {lang.label}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:contents gap-2">
                    {CATEGORY_OPTIONS.map((cat) => {
                      const slot = matrix.slots.find(
                        (s) => s.language_variant === lang.id && s.category === cat.id
                      );
                      const slotKey = `${lang.id}/${cat.id}`;
                      const isUploading = uploadingSlot === slotKey;
                      return (
                        <div
                          key={cat.id}
                          className="flex flex-col gap-1.5 rounded-lg border border-brand-border/70 bg-brand-card/50 px-2.5 py-2"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-muted lg:hidden">
                            <span
                              className="w-2 h-2 rounded-full inline-block shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span>{cat.label}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-semibold ${
                                slot?.exists ? 'text-brand-ready' : 'text-brand-warning'
                              }`}
                            >
                              {slot?.exists ? `${slot.width}×${slot.height}` : 'Missing'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleTriggerSlotUpload(lang.id, cat.id)}
                              disabled={isUploading}
                              className="text-[11px] font-semibold text-brand-accent hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              {isUploading ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Upload className="w-3 h-3" />
                              )}
                              <span>{slot?.exists ? 'Replace' : 'Upload PNG'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>

      {/* 2. Studio Workspace: Left Composer + Right 4:5 Preview & Saved Assets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Composer */}
        <div className="lg:col-span-7 bg-brand-surface border border-brand-border rounded-2xl p-3.5 sm:p-5 shadow-xl space-y-5">
          {/* Header & Variant/Category Pickers */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-brand-text flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-brand-rose-ink" />
                <span>Social Media Post Composer (1080×1350 · 4:5)</span>
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold border ${
                  templateExists
                    ? 'bg-brand-ready/15 text-brand-ready border-brand-ready/40'
                    : 'bg-brand-warning/15 text-brand-warning border-brand-warning/40'
                }`}
              >
                {templateExists
                  ? `Template ready (${currentSlot?.width}×${currentSlot?.height})`
                  : `Template missing (${languageVariant}/${category}.png)`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sm-language-variant" className="block text-xs font-bold text-brand-muted mb-1">
                  Language Variant
                </label>
                <select
                  id="sm-language-variant"
                  value={languageVariant}
                  onChange={(e) => {
                    setLanguageVariant(e.target.value as SocialMediaLanguageVariant);
                    setPreview(null);
                  }}
                  className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                >
                  {LANGUAGE_VARIANT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sm-category" className="block text-xs font-bold text-brand-muted mb-1">
                  Content Category (Surface Color Locked)
                </label>
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 rounded-md border border-white/25 shrink-0"
                    style={{ backgroundColor: currentCatMeta.color }}
                    title={`Reference surface color ${currentCatMeta.color}`}
                  />
                  <select
                    id="sm-category"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value as SocialMediaCategory);
                      setPreview(null);
                      setLayoutError(null);
                    }}
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Optional Gemini Drafting Bar */}
          <div className="rounded-xl border border-brand-border bg-brand-card/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-brand-text flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-brand-accent" />
                <span>Optional · Draft Educational Content with Gemini</span>
              </span>
              <span className="text-[11px] text-brand-muted">Fills fields for review (target language only)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic or idiom (e.g. Break the ice, serendipity...)"
                aria-label="Topic for Gemini draft"
                className="sm:col-span-6 px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-xs text-brand-text"
              />
              <input
                type="text"
                value={draftScriptId}
                onChange={(e) => setDraftScriptId(e.target.value.toUpperCase())}
                placeholder="Optional ID (EE01)"
                aria-label="Optional Script ID"
                className="sm:col-span-3 px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-xs text-brand-text mono-font"
              />
              <button
                type="button"
                onClick={handleDraftWithGemini}
                disabled={isDrafting}
                className="sm:col-span-3 workspace-action workspace-action-small"
              >
                {isDrafting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{isDrafting ? 'Drafting...' : 'Draft with Gemini'}</span>
              </button>
            </div>
          </div>

          {/* Category-Specific Form Fields */}
          <div className="space-y-4">
            {category === 'expression' && (
              <>
                <div>
                  <label htmlFor="sm-expr" className="block text-xs font-bold text-brand-muted mb-1">
                    Main Expression *
                  </label>
                  <input
                    id="sm-expr"
                    type="text"
                    value={expression}
                    onChange={(e) => setExpression(e.target.value)}
                    placeholder="e.g. BREAK THE ICE"
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
                <div>
                  <label htmlFor="sm-expl" className="block text-xs font-bold text-brand-muted mb-1">
                    Meaning / Explanation *
                  </label>
                  <textarea
                    id="sm-expl"
                    rows={2}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Concise explanation entirely in the target language..."
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
                <div>
                  <label htmlFor="sm-example" className="block text-xs font-bold text-brand-muted mb-1">
                    Example Sentence (Optional)
                  </label>
                  <textarea
                    id="sm-example"
                    rows={2}
                    value={example}
                    onChange={(e) => setExample(e.target.value)}
                    placeholder="He told a joke to break the ice."
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
              </>
            )}

            {category === 'game' && (
              <>
                <div>
                  <label htmlFor="sm-game-heading" className="block text-xs font-bold text-brand-muted mb-1">
                    Challenge Heading *
                  </label>
                  <input
                    id="sm-game-heading"
                    type="text"
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    placeholder="e.g. CHOOSE THE CORRECT ANSWER!"
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
                <div>
                  <label htmlFor="sm-game-question" className="block text-xs font-bold text-brand-muted mb-1">
                    Main Question *
                  </label>
                  <textarea
                    id="sm-game-question"
                    rows={2}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="e.g. She has lived here ___ 2020."
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-muted">Multiple-Choice Options (2–4) *</span>
                    {options.length < 4 && (
                      <button
                        type="button"
                        onClick={() => setOptions([...options, ''])}
                        className="text-xs font-semibold text-brand-accent hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add option</span>
                      </button>
                    )}
                  </div>
                  {options.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-7 h-8 rounded-md bg-brand-card border border-brand-border flex items-center justify-center text-xs font-bold text-brand-warning shrink-0">
                        {['A', 'B', 'C', 'D'][idx]}
                      </span>
                      <input
                        type="text"
                        value={opt}
                        aria-label={`Option ${['A', 'B', 'C', 'D'][idx]}`}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx] = e.target.value;
                          setOptions(next);
                        }}
                        placeholder={`Option ${['A', 'B', 'C', 'D'][idx]}`}
                        className="flex-1 px-3 py-1.5 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                      />
                      {options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setOptions(options.filter((_, i) => i !== idx))}
                          aria-label={`Remove option ${['A', 'B', 'C', 'D'][idx]}`}
                          className="p-1.5 text-brand-muted hover:text-brand-error cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div>
                  <label htmlFor="sm-correct-answer" className="block text-xs font-bold text-brand-muted mb-1">
                    Correct Answer <span className="text-brand-ready font-normal">(Hidden from image — saved in metadata only)</span>
                  </label>
                  <input
                    id="sm-correct-answer"
                    type="text"
                    value={correctAnswer}
                    onChange={(e) => setCorrectAnswer(e.target.value)}
                    placeholder="e.g. Since"
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
              </>
            )}

            {category === 'roleplay' && (
              <>
                <div>
                  <label htmlFor="sm-rp-heading" className="block text-xs font-bold text-brand-muted mb-1">
                    Scenario Heading *
                  </label>
                  <input
                    id="sm-rp-heading"
                    type="text"
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    placeholder="e.g. AT A COFFEE SHOP"
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-muted">Dialogue Turns (Min 2) *</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDialogue([
                          ...dialogue,
                          { speaker: dialogue.length % 2 === 0 ? 'A' : 'B', line: '' },
                        ])
                      }
                      className="text-xs font-semibold text-brand-accent hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add turn</span>
                    </button>
                  </div>
                  {dialogue.map((turn, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={turn.speaker}
                        aria-label={`Speaker ${idx + 1}`}
                        onChange={(e) => {
                          const next = [...dialogue];
                          next[idx] = { ...next[idx], speaker: e.target.value };
                          setDialogue(next);
                        }}
                        placeholder="A"
                        className="w-24 px-2.5 py-1.5 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-xs font-bold text-brand-text"
                      />
                      <input
                        type="text"
                        value={turn.line}
                        aria-label={`Line ${idx + 1}`}
                        onChange={(e) => {
                          const next = [...dialogue];
                          next[idx] = { ...next[idx], line: e.target.value };
                          setDialogue(next);
                        }}
                        placeholder="Dialogue line in target language..."
                        className="flex-1 px-3 py-1.5 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                      />
                      {dialogue.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setDialogue(dialogue.filter((_, i) => i !== idx))}
                          aria-label={`Remove turn ${idx + 1}`}
                          className="p-1.5 text-brand-muted hover:text-brand-error cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div>
                  <label htmlFor="sm-rp-gap" className="block text-xs font-bold text-brand-muted mb-1">
                    Contextual Prompt / Incomplete Turn (Optional)
                  </label>
                  <input
                    id="sm-rp-gap"
                    type="text"
                    value={promptGap}
                    onChange={(e) => setPromptGap(e.target.value)}
                    placeholder="e.g. A: Anything else?  B: _____"
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
              </>
            )}

            {category === 'fun_fact' && (
              <>
                <div>
                  <label htmlFor="sm-ff-heading" className="block text-xs font-bold text-brand-muted mb-1">
                    Curiosity Heading *
                  </label>
                  <input
                    id="sm-ff-heading"
                    type="text"
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    placeholder="e.g. DID YOU KNOW?"
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
                <div>
                  <label htmlFor="sm-ff-fact" className="block text-xs font-bold text-brand-muted mb-1">
                    Main Fact / Explanation *
                  </label>
                  <textarea
                    id="sm-ff-fact"
                    rows={3}
                    value={fact}
                    onChange={(e) => setFact(e.target.value)}
                    placeholder='e.g. The word "goodbye" comes from "God be with ye".'
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
                <div>
                  <label htmlFor="sm-ff-context" className="block text-xs font-bold text-brand-muted mb-1">
                    Additional Context (Optional)
                  </label>
                  <textarea
                    id="sm-ff-context"
                    rows={2}
                    value={additionalContext}
                    onChange={(e) => setAdditionalContext(e.target.value)}
                    placeholder="Optional concise nuance..."
                    className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="sm-engagement" className="block text-xs font-bold text-brand-muted mb-1">
                Participation Question (Optional)
              </label>
              <input
                id="sm-engagement"
                type="text"
                value={engagementQuestion}
                onChange={(e) => setEngagementQuestion(e.target.value)}
                placeholder="e.g. What's your answer? / Can you use it in a sentence?"
                className="w-full px-3 py-2 bg-brand-input border border-brand-border focus:border-brand-accent rounded-lg text-sm text-brand-text"
              />
            </div>
          </div>

          {layoutError && (
            <div className="flex items-start gap-2 rounded-xl border border-brand-error/50 bg-brand-error/15 px-3.5 py-2.5 text-xs text-brand-error-ink">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{layoutError}</span>
            </div>
          )}

          {/* Render Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-brand-border">
            <button
              type="button"
              onClick={handlePreview}
              disabled={isPreviewLoading}
              className="workspace-action"
            >
              {isPreviewLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
              <span>{isPreviewLoading ? 'Rendering Preview...' : 'Update Preview'}</span>
            </button>

            <button
              type="button"
              onClick={handleRenderAndSave}
              disabled={isRendering || !templateExists}
              title={!templateExists ? 'Upload the master template PNG for this slot first.' : ''}
              className="workspace-action workspace-action-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isRendering ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{isRendering ? 'Saving PNG...' : 'Render & Save PNG'}</span>
            </button>
          </div>
        </div>

        {/* Right Column: Live 4:5 Preview & Saved Local Exports */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-brand-surface border border-brand-border rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-brand-text">Live 4:5 Preview (1080×1350)</h3>
              {preview && (
                <span className="text-xs font-semibold text-brand-ready mono-font">
                  Panel fill: {preview.layout_report.utilization_pct}%
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-brand-muted">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showGuides}
                  onChange={(e) => setShowGuides(e.target.checked)}
                  className="rounded border-brand-border accent-brand-accent"
                />
                <span>Show safe-zone guides</span>
              </label>

              {!templateExists && (
                <label className="inline-flex items-center gap-2 cursor-pointer text-brand-warning">
                  <input
                    type="checkbox"
                    checked={usePlaceholder}
                    onChange={(e) => setUsePlaceholder(e.target.checked)}
                    className="rounded border-brand-border accent-brand-warning"
                  />
                  <span>Placeholder preview (locked category color)</span>
                </label>
              )}
            </div>

            <div className="aspect-[4/5] w-full max-w-sm mx-auto lg:max-w-none rounded-xl overflow-hidden border border-brand-border bg-brand-dark flex items-center justify-center">
              {preview ? (
                <img
                  src={preview.image_base64}
                  alt="Social media post 4:5 preview"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="p-6 text-center space-y-2">
                  <ImagePlus className="w-8 h-8 text-brand-muted mx-auto opacity-70" />
                  <p className="text-xs text-brand-muted">
                    Fill the content fields on the left and click <strong>Update Preview</strong> to inspect the 4:5 Pillow render.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Saved Local Exports Gallery */}
          <div className="bg-brand-surface border border-brand-border rounded-2xl p-3.5 sm:p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-brand-text">
                Saved Exports ({assets.length})
              </h3>
              <button
                type="button"
                onClick={loadAssets}
                disabled={isAssetsLoading}
                className="text-xs font-semibold text-brand-accent hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isAssetsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {assets.length === 0 ? (
              <p className="text-xs text-brand-muted">
                No rendered posts saved yet. Rendered PNGs are organized locally by language and category.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {assets.map((asset) => (
                  <div
                    key={asset.asset_id}
                    className="flex items-center gap-3 rounded-xl border border-brand-border bg-brand-card/50 p-2.5"
                  >
                    <img
                      src={asset.image_url}
                      alt={asset.filename}
                      className="w-12 aspect-[4/5] object-cover rounded-lg border border-brand-border shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-brand-text truncate mono-font">
                        {asset.relative_path}
                      </div>
                      <div className="text-[11px] text-brand-muted mt-0.5 flex flex-wrap items-center gap-2">
                        <span>{asset.created_at.slice(0, 16).replace('T', ' ')}</span>
                        {asset.correct_answer && (
                          <span className="px-1.5 py-0.5 rounded bg-brand-ready/15 text-brand-ready font-semibold">
                            Ans: {asset.correct_answer}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {asset.correct_answer && (
                        <button
                          type="button"
                          onClick={() => handleCopyCorrectAnswer(asset)}
                          title="Copy hidden answer for comment pin"
                          className="p-1.5 rounded-lg border border-brand-border bg-brand-input hover:border-brand-accent text-brand-text cursor-pointer"
                        >
                          {copiedAnswerId === asset.asset_id ? (
                            <Check className="w-3.5 h-3.5 text-brand-ready" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <a
                        href={asset.download_url}
                        download={asset.filename}
                        title="Download PNG"
                        className="p-1.5 rounded-lg border border-brand-border bg-brand-input hover:border-brand-accent text-brand-accent"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset.asset_id)}
                        title="Delete export"
                        className="p-1.5 rounded-lg border border-brand-border bg-brand-input hover:border-brand-error text-brand-muted hover:text-brand-error cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
