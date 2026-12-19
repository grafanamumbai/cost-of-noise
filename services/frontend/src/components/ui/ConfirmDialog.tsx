import { AlertTriangle } from "lucide-react";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: "danger" | "primary";
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  tone = "danger",
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="kp-press px-3.5 py-1.5 rounded-md border border-[#D0C4B6] bg-white hover:border-[#88A5C3] text-xs font-medium text-[#1A2433]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`kp-press px-3.5 py-1.5 rounded-md text-xs font-medium text-white ${
              tone === "danger"
                ? "bg-[#C65B55] hover:opacity-95"
                : "bg-[#88A5C3] hover:bg-[#7191B2]"
            }`}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={`h-9 w-9 rounded-md flex items-center justify-center shrink-0 border ${
            tone === "danger"
              ? "bg-[#C65B55]/10 border-[#C65B55]/30 text-[#C65B55]"
              : "bg-[#AACDDC]/30 border-[#88A5C3]/40 text-[#1C2E40]"
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
        </div>
        <p className="text-xs text-[#525E6D] leading-relaxed">{description}</p>
      </div>
    </Modal>
  );
}
