import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  text: string;
  label?: string;
  subject: string;
  onError: (message: string) => void;
}

export function CopyButton({ text, label = 'Copy', subject, onError }: CopyButtonProps) {
  const [confirmation, setConfirmation] = useState(0);
  const copied = confirmation > 0;

  useEffect(() => {
    if (!confirmation) return;
    const timeout = window.setTimeout(() => setConfirmation(0), 2000);
    return () => window.clearTimeout(timeout);
  }, [confirmation]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setConfirmation((count) => count + 1);
    } catch {
      setConfirmation(0);
      onError(`Couldn’t copy ${subject}. Try again.`);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Copy ${subject}`}
        disabled={!text.trim()}
        className="workspace-action workspace-action-small workspace-action-copy"
        data-copied={copied}
        onClick={copy}
      >
        <span aria-hidden="true" className="workspace-copy-label">
          <span className={copied ? 'invisible' : undefined}><Copy className="size-3.5" />{label}</span>
          <span className={copied ? undefined : 'invisible'}><Check className="size-3.5" />Copied</span>
        </span>
      </button>
      <span aria-live="polite" aria-atomic="true" className="sr-only">{copied ? `Copied ${subject} to clipboard.` : ''}</span>
    </>
  );
}
