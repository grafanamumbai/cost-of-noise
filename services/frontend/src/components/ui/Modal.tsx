import { ReactNode, useEffect } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = "max-w-lg",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A2433]/40"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-kp-pop w-full ${maxWidthClass} rounded-lg border border-[#D0C4B6] bg-white shadow-lg overflow-hidden`}
      >
        <div className="px-5 py-4 border-b border-[#D0C4B6] bg-[#F0E4D2]/35 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1A2433]">{title}</h3>
            {subtitle ? <p className="text-xs text-[#525E6D] mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="kp-press p-1 rounded border border-[#D0C4B6] bg-white text-[#525E6D] hover:text-[#1A2433] hover:border-[#88A5C3]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-5">{children}</div>

        {footer ? (
          <div className="px-5 py-3.5 border-t border-[#D0C4B6] bg-[#F0E4D2]/20 flex items-center justify-end gap-2">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
