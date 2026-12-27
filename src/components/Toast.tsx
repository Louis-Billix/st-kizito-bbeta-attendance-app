import {CheckCircle2, AlertCircle, Info, X} from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastStack({toasts, onDismiss}: ToastStackProps) {
  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((t) => {
        const styles =
          t.tone === 'success'
            ? 'bg-[#f1f9f4] border-[#b7dfc6] text-[#1f5c3a]'
            : t.tone === 'error'
              ? 'bg-[#fdf2f1] border-[#f0c2be] text-[#8d1e18]'
              : t.tone === 'warning'
                ? 'bg-[#fff9ea] border-[#f0d68c] text-[#6d4900]'
                : 'bg-white border-[#c9d7e2] text-[#12355b]';

        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'error' || t.tone === 'warning'
              ? AlertCircle
              : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 border rounded-xl px-3.5 py-2.5 shadow-md text-sm ${styles}`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss message"
              className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
