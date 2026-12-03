import { createContext, useContext, useState, useCallback, useEffect, useRef, type ReactNode } from "react";
import { OVERLAY_EXIT_MS, presenceAttrs, usePresence } from "../hooks/usePresence";
import { Icon } from "./Icon";

export type ToastType = "success" | "error" | "info";

/**
 * Auto-dismiss interval for toasts (ms).
 *
 * Toasts are intentionally transient — anything that needs to persist past
 * this window belongs in an inline error banner or a dialog instead. See
 * `docs/UX-CONVENTIONS.md` for the surface taxonomy.
 */
export const TOAST_AUTO_DISMISS_MS = 4000;

/** An inline action button rendered inside a toast (e.g. "Undo"). */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /** Override the auto-dismiss window. Used by undo toasts (5s). */
  durationMs?: number;
  /** Inline action button. Clicking it cancels `onTimeout`. */
  action?: ToastAction;
  /**
   * Runs when the toast auto-dismisses OR is manually dismissed via the ×.
   * Does NOT run when `action` is clicked. Undo toasts use this to commit the
   * deferred operation once the window passes without an undo.
   */
  onTimeout?: () => void;
}

interface Toast {
  id: number;
  message: string;
  type: ToastType;
  action?: ToastAction;
  /** Decided (timed out, dismissed, undone) and playing its exit animation. */
  closing?: boolean;
}

interface ToastContextValue {
  addToast: (message: string, type?: ToastType, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue>({
  addToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const onTimeouts = useRef<Map<number, () => void>>(new Map());
  // When each running timer fires (epoch ms), and how much time a paused
  // toast still had left. Hover pauses a toast; leaving resumes it with only
  // the remaining time, not a fresh window.
  const deadlines = useRef<Map<number, number>>(new Map());
  const remaining = useRef<Map<number, number>>(new Map());

  // On unmount, drop any open timers so a deferred undo commit (which calls
  // backend invoke() + a screen refresh) can never fire against a torn-down
  // tree. Dropping rather than committing is the safe default for the
  // destructive actions this backs — the deletion simply doesn't happen.
  useEffect(() => {
    const timers_ = timers.current;
    return () => {
      timers_.forEach((timer) => clearTimeout(timer));
      timers_.clear();
    };
  }, []);

  // Take a toast out of play: clear its timer and, when `runTimeout` is true,
  // fire its onTimeout (commit; the undo action passes `false` to suppress
  // it). The toast is only *marked* closing here so its exit can play; the
  // container removes it afterwards through `remove`.
  const finalize = useCallback((id: number, runTimeout: boolean) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    deadlines.current.delete(id);
    remaining.current.delete(id);
    const cb = onTimeouts.current.get(id);
    onTimeouts.current.delete(id);
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    if (runTimeout && cb) cb();
  }, []);

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const startTimer = useCallback(
    (id: number, ms: number) => {
      deadlines.current.set(id, Date.now() + ms);
      timers.current.set(id, setTimeout(() => finalize(id, true), ms));
    },
    [finalize]
  );

  const addToast = useCallback(
    (message: string, type: ToastType = "info", options?: ToastOptions) => {
      const id = nextId.current++;
      if (options?.onTimeout) onTimeouts.current.set(id, options.onTimeout);
      setToasts((prev) => [...prev, { id, message, type, action: options?.action }]);
      startTimer(id, options?.durationMs ?? TOAST_AUTO_DISMISS_MS);
    },
    [startTimer]
  );

  const pause = useCallback((id: number) => {
    const timer = timers.current.get(id);
    const deadline = deadlines.current.get(id);
    if (timer === undefined || deadline === undefined) return;
    clearTimeout(timer);
    timers.current.delete(id);
    deadlines.current.delete(id);
    remaining.current.set(id, Math.max(0, deadline - Date.now()));
  }, []);

  const resume = useCallback(
    (id: number) => {
      const left = remaining.current.get(id);
      if (left === undefined) return;
      remaining.current.delete(id);
      startTimer(id, left);
    },
    [startTimer]
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => finalize(id, true)}
        onPause={pause}
        onResume={resume}
        onExited={remove}
        onAction={(id) => {
          const toast = toasts.find((t) => t.id === id);
          // A closing toast has already committed; it is too late to undo.
          if (toast?.closing) return;
          finalize(id, false);
          toast?.action?.onClick();
        }}
      />
    </ToastContext.Provider>
  );
}

const TYPE_STYLES: Record<ToastType, string> = {
  success: "bg-green-600 text-white",
  error: "bg-red-600 text-white",
  info: "bg-ink text-paper",
};

export function ToastContainer({
  toasts = [],
  onDismiss,
  onAction,
  onPause,
  onResume,
  onExited,
}: {
  toasts?: Toast[];
  onDismiss?: (id: number) => void;
  onAction?: (id: number) => void;
  onPause?: (id: number) => void;
  onResume?: (id: number) => void;
  /** Called once a closing toast's exit has finished; drop it from `toasts`. */
  onExited?: (id: number) => void;
}) {
  return (
    <div
      aria-live="polite"
      role="status"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-2 pointer-events-none"
    >
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
          onDismiss={onDismiss}
          onAction={onAction}
          onPause={onPause}
          onResume={onResume}
          onExited={onExited}
        />
      ))}
    </div>
  );
}

function ToastItem({
  toast,
  onDismiss,
  onAction,
  onPause,
  onResume,
  onExited,
}: {
  toast: Toast;
  onDismiss?: (id: number) => void;
  onAction?: (id: number) => void;
  onPause?: (id: number) => void;
  onResume?: (id: number) => void;
  onExited?: (id: number) => void;
}) {
  const { mounted, state, onAnimationEnd } = usePresence(!toast.closing, OVERLAY_EXIT_MS);

  useEffect(() => {
    if (!mounted) onExited?.(toast.id);
  }, [mounted, onExited, toast.id]);

  if (!mounted) return null;

  return (
    <div
      {...presenceAttrs(state)}
      className={`pointer-events-auto data-[state=closed]:pointer-events-none px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium animate-fade-in data-[state=closed]:animate-fade-out flex items-center gap-2 max-w-sm ${TYPE_STYLES[toast.type]}`}
      onAnimationEnd={onAnimationEnd}
      onMouseEnter={() => onPause?.(toast.id)}
      onMouseLeave={() => onResume?.(toast.id)}
    >
      <span className="flex-1">{toast.message}</span>
      {toast.action && onAction && (
        <button
          onClick={() => onAction(toast.id)}
          className="font-semibold underline underline-offset-2 hover:opacity-80 text-xs whitespace-nowrap"
        >
          {toast.action.label}
        </button>
      )}
      {onDismiss && (
        <button
          onClick={() => onDismiss(toast.id)}
          className="opacity-60 hover:opacity-100 text-xs ml-1"
          aria-label="Dismiss"
        >
          <Icon name="x" size={12} />
        </button>
      )}
    </div>
  );
}
