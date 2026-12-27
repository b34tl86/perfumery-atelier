import { Button } from "./ui";

/**
 * The frame around every screen shown before the bench opens: one centred
 * window, over the thing this app exists to work out — how a formula leaves
 * the skin. Top notes go in minutes, the heart in hours, the base is what is left.
 */

const W = 640;
const FLOOR = 330;
const CEILING = 70;

/** Rises to its peak, then decays: the shape of one material's presence. */
function curve(peakAt: number, height: number) {
  const points: string[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96;
    const level = peakAt === 0 ? Math.exp(-t / 0.085) : (t / peakAt) * Math.exp(1 - t / peakAt);
    const x = t * W;
    const y = FLOOR - level * height * (FLOOR - CEILING);
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
}

const NOTES = [
  { name: "top", colour: "var(--color-top)", d: curve(0, 1), delay: 0 },
  { name: "heart", colour: "var(--color-heart)", d: curve(0.2, 0.74), delay: 0.35 },
  { name: "base", colour: "var(--color-base)", d: curve(0.58, 0.5), delay: 0.7 },
];

/** The dry-down curves across the whole page, faint: decoration, so nothing reads it out. */
function DryDown() {
  return (
    <svg
      viewBox={`0 0 ${W} ${FLOOR + 40}`}
      preserveAspectRatio="xMinYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
    >
      {NOTES.map((note) => (
        <path
          key={note.name}
          d={note.d}
          pathLength={1}
          fill="none"
          stroke={note.colour}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeDasharray="1"
          className="motion-safe:animate-[dry-down_1.8s_cubic-bezier(0.3,0,0.2,1)_backwards]"
          style={{ animationDelay: `${note.delay}s` }}
        />
      ))}
    </svg>
  );
}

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

export function AuthShell({
  title,
  lede,
  step,
  children,
}: {
  title: string;
  lede?: string;
  /** Where the visitor is in a two-step sign-in. Left out on screens that are not part of one. */
  step?: 1 | 2;
  children: React.ReactNode;
}) {
  return (
    // Covers the navigation shell: nothing of the bench shows before sign-in.
    <div className="fixed inset-0 z-[100] bg-linear-to-b from-ink-950 to-(--m-ground-end)">
      <DryDown />
      {/* The window scrolls over the chart when it is taller than the screen. */}
      <div className="absolute inset-0 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="ov-card w-full min-w-0 max-w-[420px] p-6 sm:p-8">
            <p className="text-[14px] font-semibold tracking-tight text-dim">Atelier</p>
            <h1 className="mt-1 text-[28px] font-light leading-tight tracking-tight text-bright">{title}</h1>
            {step && <Steps step={step} />}
            {lede && <p className="mt-3 text-[13px] leading-relaxed text-dim">{lede}</p>}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 16px on a touch screen stops iOS zooming in on focus. The border is 3:1 on the card in every scheme.
const inputClass =
  "min-h-11 w-full border-mute/80 px-3 py-2.5 text-[14px] text-bright pointer-coarse:text-[16px] in-data-[scheme=atlas]:rounded-[2px]";

export function AuthField({
  label,
  hint,
  aside,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  /** A control that belongs to the field, shown level with its label. */
  aside?: React.ReactNode;
}) {
  const id = `auth-${input.name}`;
  const hintId = hint && `${id}-hint`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[12px] font-medium text-dim">
          {label}
        </label>
        {aside}
      </div>
      <input id={id} aria-describedby={hintId} {...input} className={inputClass} />
      {hint && <span id={hintId} className="text-[12px] leading-relaxed text-dim">{hint}</span>}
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
    <p id={id} role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger in-data-[scheme=atlas]:rounded-[2px]">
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
      className="-my-2 inline-flex min-h-11 items-center self-start rounded text-[12px] text-dim underline underline-offset-2 hover:text-bright"
    >
      {children}
    </a>
  );
}
