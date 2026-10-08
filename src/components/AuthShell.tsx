/**
 * The frame around sign-in and sign-up: the form on the left, and beside it
 * the thing this app exists to work out — how a formula leaves the skin.
 * Top notes go in minutes, the heart in hours, the base is what is left.
 */

const W = 640;
const H = 420;
const LEFT = 2;
const RIGHT = W - 2;
const FLOOR = 330;
const CEILING = 70;

/** Rises to its peak, then decays: the shape of one material's presence. */
function curve(peakAt: number, height: number) {
  const points: string[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96;
    const level = peakAt === 0 ? Math.exp(-t / 0.085) : (t / peakAt) * Math.exp(1 - t / peakAt);
    const x = LEFT + t * (RIGHT - LEFT);
    const y = FLOOR - level * height * (FLOOR - CEILING);
    points.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
}

const NOTES = [
  { name: "Bergamot", colour: "var(--color-top)", d: curve(0, 1), delay: 0, labelX: LEFT + 14, labelY: CEILING - 12 },
  { name: "Jasmine absolute", colour: "var(--color-heart)", d: curve(0.2, 0.74), delay: 0.35, labelX: 150, labelY: 118 },
  { name: "Vetiver", colour: "var(--color-base)", d: curve(0.58, 0.5), delay: 0.7, labelX: 352, labelY: 182 },
];

const TICKS = [
  { at: 0, label: "On skin" },
  { at: 0.2, label: "30 min" },
  { at: 0.58, label: "4 h" },
  { at: 1, label: "Next day" },
];

function DryDown() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[640px]" role="img" aria-labelledby="dry-down-title">
      <title id="dry-down-title">
        How three materials fade on skin: bergamot within minutes, jasmine absolute over hours, vetiver into the next day.
      </title>
      <line x1={LEFT} x2={RIGHT} y1={FLOOR} y2={FLOOR} stroke="var(--color-ink-600)" strokeWidth="1" />
      {TICKS.map((tick) => {
        const x = LEFT + tick.at * (RIGHT - LEFT);
        return (
          <g key={tick.label}>
            <line x1={x} x2={x} y1={FLOOR} y2={FLOOR + 6} stroke="var(--color-ink-600)" strokeWidth="1" />
            <text
              x={x}
              y={FLOOR + 24}
              textAnchor={tick.at === 0 ? "start" : tick.at === 1 ? "end" : "middle"}
              fill="var(--color-mute)"
              fontSize="12"
            >
              {tick.label}
            </text>
          </g>
        );
      })}
      {NOTES.map((note) => (
        <g key={note.name}>
          <path
            d={note.d}
            pathLength={1}
            fill="none"
            stroke={note.colour}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="1"
            className="motion-safe:animate-[dry-down_1.8s_cubic-bezier(0.3,0,0.2,1)_backwards]"
            style={{ animationDelay: `${note.delay}s` }}
          />
          <text x={note.labelX} y={note.labelY} fill={note.colour} fontSize="13" fontWeight="500">
            {note.name}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function AuthShell({
  title,
  lede,
  children,
}: {
  title: string;
  lede?: string;
  children: React.ReactNode;
}) {
  return (
    // Covers the navigation shell: nothing of the bench shows before sign-in.
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-ink-950">
      <div className="grid min-h-full lg:grid-cols-[minmax(380px,5fr)_7fr]">
        <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
          <p className="text-[15px] font-semibold tracking-tight text-bright">Atelier</p>
          <div className="flex flex-1 flex-col justify-center py-10">
            <div className="w-full max-w-[340px]">
              <h1 className="text-[28px] font-light leading-tight tracking-tight text-bright">{title}</h1>
              {lede && <p className="mt-3 text-[13px] leading-relaxed text-dim">{lede}</p>}
              <div className="mt-8">{children}</div>
            </div>
          </div>
        </div>
        <div className="hidden flex-col justify-center border-l border-ink-700 bg-ink-900 px-12 lg:flex">
          <DryDown />
          <p className="mt-6 max-w-[46ch] text-[13px] leading-relaxed text-dim">
            Top notes leave first. The base is what stays.
          </p>
        </div>
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-md border border-ink-600 bg-ink-900 px-3 py-2.5 text-[14px] text-bright outline-none transition-colors placeholder:text-mute focus:border-jade focus-visible:ring-2 focus-visible:ring-jade/30";

export function AuthField({
  label,
  hint,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-dim">{label}</span>
      <input {...input} className={inputClass} />
      {hint && <span className="text-[11px] leading-relaxed text-mute">{hint}</span>}
    </label>
  );
}

export function AuthNotice({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-dim">{children}</p>;
}

export function AuthError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger">
      {children}
    </p>
  );
}

export function AuthSubmit({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="mt-1 rounded-md border border-jade-dim bg-jade px-4 py-2.5 text-[14px] font-semibold text-ink-950 transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade"
    >
      {children}
    </button>
  );
}
