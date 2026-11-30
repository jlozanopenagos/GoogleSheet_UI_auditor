export function GeminiProposal({ text, subject, onApply, onKeep }: {
  text: string;
  subject: string;
  onApply: () => void;
  onKeep: () => void;
}) {
  return (
    <section className="my-3 rounded-lg border border-brand-accent/40 bg-brand-card p-3" aria-label={subject}>
      <p role="status" className="text-sm font-semibold">{subject} · Your draft is unchanged</p>
      <p className="my-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-sm">{text}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="workspace-action workspace-action-primary" onClick={onApply}>Apply to draft</button>
        <button type="button" className="workspace-action" onClick={onKeep}>Keep my draft</button>
      </div>
    </section>
  );
}
