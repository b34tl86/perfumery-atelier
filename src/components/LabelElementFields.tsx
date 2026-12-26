"use client";

import { useRef, useState } from "react";
import { FIELD_KEYS, FIELD_NAMES } from "@/lib/labelFields";
import { moveTo, type LabelElement } from "@/lib/labelTemplate";
import { uploadBrandAsset } from "@/app/actions/labels";
import { Icon } from "./icons";
import { Button } from "./ui";

export type Asset = { id: string; kind: string; name: string };

const caption = "text-[11px] font-medium text-dim";

/**
 * A number typed as text: nothing is rounded or rejected mid-typing. Only a
 * value inside min–max reaches the template; anything else is marked and
 * dropped when the field is left.
 */
export function Num({ label, unit, value, onChange, min, max }: {
  label: string;
  unit?: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  /** What was typed, and the value it stood for: an undo changes the value and drops the typing. */
  const [typed, setTyped] = useState<{ text: string; value: number } | null>(null);
  const ok = (s: string) => {
    const n = Number(s);
    return s.trim() !== "" && Number.isFinite(n) && n >= min && n <= max;
  };
  const shown = typed?.value === value ? typed.text : String(value);
  return (
    <label className="block min-w-0 space-y-1">
      <span className={caption}>
        {label}
        {unit && <span className="text-mute"> ({unit})</span>}
      </span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="num aria-invalid:border-danger"
        value={shown}
        aria-invalid={!ok(shown) || undefined}
        title={`${min} to ${max}`}
        onChange={(e) => {
          const text = e.target.value;
          setTyped({ text, value: ok(text) ? Number(text) : value });
          if (ok(text)) onChange(Number(text));
        }}
        onBlur={() => setTyped(null)}
      />
    </label>
  );
}

export function Pick({ label, value, onChange, children, className = "", flagged = false }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
  flagged?: boolean;
}) {
  return (
    <label className={`block min-w-0 space-y-1 ${className}`}>
      <span className={caption}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={flagged ? "border-danger" : ""} aria-invalid={flagged || undefined}>
        {children}
      </select>
    </label>
  );
}

const FONT_FILE = /\.(ttf|otf|woff2?)$/i;

/** Adds a font to the brand library (the same one as Settings → Brand) and hands back its id. */
function FontUpload({ onUploaded }: { onUploaded: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file: File) => {
    if (!FONT_FILE.test(file.name)) return setError("Choose a font file: TTF, OTF, WOFF or WOFF2.");
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("file", file);
    const res = await uploadBrandAsset(fd).catch(() => ({ ok: false, error: "Upload failed. Please try again.", id: undefined }));
    setBusy(false);
    if (res.ok && res.id) onUploaded(res.id);
    else setError(res.error ?? "Upload failed. Please try again.");
  };
  return (
    <div className="flex min-w-0 shrink-0 flex-col justify-end gap-1 pb-0.5">
      <input
        ref={input}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
      <Button type="button" size="sm" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? "Uploading…" : "Upload font"}
      </Button>
      {error && <span role="alert" className="text-[11px] text-danger">{error}</span>}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 self-end pb-1.5 text-[12px] text-bright">
      <input type="checkbox" className="w-auto" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Text with {fields}: the Insert field menu puts one at the cursor. */
function FieldText({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const insert = (key: string) => {
    const el = input.current;
    const at = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? at;
    onChange(`${value.slice(0, at)}{${key}}${value.slice(end)}`);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + key.length + 2, at + key.length + 2);
    });
  };
  return (
    <div className="col-span-2 min-w-0 space-y-2">
      <label className="block min-w-0 space-y-1">
        <span className={caption}>{label}</span>
        <input ref={input} type="text" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <select value="" onChange={(e) => e.target.value && insert(e.target.value)} aria-label="Insert field">
        <option value="">Insert internal name, volume, batch code…</option>
        {FIELD_KEYS.map((k) => (
          <option key={k} value={k}>{`${FIELD_NAMES[k]} · {${k}}`}</option>
        ))}
      </select>
    </div>
  );
}

const STEP_MM = 0.5;

/** Where an item sits, measured from its automatic place: exact millimetres, or half a millimetre a press. */
export function PositionFields({ el, onChange }: { el: LabelElement; onChange: (el: LabelElement) => void }) {
  const x = el.xMm ?? 0;
  const y = el.yMm ?? 0;
  const arrow = (label: string, turn: string, dx: number, dy: number) => (
    <Button size="sm" title={label} aria-label={label} onClick={() => onChange(moveTo(el, x + dx * STEP_MM, y + dy * STEP_MM))}>
      <Icon name="up" width={14} height={14} className={turn} />
    </Button>
  );
  return (
    <fieldset className="space-y-3 border-t border-ink-700 pt-4">
      <legend className="float-left mb-3 w-full text-[13px] font-semibold text-bright">Position</legend>
      <div className="clear-both grid grid-cols-2 gap-3">
        <Num label="X, right" unit="mm" min={-200} max={200} value={x} onChange={(v) => onChange(moveTo(el, v, y))} />
        <Num label="Y, down" unit="mm" min={-200} max={200} value={y} onChange={(v) => onChange(moveTo(el, x, v))} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {arrow("Move left 0.5 mm", "-rotate-90", -1, 0)}
        {arrow("Move right 0.5 mm", "rotate-90", 1, 0)}
        {arrow("Move up 0.5 mm", "", 0, -1)}
        {arrow("Move down 0.5 mm", "rotate-180", 0, 1)}
        <Button size="sm" className="ml-auto" disabled={!x && !y && !el.pinY} onClick={() => onChange({ ...moveTo(el, 0, 0), pinY: undefined })}>Reset position</Button>
      </div>
      <p className="text-[11px] text-dim">{el.pinY ? `Y is measured from the ${el.pinY} of the label, where this item is kept.` : "0 is its automatic place."} A minus number moves it left or up.</p>
    </fieldset>
  );
}

