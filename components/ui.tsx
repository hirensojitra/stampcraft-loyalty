"use client";

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Loader2, X } from "lucide-react";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");
export { cx };

// ─── Button ──────────────────────────────────────────────────────────────

type Variant = "primary" | "accent" | "approve" | "decline" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-paper hover:opacity-90 disabled:opacity-40",
  accent: "bg-accent text-accent-ink hover:brightness-95 disabled:opacity-50",
  approve: "bg-approve text-white hover:bg-[#185c42] disabled:opacity-50",
  decline: "bg-card text-decline border border-[#e6c4bf] hover:bg-decline-soft disabled:opacity-50",
  secondary: "bg-card text-ink border border-line hover:border-line-strong disabled:text-muted",
  ghost: "bg-transparent text-stone hover:text-ink hover:bg-black/[0.04] disabled:opacity-50",
};

// Corner radius follows the customer card style (--r-btn) where one is set.
const SIZES: Record<Size, string> = {
  sm: "h-9 px-3 text-sm rounded-[var(--r-btn,0.5rem)]",
  md: "h-11 px-4 text-[15px] rounded-[var(--r-btn,0.75rem)]",
  lg: "h-14 px-6 text-base rounded-[var(--r-btn,1rem)]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, block, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        "sc-btn inline-flex select-none items-center justify-center gap-2 font-medium transition-[background,color,border,filter] disabled:cursor-not-allowed",
        `sc-btn-${variant}`,
        VARIANTS[variant],
        SIZES[size],
        block && "w-full",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});

// ─── Form fields ─────────────────────────────────────────────────────────

const inputBase =
  "w-full rounded-[var(--r-input,0.75rem)] border border-line bg-card px-3.5 text-[15px] text-ink placeholder:text-muted transition-colors hover:border-line-strong focus:border-ink focus:outline-none disabled:bg-paper disabled:text-muted";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cx(inputBase, "h-12", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(inputBase, "min-h-20 py-3", className)} {...rest} />;
  },
);

export function Field({
  label,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  optional?: string;
  children: (id: string) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
        {optional ? <span className="ml-1.5 font-normal text-muted">({optional})</span> : null}
      </label>
      {children(id)}
      {error ? (
        <p className="text-sm text-decline" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-stone">{hint}</p>
      ) : null}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50",
        checked ? "border-approve bg-approve" : "border-line-strong bg-[#ece9e3]",
      )}
    >
      <span
        className={cx(
          "inline-block size-5 rounded-full bg-white shadow-[0_1px_2px_rgba(24,24,27,0.25)] transition-transform",
          checked ? "translate-x-6" : "translate-x-1",
        )}
      />
    </button>
  );
}

// ─── Notice ──────────────────────────────────────────────────────────────

export function Notice({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "neutral" | "error" | "success" | "warn";
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: "bg-card border-line text-stone",
    error: "bg-decline-soft border-[#efcfca] text-decline",
    success: "bg-approve-soft border-[#cfe2d7] text-approve",
    warn: "bg-warn-soft border-[#efdcb8] text-[#7a4a0c]",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-xl border px-4 py-3 text-sm", tones[tone], className)}>
      {children}
    </div>
  );
}

// ─── Scroll lock ─────────────────────────────────────────────────────────

let scrollLocks = 0;

/**
 * Stops the page behind a popup from scrolling while `active`, so a swipe scrolls the popup and
 * not the page. Counted, so two open popups don't unlock the page early.
 */
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    if (scrollLocks++ === 0) {
      // Keep the page from shifting sideways when its scrollbar goes away.
      html.style.setProperty("--scrollbar-gap", `${window.innerWidth - html.clientWidth}px`);
      html.classList.add("scroll-locked");
    }
    return () => {
      if (--scrollLocks === 0) {
        html.classList.remove("scroll-locked");
        html.style.removeProperty("--scrollbar-gap");
      }
    };
  }, [active]);
}

// ─── Bottom sheet ────────────────────────────────────────────────────────

export function Sheet({
  open,
  onClose,
  title,
  children,
  closeLabel = "Close",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  closeLabel?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useScrollLock(open);
  // Callers usually pass a new onClose on every render (e.g. () => setOpen(false)). Keep the
  // latest one in a ref so the effect below runs only when the sheet opens; otherwise every
  // keystroke in a field re-ran it and pulled focus back to the panel (the field blurred).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    document.addEventListener("keydown", onKey);
    // Focus the panel once on open, unless something inside (an autoFocus field) already has focus.
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={closeLabel} className="absolute inset-0 bg-[#18181b]/35" onClick={onClose} />
      {/* The panel never grows past the screen: the title stays put and the content scrolls. */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet-enter relative flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl border border-line bg-card text-ink focus:outline-none sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-6 pb-4 pt-6">
          <h2 className="text-lg font-semibold leading-snug">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="-mr-2 -mt-1 inline-flex size-11 items-center justify-center rounded-full text-stone hover:bg-black/[0.04]"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

// ─── Toasts ──────────────────────────────────────────────────────────────

interface Toast {
  id: number;
  message: string;
  tone: "neutral" | "success" | "error";
  action?: ToastAction;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /** A button on the toast, such as Undo. */
  action?: ToastAction;
  /** How long the toast stays, in ms (default 3.6 s). */
  duration?: number;
}

type ShowToast = (message: string, tone?: Toast["tone"], options?: ToastOptions) => void;

const ToastContext = createContext<ShowToast>(() => undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback<ShowToast>(
    (message, tone = "neutral", options) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-2), { id, message, tone, action: options?.action }]);
      setTimeout(() => dismiss(id), options?.duration ?? 3600);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="sc-toasts pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cx(
              "sheet-enter pointer-events-auto flex max-w-sm items-center gap-3 rounded-xl py-3 pl-4 text-sm font-medium shadow-[0_6px_20px_-8px_rgba(24,24,27,0.35)]",
              t.action ? "pr-2" : "pr-4",
              t.tone === "success" && "bg-approve text-white",
              t.tone === "error" && "bg-decline text-white",
              t.tone === "neutral" && "bg-ink text-white",
            )}
          >
            <span className="min-w-0 flex-1">{t.message}</span>
            {t.action ? (
              <button
                type="button"
                onClick={() => {
                  dismiss(t.id);
                  t.action?.onClick();
                }}
                className="-my-1 h-9 shrink-0 rounded-lg bg-white/15 px-3 text-sm font-semibold text-white hover:bg-white/25"
              >
                {t.action.label}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

// ─── Hooks ───────────────────────────────────────────────────────────────

/** Re-renders every `intervalMs` and returns the current timestamp. */
/**
 * False on the server and in the first browser render, true after that. Text that counts
 * down to a fixed time waits for it, so the server and the browser render the same page.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
