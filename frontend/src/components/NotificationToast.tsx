import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

interface NotificationToastProps {
  type: 'success' | 'error';
  message: string;
  onClose: () => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({ type, message, onClose }) => {
  if (!message) return null;

  const isSuccess = type === 'success';

  return (
    <div
      className={`motion-appear flex items-start justify-between gap-3 p-4 rounded-2xl border shadow-xl transition-all duration-200 ${
        isSuccess
          ? 'bg-brand-surface/95 border-brand-ready/60 text-brand-text'
          : 'bg-brand-surface border-brand-error/60 text-brand-error-ink'
      }`}
    >
      <div className="flex items-center gap-3">
        {isSuccess ? (
          <CheckCircle2 className="w-5 h-5 text-brand-ready shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 text-brand-error-ink shrink-0" />
        )}
        <p className="text-sm font-semibold">{message}</p>
      </div>
      <button
        onClick={onClose}
        aria-label="Dismiss notification"
        className="workspace-action workspace-action-utility workspace-action-small workspace-action-icon"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

