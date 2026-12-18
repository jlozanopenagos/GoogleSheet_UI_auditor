import React, { useEffect, useRef } from 'react';
import { ExternalLink, Lock, Terminal, X } from 'lucide-react';
import { DemoBlockedEvent, GITHUB_README_URL } from '../demo/config';

interface LocalOnlyActionModalProps {
  event: DemoBlockedEvent | null;
  onClose: () => void;
}

export const LocalOnlyActionModal: React.FC<LocalOnlyActionModalProps> = ({ event, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (event) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // jsdom / fallback
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [event]);

  if (!event) return null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-labelledby="local-only-action-title"
      className="m-auto w-[92vw] max-w-lg rounded-2xl border border-brand-border bg-brand-surface p-0 text-brand-text shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand-warning/35 bg-brand-warning/15 text-brand-warning">
              <Lock className="size-5" aria-hidden="true" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-warning/35 bg-brand-warning/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-warning">
                Local-Only Execution
              </div>
              <h2 id="local-only-action-title" className="mt-1.5 text-base sm:text-lg font-bold text-brand-text">
                {event.detail.title}
                {event.contextLabel ? (
                  <span className="ml-2 rounded-md border border-brand-border bg-brand-card px-2 py-0.5 text-xs font-mono text-brand-accent">
                    {event.contextLabel}
                  </span>
                ) : null}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notice"
            className="rounded-lg border border-brand-border bg-brand-card p-1.5 text-brand-muted transition hover:border-brand-accent hover:text-brand-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-brand-text/90 leading-relaxed">
          {event.detail.summary}
        </p>

        <div className="rounded-xl border border-brand-border bg-brand-dark/70 p-3 flex items-start gap-2.5 text-xs text-brand-muted">
          <Terminal className="mt-0.5 size-4 shrink-0 text-brand-accent" aria-hidden="true" />
          <div>
            <div className="font-semibold text-brand-text">{event.detail.localRequirement}</div>
            <p className="mt-0.5 text-[11px] leading-relaxed">
              This public GitHub Pages site runs purely on static sample data with zero API keys, OAuth tokens, or live Google Sheet connections. Run <code className="rounded bg-brand-card px-1 py-0.5 text-brand-text">start.bat</code> locally to unlock this workflow.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <a
            href={GITHUB_README_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-border bg-brand-card px-3.5 py-2 text-xs font-semibold text-brand-text transition hover:border-brand-accent"
          >
            <span>Local Setup Guide (README)</span>
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-brand-on-accent transition hover:opacity-90"
          >
            <span>Continue Exploring</span>
          </button>
        </div>
      </div>
    </dialog>
  );
};
