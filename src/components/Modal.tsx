import {useEffect, type ReactNode} from 'react';
import {X} from 'lucide-react';

interface ModalProps {
  open: boolean;
  title?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0b223d]/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white w-full ${maxWidthClass} rounded-t-3xl sm:rounded-2xl border border-[#c9d7e2] shadow-xl max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="sm:hidden w-10 h-1 bg-[#c9d7e2] rounded-full mx-auto mt-2.5 mb-0.5 shrink-0" />
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#eaf1f6] shrink-0">
          <h3 className="text-base font-bold text-[#12355b] truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] -mr-2 rounded-xl flex items-center justify-center text-[#52667a] hover:bg-[#eaf1f6] hover:text-[#12355b] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto pb-safe">{children}</div>
      </div>
    </div>
  );
}
