import { useEffect } from "react";

export type ToastType = "success" | "error" | "info";

export type ToastMessage = {
  id: number;
  message: string;
  type: ToastType;
};

type Props = {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
};

const BORDER_COLOR: Record<ToastType, string> = {
  success: "border-green-500",
  error: "border-red-500",
  info: "border-indigo-500",
};

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), 4000);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div
      className={`pointer-events-auto flex items-start justify-between gap-3 rounded-lg border-l-4 bg-white px-4 py-3 shadow-lg ${BORDER_COLOR[toast.type]}`}
    >
      <p className="text-sm text-gray-800">{toast.message}</p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="text-gray-400 hover:text-gray-600"
      >
        x
      </button>
    </div>
  );
}

export default function Toast({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex w-80 flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