/** Every setting of one layout element. */
export function ElementFields({ el, assets, onChange }: { el: LabelElement; assets: Asset[]; onChange: (el: LabelElement) => void }) {
  const gap = <Num label="Gap above" unit="mm" min={0} max={50} value={el.gapMm} onChange={(gapMm) => onChange({ ...el, gapMm })} />;
  const grid = "grid grid-cols-2 gap-3";

  if (el.kind === "text") {
    const set = (p: Partial<typeof el>) => onChange({ ...el, ...p });
    const fonts = assets.filter((a) => a.kind === "font");
    return (
      <div className={grid}>
        <FieldText label="Text" value={el.text} onChange={(text) => set({ text })} />
        <div className="col-span-2 flex items-end gap-2">
          <Pick label="Font" value={el.fontId ?? ""} onChange={(v) => set({ fontId: v || null })} className="flex-1">
            <option value="">Built-in sans</option>
            {el.fontId && !fonts.some((f) => f.id === el.fontId) && <option value={el.fontId}>Missing font</option>}
            {fonts.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </Pick>
          <FontUpload onUploaded={(fontId) => set({ fontId })} />
        </div>
        <div className="m-seg col-span-2 w-fit" role="group" aria-label="Text style">
          {([["Bold", "bold"], ["Italic", "italic"], ["All caps", "caps"]] as const).map(([name, key]) => (
            <button key={key} type="button" aria-pressed={!!el[key]} onClick={() => set({ [key]: !el[key] })} className={el[key] ? "m-bevel-raised font-medium !text-bright" : ""}>
              {name}
            </button>
          ))}
        </div>
        <Num label="Size" unit="pt" min={2} max={96} value={el.sizePt} onChange={(sizePt) => set({ sizePt })} />
        <Num label="Shrink to" unit="pt" min={2} max={96} value={el.minSizePt} onChange={(minSizePt) => set({ minSizePt })} />
        <Num label="Letter spacing" unit="%" min={-20} max={200} value={el.letterSpacing} onChange={(letterSpacing) => set({ letterSpacing })} />
        <Pick label="Max lines" value={String(el.maxLines)} onChange={(v) => set({ maxLines: Number(v) })}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </Pick>
        {gap}
      </div>
    );
  }

  if (el.kind === "image") {
    const images = assets.filter((a) => a.kind === "image");
    return (
      <div className={grid}>
        <Pick label="Image" value={el.assetId} onChange={(assetId) => onChange({ ...el, assetId })} className="col-span-2">
          {!images.some((a) => a.id === el.assetId) && <option value={el.assetId}>{images.length ? "Missing image" : "Upload one in Settings → Brand"}</option>}
          {images.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </Pick>
        <Num label="Width" unit="mm" min={1} max={200} value={el.widthMm} onChange={(widthMm) => onChange({ ...el, widthMm })} />
        {gap}
        <Check label="Dither (photos)" checked={el.dither} onChange={(dither) => onChange({ ...el, dither })} />
      </div>
    );
  }

  if (el.kind === "ornament") {
    return (
      <div className={grid}>
        <Pick label="Style" value={el.style} onChange={(v) => onChange({ ...el, style: v as typeof el.style })}>
          <option value="wave">Wave</option>
          <option value="double-wave">Double wave</option>
          <option value="line">Straight line</option>
          <option value="dots">Dotted line</option>
        </Pick>
        <Num label="Width" unit="mm" min={1} max={200} value={el.widthMm} onChange={(widthMm) => onChange({ ...el, widthMm })} />
        <Num label="Stroke" unit="mm" min={0.1} max={5} value={el.strokeMm} onChange={(strokeMm) => onChange({ ...el, strokeMm })} />
        {gap}
      </div>
    );
  }

  return (
    <div className={grid}>
      <FieldText label="Content" value={el.content} onChange={(content) => onChange({ ...el, content })} />
      <Num label={el.kind === "qr" ? "Size" : "Width"} unit="mm" min={3} max={200} value={el.sizeMm} onChange={(sizeMm) => onChange({ ...el, sizeMm })} />
      {gap}
    </div>
  );
}
