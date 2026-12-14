import { CheckCircle2, CircleAlert, Info, X } from "lucide-react";
import type { ToastNotification } from "../model/notificationsSlice";

export interface ToastStackProps {
  toasts: ToastNotification[];
  onDismiss: (id: string) => void;
}

/**
 * Pure presenter rendering floating toast alerts.
 */
export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 top-4 z-[100] grid w-[min(92vw,380px)] gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const borderClass =
          toast.type === "error"
            ? "border-red-200"
            : toast.type === "info"
              ? "border-blue-200"
              : "border-emerald-200";

        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 rounded-xl border bg-white p-4 shadow-lg ${borderClass}`}
          >
            {toast.type === "error" ? (
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-red-600" />
            ) : toast.type === "info" ? (
              <Info className="mt-0.5 size-5 shrink-0 text-blue-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
            )}
            <p className="flex-1 text-sm font-medium text-slate-700">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
