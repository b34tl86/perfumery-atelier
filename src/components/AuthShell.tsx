import { LampScene } from "./LampScene";
import { Button } from "./ui";

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <ol aria-label="Sign-in steps" className="mt-4 flex items-center gap-2.5 text-[12px]">
      {["Password", "Code"].map((name, i) => {
        const current = step === i + 1;
        return (
          <li
            key={name}
            aria-current={current ? "step" : undefined}
            className={`flex items-center gap-2 ${current ? "font-medium text-bright" : "text-dim"} ${
              i > 0 ? "before:mr-0.5 before:h-px before:w-7 before:bg-ink-500" : ""
            }`}
          >
            <span
              className={`num grid size-5 place-items-center rounded-full border text-[11px] leading-none ${
                current ? "border-jade bg-jade text-ink-900" : "border-ink-500"
              }`}
            >
              {i + 1}
            </span>{" "}
            {name}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The frame around every screen shown before the bench opens: one window on
 * the perfumer's desk, by lamplight. It covers the navigation, so nothing of
 * the bench shows before sign-in.
 */
export function AuthShell({
  title,
  lede,
  step,
  sleeps = false,
  children,
}: {
  title: string;
  lede?: string;
  /** Where the visitor is in a two-step sign-in. Left out on screens that are not part of one. */
  step?: 1 | 2;
  /** The lamp can be off here, and the window with it. Elsewhere it stays on: finding a code can take a while. */
  sleeps?: boolean;
  children: React.ReactNode;
}) {
  return (
    <LampScene sleeps={sleeps}>
      <div className="lamp-card">
        <p className="text-[14px] font-semibold tracking-tight text-dim">Atelier</p>
        <h1 className="mt-1 text-[32px] font-semibold leading-tight tracking-tight text-bright">{title}</h1>
        {lede && <p className="mt-1.5 text-[14px] leading-relaxed text-dim">{lede}</p>}
        {step && <Steps step={step} />}
        <div className="mt-6">{children}</div>
      </div>
    </LampScene>
  );
}

// 16px stops iOS zooming in on focus. The colours are in lamp.css.
const inputClass =
  "min-h-12 w-full px-3.5 py-2.5 text-[16px] text-bright";

export function AuthField({
  label,
  hint,
  aside,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  /** A control that belongs to the field, shown inside it on the right. */
  aside?: React.ReactNode;
}) {
  const id = `auth-${input.name}`;
  const hintId = hint && `${id}-hint`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="!mb-0 text-[14px] font-medium text-dim">
        {label}
      </label>
      <div className="relative">
        <input id={id} aria-describedby={hintId} {...input} className={`${inputClass} ${aside ? "pr-[72px]" : ""}`} />
        {aside && <div className="absolute inset-y-0 right-0.5 flex items-center">{aside}</div>}
      </div>
      {hint && <span id={hintId} className="text-[13px] leading-relaxed text-dim">{hint}</span>}
    </div>
  );
}

/** A tick with its sentence; the whole line is the 44px target. */
export function AuthCheck({ children, ...input }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="-my-2 flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-bright">
      <input type="checkbox" {...input} className="size-[18px] shrink-0" />
      {children}
    </label>
  );
}

export function AuthNotice({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-dim">{children}</p>;
}

export function AuthError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[14px] text-danger">
      {children}
    </p>
  );
}

export function AuthSubmit({
  children,
  pending = false,
  pendingLabel,
}: {
  children: React.ReactNode;
  /** While the request is out: the button is disabled and says what is happening. */
  pending?: boolean;
  pendingLabel?: string;
}) {
  return (
    <Button type="submit" variant="primary" disabled={pending} className="mt-1 min-h-11 w-full disabled:opacity-60">
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

/** A quiet link under a form, 44px to tap without pushing the layout apart. */
export function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className="-my-2 inline-flex min-h-11 items-center self-start rounded text-[14px] text-dim underline underline-offset-2 hover:text-bright"
    >
      {children}
    </a>
  );
}
