import { z } from "zod";

export type PaperTarget = "niimbot" | "a4-21" | "roll-62x29";
export type Paper = {
  preset: string;
  target: PaperTarget;
  widthMm: number;
  heightMm: number;
  dpi: 203 | 300;
  direction: "top" | "left";
  rounded: boolean;
};
export type TextEl = {
  kind: "text";
  id: string;
  text: string;
  fontId: string | null;
  sizePt: number;
  minSizePt: number;
  /** % of size */
  letterSpacing: number;
  caps: boolean;
  /** Absent on templates saved before these existed: plain. */
  bold?: boolean;
  italic?: boolean;
  align: "left" | "center" | "right";
  maxLines: number;
  gapMm: number;
};
export type ImageEl = { kind: "image"; id: string; assetId: string; widthMm: number; dither: boolean; gapMm: number };
export type OrnamentEl = {
  kind: "ornament";
  id: string;
  style: "wave" | "double-wave" | "line" | "dots";
  widthMm: number;
  strokeMm: number;
  gapMm: number;
};
export type CodeEl = { kind: "qr" | "barcode"; id: string; content: string; sizeMm: number; gapMm: number };
/** How far an item is moved from its place in the stack, mm: right and down are positive. Absent: not moved. */
export type Moved = {
  xMm?: number;
  yMm?: number;
  /** Kept at the top, middle or bottom of the label, whatever the height of the rest; yMm then counts from there. */
  pinY?: "top" | "middle" | "bottom";
};
export type LabelElement = (TextEl | ImageEl | OrnamentEl | CodeEl) & Moved;
export type Layout = {
  arrangement: "column" | "picture-left";
  pictureAssetId: string | null;
  marginMm: number;
  elements: LabelElement[];
};
export type LabelTemplate = { id: string; name: string; paper: Paper; layout: Layout };

const m2 = (w: number, h: number) => ({
  key: `m2-${w}x${h}`,
  label: `NIIMBOT M2 ${w} x ${h} mm`,
  paper: { preset: `m2-${w}x${h}`, target: "niimbot", widthMm: w, heightMm: h, dpi: 300, direction: "top", rounded: false } as Paper,
});

export const PAPER_PRESETS: { key: string; label: string; paper: Paper }[] = [
  m2(50, 30),
  m2(50, 50),
  m2(50, 70),
  m2(40, 30),
  m2(40, 40),
  m2(40, 60),
  { key: "a4-21", label: "A4 sheet of 21 (63.5 x 38.1 mm)", paper: { preset: "a4-21", target: "a4-21", widthMm: 63.5, heightMm: 38.1, dpi: 300, direction: "top", rounded: false } },
  { key: "roll-62x29", label: "Roll 62 x 29 mm", paper: { preset: "roll-62x29", target: "roll-62x29", widthMm: 62, heightMm: 29, dpi: 300, direction: "top", rounded: false } },
];

const size = z.number().min(5).max(200);
/** Upper bounds keep a crafted value from making the layout's shrink loop spin. */
const pos = z.number().positive().max(200);
const pt = z.number().positive().max(96);
const id = z.string().min(1);
const gap = z.number().min(0).max(200);

const shift = z.number().min(-200).max(200).optional();
const moved = { xMm: shift, yMm: shift, pinY: z.enum(["top", "middle", "bottom"]).optional() };

const paperSchema = z.object({
  preset: z.string().min(1),
  target: z.enum(["niimbot", "a4-21", "roll-62x29"]),
  widthMm: size,
  heightMm: size,
  dpi: z.union([z.literal(203), z.literal(300)]),
  direction: z.enum(["top", "left"]),
  rounded: z.boolean(),
});

const element = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("text"), id, text: z.string(), fontId: z.string().nullable(), sizePt: pt, minSizePt: pt,
    letterSpacing: z.number(), caps: z.boolean(), bold: z.boolean().optional(), italic: z.boolean().optional(), align: z.enum(["left", "center", "right"]),
    maxLines: z.number().int().min(1).max(4), gapMm: gap, ...moved,
  }),
  z.object({ kind: z.literal("image"), id, assetId: z.string(), widthMm: pos, dither: z.boolean(), gapMm: gap, ...moved }),
  z.object({
    kind: z.literal("ornament"), id, style: z.enum(["wave", "double-wave", "line", "dots"]),
    widthMm: pos, strokeMm: pos, gapMm: gap, ...moved,
  }),
  z.object({ kind: z.enum(["qr", "barcode"]), id, content: z.string(), sizeMm: pos, gapMm: gap, ...moved }),
]);

const layoutSchema = z.object({
  arrangement: z.enum(["column", "picture-left"]),
  pictureAssetId: z.string().nullable(),
  marginMm: gap,
  elements: z.array(element).max(30),
});

function parse<T>(schema: z.ZodType<T>, v: unknown, what: string): T {
  const r = schema.safeParse(v);
  if (r.success) return r.data;
  const i = r.error.issues[0];
  throw new Error(`Invalid ${what}${i ? `: ${i.path.join(".") || "value"} ${i.message}` : ""}`);
}

export const parsePaper = (v: unknown): Paper => parse(paperSchema, v, "paper") as Paper;
export const parseLayout = (v: unknown): Layout => parse(layoutSchema, v, "layout") as Layout;

/** An item moved to this distance from its own place, to a tenth of a millimetre; 0 is stored as not moved. */
export function moveTo<T extends LabelElement>(el: T, xMm: number, yMm: number): T {
  const tidy = (n: number) => Math.round(Math.min(200, Math.max(-200, n)) * 10) / 10 || undefined;
  return { ...el, xMm: tidy(xMm), yMm: tidy(yMm) };
}

/** The alignment every text line shares, or null when they differ or there is no text. */
export function sharedTextAlign(elements: LabelElement[]): TextEl["align"] | null {
  const aligns = new Set(elements.flatMap((e) => (e.kind === "text" ? [e.align] : [])));
  return aligns.size === 1 ? [...aligns][0] : null;
}

/** Every text line set to one alignment; pictures, ornaments and codes are always centred. */
export const alignAllText = (elements: LabelElement[], align: TextEl["align"]): LabelElement[] =>
  elements.map((e) => (e.kind === "text" ? { ...e, align } : e));

/** `houseName` is printed as typed: {house} is the perfume's internal name, which {title} already prints. */
export function starterTemplate(name: string, houseName: string): Omit<LabelTemplate, "id"> {
  const text = (n: string, t: string, sizePt: number, spacing: number, extra: Partial<TextEl> = {}): TextEl => ({
    kind: "text", id: n, text: t, fontId: null, sizePt, minSizePt: sizePt, letterSpacing: spacing,
    caps: true, align: "center", maxLines: 1, gapMm: 2, ...extra,
  });
  return {
    name,
    paper: { ...PAPER_PRESETS.find((p) => p.key === "m2-50x50")!.paper },
    layout: {
      arrangement: "column",
      pictureAssetId: null,
      marginMm: 3,
      elements: [
        ...(houseName.trim() ? [text("house", houseName.trim(), 8, 40, { maxLines: 2 })] : []),
        text("title", "{title}", 22, 5, { minSizePt: 12, maxLines: 2 }),
        { kind: "ornament", id: "ornament", style: "double-wave", widthMm: 18, strokeMm: 0.3, gapMm: 2 },
        text("strength", "{strength}", 7, 40),
        text("volume", "{volume} | {floz}", 6, 40, { gapMm: 4 }),
      ],
    },
  };
}
