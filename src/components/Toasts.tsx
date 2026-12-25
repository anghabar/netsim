import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { noticeSlot } from '../utils/noticeSlot';
import { toastMs, useUiStore, type ToastAction } from '../store/useUiStore';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { cn } from '../utils/cn';

const typeStyles = {
  success: {
    bg: 'bg-raised border-ok',
    icon: 'text-ok ',
    shadow: '',
  },
  error: {
    bg: 'bg-raised border-bad',
    icon: 'text-bad ',
    shadow: '',
  },
  info: {
    bg: 'bg-raised border-line',
    icon: 'text-link ',
    shadow: '',
  },
};

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

interface ToastItemProps {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  onClose: (id: string) => void;
  action?: ToastAction;
}

function ToastItem({ id, message, type, onClose, action }: ToastItemProps) {
  const timerRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const actionRef = useRef<HTMLButtonElement>(null);
  const styles = typeStyles[type];
  const Icon = icons[type];

  // Dismisses itself
  useEffect(() => {
    timerRef.current = setTimeout(() => onClose(id), toastMs(action) + 1000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [id, onClose, action]);

  // When what was pressed is gone, as after a deletion, the keyboard lands on the way back.
  useEffect(() => {
    if (action && (document.activeElement === null || document.activeElement === document.body)) actionRef.current?.focus();
  }, [action]);

  return (
    <div
      role="alert"
      className={cn(
        'flex items-center gap-3 px-4 py-3',
        'border text-fg',
        'animate-slide-in-right',
        styles.bg,
        styles.shadow
      )}
    >
      <Icon className={cn('w-5 h-5 flex-shrink-0', styles.icon)} />
      <p className="flex-1 text-sm font-medium text-fg">{message}</p>
      {action && (
        <button ref={actionRef} type="button" className="btn" onClick={() => { onClose(id); action.run(); }}>
          {action.label}
        </button>
      )}
      <button
        onClick={() => onClose(id)}
        className="btn-icon"
        aria-label="Dismiss notification"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

/**
 * Global Notification System (Toasts) - Pure Tailwind implementation.
 * Supports multiple concurrent notifications with premium styling.
 */
export function Toasts() {
  const { toasts, removeToast } = useUiStore();

  if (toasts.length === 0) return null;

  const slot = noticeSlot();

  return createPortal(
    <div
      className={cn(
        slot ? 'w-full p-2' : 'fixed top-[72px] right-3 z-[7000] w-[calc(100%-48px)] sm:w-80',
        'flex flex-col gap-3',
        'pointer-events-none'
      )}
      aria-live="polite"
      aria-label="Notifications"
    >
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto">
          <ToastItem
            id={t.id}
            message={t.message}
            type={t.type}
            onClose={removeToast}
            action={t.action}
          />
        </div>
      ))}
    </div>,
    slot ?? document.body
  );
}
