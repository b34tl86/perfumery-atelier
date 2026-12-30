"use client";

import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { asWindow } from "@/lib/motion";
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
  eyebrow,
  icon,
  subtitle,
  children,
  footer,
  width = "lg",
  maxHeight = "max-h-[85vh]",
  requireExplicitClose = false,
  steady = false,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  /** A small line above the title, such as a code. */
  eyebrow?: React.ReactNode;
  /** A mark beside the title. */
  icon?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: "sm" | "card" | "md" | "lg" | "wide" | "xl";
  maxHeight?: string;
  requireExplicitClose?: boolean;
  /** One height that always fits the screen, whatever is inside, so the footer stays in view and nothing jumps between tabs. */
  steady?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const titleId = useId();
  /** False on the server and for the browser's first match against it, since a dialog only exists in the browser. */
  const inBrowser = useSyncExternalStore(() => () => {}, () => true, () => false);
  /*
   * The latest onClose and requireExplicitClose, read at the moment they are needed. Callers often pass a
   * fresh function each render; if the effect below depended on it, every
   * keystroke in a form would tear the dialog's focus handling down and move
   * the cursor back to the first control.
   */
  const closeRef = useRef(onClose);
  const explicitRef = useRef(requireExplicitClose);
  useEffect(() => {
    closeRef.current = onClose;
    explicitRef.current = requireExplicitClose;
  });

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // A window opened from this one is on top, and the keys are its own.
      if ([...document.querySelectorAll("[data-panel][role=dialog]")].at(-1) !== panel.current) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (!explicitRef.current) {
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
      if (document.activeElement === document.body) {
        // The control that had the focus went off or away, as Save does once it has saved.
        e.preventDefault();
        firstEl.focus();
      } else if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    document.addEventListener("keydown", onKeyDown);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    // Focus the first control rather than the panel, so typing starts working.
    const t = window.setTimeout(() => {
      const first = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? panel.current)?.focus();
    }, 40);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      window.clearTimeout(t);
      returnTo.current?.focus?.();
    };
  }, [open, onKeyDown]);

  if (!open || !inBrowser) return null;

  const max = { sm: "max-w-md", card: "max-w-[560px]", md: "max-w-2xl", lg: "max-w-4xl", wide: "max-w-[960px]", xl: "max-w-6xl" }[width];

  const pad = width === "card" || width === "wide" ? "px-4 sm:px-6" : "px-4";

  return createPortal(
    <div
      ref={asWindow}
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-3 sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !requireExplicitClose) {
          onClose();
        }
      }}
    >
      <div
        data-veil
        className="fixed inset-0 bg-ink-950/75 backdrop-blur-sm"
        onMouseDown={(e) => {
          if (!requireExplicitClose) onClose();
        }}
        aria-hidden
      />
      <div
        ref={panel}
        data-panel
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative my-auto w-full ${max} m-window overflow-hidden rounded-[24px] border border-ink-700 bg-ink-900 shadow-2xl outline-none ${steady ? "flex h-[calc(100dvh-1.5rem)] flex-col sm:h-[min(820px,calc(100dvh-3rem))]" : ""}`}
      >
        <header className={`flex shrink-0 items-center gap-3 ${steady ? "pb-3 pt-4" : "pb-2 pt-[22px]"} ${pad}`}>
          {icon}
          <div className="min-w-0 flex-1">
            {eyebrow && <div className="m-cap num mb-1 text-[11px] text-mute">{eyebrow}</div>}
            <h2 id={titleId} className="truncate text-[22px] font-normal tracking-[-0.02em] text-bright">
              {title}
            </h2>
            {subtitle && <div className="mt-0.5 text-[12.5px] text-dim">{subtitle}</div>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="m-bevel-raised grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim transition-colors hover:text-bright"
          >
            <Icon name="close" />
          </button>
        </header>

        <div data-details className={`${steady ? "min-h-0 flex-1" : maxHeight} overflow-y-auto`}>{children}</div>

        {footer && (
          <footer className={`flex shrink-0 flex-wrap items-center gap-2 border-t border-ink-700 py-3.5 ${pad}`}>
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
