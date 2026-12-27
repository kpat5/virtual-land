import { useEffect } from "react";
import styles from "../styles/City.module.css";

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

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), toast.type === "error" ? 12000 : 5000);
    return () => clearTimeout(timer);
  }, [toast.id, toast.type, onDismiss]);

  return (
    <div className={`${styles.toast} ${styles[toast.type]}`}>
      <p>{toast.message}</p>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label="Dismiss">
        x
      </button>
    </div>
  );
}

export default function Toast({ toasts, onDismiss }: Props) {
  return (
    <div className={styles.toasts} role="status">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
