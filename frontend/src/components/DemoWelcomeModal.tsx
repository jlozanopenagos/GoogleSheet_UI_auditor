import React, { useEffect, useRef } from 'react';
import {
  Calendar,
  ExternalLink,
  FileCode2,
  FolderGit2,
  Grid2x2,
  Image as ImageIcon,
  Info,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { GITHUB_README_URL, GITHUB_REPO_URL } from '../demo/config';

interface DemoWelcomeModalProps {
  open: boolean;
  onClose: () => void;
}

export const DemoWelcomeModal: React.FC<DemoWelcomeModalProps> = ({ open, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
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
  }, [open]);

  if (!open) return null;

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
      aria-labelledby="demo-welcome-title"
      className="m-auto w-[92vw] max-w-2xl rounded-2xl border border-brand-border bg-brand-surface p-0 text-brand-text shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand-warning/35 bg-brand-warning/15 text-brand-warning">
              <Sparkles className="size-5" aria-hidden="true" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-warning/35 bg-brand-warning/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-warning">
                Portfolio Demo · Local-First App
              </div>
              <h2 id="demo-welcome-title" className="mt-2 text-lg sm:text-xl font-extrabold tracking-tight text-brand-text">
                Welcome to LingoVerse Shorts Auditor
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-brand-muted leading-relaxed">
                This GitHub Pages build showcases the companion editorial, SEO, calendar, YouTube OAuth publishing, and social media studio in read-only portfolio mode.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo introduction"
            className="rounded-lg border border-brand-border bg-brand-card p-1.5 text-brand-muted transition hover:border-brand-accent hover:text-brand-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Highlight Box */}
        <div className="rounded-xl border border-brand-accent/30 bg-brand-card/70 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-accent">
            <Info className="size-4 shrink-0" aria-hidden="true" />
            <span>What you can explore live right here</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-brand-text/90">
            <div className="flex items-start gap-2 rounded-lg border border-brand-border/70 bg-brand-dark/50 p-2.5">
              <FileCode2 className="mt-0.5 size-4 shrink-0 text-brand-ready" aria-hidden="true" />
              <div>
                <div className="font-semibold">Script Auditor &amp; Metadata</div>
                <p className="text-[11px] text-brand-muted">
                  Inspect 16 real showcase scripts across EN/FR/IT/ES (`EE01`, `FG01`, `IR01`, `SF01`, …) with Col C vs Col D diffs, titles, and 3-beat SEO descriptions.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-brand-border/70 bg-brand-dark/50 p-2.5">
              <Grid2x2 className="mt-0.5 size-4 shrink-0 text-brand-accent" aria-hidden="true" />
              <div>
                <div className="font-semibold">4-State Bingo Matrix</div>
                <p className="text-[11px] text-brand-muted">
                  Filter Violet / Green / Yellow / Grey production readiness across all 16 sheet tabs (`4 languages × 4 formats`).
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-brand-border/70 bg-brand-dark/50 p-2.5">
              <Calendar className="mt-0.5 size-4 shrink-0 text-brand-scheduled" aria-hidden="true" />
              <div>
                <div className="font-semibold">Release Calendar &amp; Cadence</div>
                <p className="text-[11px] text-brand-muted">
                  Inspect Triad Days &amp; Fun Fact Days and test live in-memory ID readiness &amp; daily cadence preflight checks.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-brand-border/70 bg-brand-dark/50 p-2.5">
              <UploadCloud className="mt-0.5 size-4 shrink-0 text-brand-warning" aria-hidden="true" />
              <div>
                <div className="font-semibold">YouTube, Social &amp; App Export</div>
                <p className="text-[11px] text-brand-muted">
                  Preview preflight thumbnails, channel playlists, social cards, and sanitized LingoVerse JSON packages.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Local setup notice */}
        <div className="rounded-xl border border-brand-border bg-brand-dark/60 p-3.5 text-xs text-brand-muted leading-relaxed flex items-start gap-2.5">
          <ImageIcon className="mt-0.5 size-4 shrink-0 text-brand-warning" aria-hidden="true" />
          <div>
            <span className="font-semibold text-brand-text">Local execution required for mutations &amp; AI:</span>{' '}
            Actions that call Gemini AI, write to Google Sheets via Apps Script, authenticate YouTube OAuth 2.0, upload Shorts, or render Pillow cards will display an informational notice here. Follow the step-by-step{' '}
            <a
              href={GITHUB_README_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-accent hover:underline"
            >
              README setup guide
            </a>{' '}
            using <code className="rounded bg-brand-card px-1.5 py-0.5 text-[11px] text-brand-text">start.bat</code> to run everything locally.
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-border bg-brand-card px-3.5 py-2 text-xs font-semibold text-brand-text transition hover:border-brand-accent"
          >
            <FolderGit2 className="size-3.5" aria-hidden="true" />
            <span>GitHub Repo</span>
          </a>
          <a
            href={GITHUB_README_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-border bg-brand-card px-3.5 py-2 text-xs font-semibold text-brand-text transition hover:border-brand-accent"
          >
            <span>Local Setup (README)</span>
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-accent px-4 py-2 text-xs font-bold text-brand-on-accent transition hover:opacity-90"
          >
            <span>Explore Demo</span>
          </button>
        </div>
      </div>
    </dialog>
  );
};
