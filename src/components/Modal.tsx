"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Centred dialog over a blurred backdrop.
 *
 * Handles the things a dialog has to get right and which are easy to omit:
 * Escape, click-outside, a focus trap, returning focus to whatever opened it,
 * and locking the page behind so it does not scroll under the overlay.
 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = "lg",
  maxHeight = "max-h-[85vh]",
  theme,
  requireExplicitClose = false,
}: {
  /** Re-values the colour tokens for this dialog only; the page behind keeps its own. */
  theme?: "dark" | "light";
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: "sm" | "md" | "lg" | "xl";
  maxHeight?: string;
  requireExplicitClose?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const titleId = useId();
  /*
   * The latest onClose, read at the moment it is needed. Callers often pass a
   * fresh function each render; if the effect below depended on it, every
   * keystroke in a form would tear the dialog's focus handling down and move
   * the cursor back to the first control.
   */
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!requireExplicitClose) {
          closeRef.current();
        } else if (window.confirm("Are you sure you want to close? Any unsaved changes will be lost.")) {
          closeRef.current();
        }
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null,
      );
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    },
    [requireExplicitClose],
  );

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    document.addEventListener("keydown", onKeyDown);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    // Focus the first control rather than the panel, so typing starts working.
    const t = window.setTimeout(() => {
      const first = panel.current?.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? panel.current)?.focus();
    }, 40);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      window.clearTimeout(t);
      returnTo.current?.focus?.();
    };
  }, [open, onKeyDown]);

  if (!open || typeof document === "undefined") return null;

  const max = { sm: "max-w-md", md: "max-w-2xl", lg: "max-w-4xl", xl: "max-w-6xl" }[width];

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !requireExplicitClose) {
          onClose();
        }
      }}
    >
      <div
        className="fixed inset-0 bg-ink-950/75 backdrop-blur-sm motion-safe:animate-[fade_120ms_ease-out]"
        onMouseDown={(e) => {
          if (!requireExplicitClose) onClose();
        }}
        aria-hidden
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-theme={theme}
        className={`relative my-auto w-full ${max} overflow-hidden rounded-xl border border-ink-600 bg-ink-900 shadow-2xl outline-none motion-safe:animate-[pop_140ms_ease-out]`}
      >
        <header className="flex items-start gap-3 border-b border-ink-700 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-base font-semibold text-bright">
              {title}
            </h2>
            {subtitle && <div className="mt-0.5 text-[11px] text-mute">{subtitle}</div>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded border border-ink-600 bg-ink-800 p-1.5 text-mute transition-colors hover:text-bright"
          >
            <Icon name="close" />
          </button>
        </header>

        <div className={`${maxHeight} overflow-y-auto`}>{children}</div>

        {footer && (
          <footer className="flex flex-wrap items-center gap-2 border-t border-ink-700 px-4 py-3">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
