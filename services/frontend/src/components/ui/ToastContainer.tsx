import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { ToastMessage } from "../../types/kuberpay";

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === "success"
            ? CheckCircle2
            : t.tone === "warning"
              ? AlertTriangle
              : t.tone === "error"
                ? XCircle
                : Info;

        const iconColor =
          t.tone === "success"
            ? "text-[#27845D]"
            : t.tone === "warning"
              ? "text-[#C58B3C]"
              : t.tone === "error"
                ? "text-[#C65B55]"
                : "text-[#88A5C3]";

        return (
          <div
            key={t.id}
            className="animate-kp-toast pointer-events-auto rounded-lg border border-[#D0C4B6] bg-white px-3.5 py-3 shadow-md flex items-start gap-2.5"
          >
            <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#1A2433]">{t.title}</div>
              {t.description ? (
                <div className="text-[11px] text-[#525E6D] mt-0.5 truncate font-mono">
                  {t.description}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[#525E6D] hover:text-[#1A2433] p-0.5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
