/**
 * Motion the shared parts use. Each function here is a React ref, so an element
 * animates in when React puts it on the page and out when React takes it away,
 * whoever closed it and however. Times and curves come from the --m-* tokens in
 * globals.css. Nothing here holds up a click: what is leaving is inert, and the
 * page behind it already works.
 */

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
/** A CSS time in milliseconds. The live build shortens 250ms to .25s, so the unit counts. */
export const toMs = (time: string) => (parseFloat(time) || 0) * (/\dms$/.test(time) ? 1 : 1000);
const ms = (name: string) => toMs(token(name));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** With reduced motion only a short fade is left. */
const STILL_MS = 100;
/** A way out is a fifth shorter than the way in. */
const OUT = 0.8;

type Kind = { hidden: string; time: string };
const KINDS = {
  window: { hidden: "scale(0.95)", time: "--m-dur-in" },
  menu: { hidden: "scale(0.95)", time: "--m-dur" },
  toast: { hidden: "translateY(16px)", time: "--m-dur-in" },
  drawer: { hidden: "translateX(32px)", time: "--m-dur-slow" },
} satisfies Record<string, Kind>;

const look = (el: Element) => {
  const { opacity, transform } = getComputedStyle(el);
  return { opacity, transform };
};
const SHOWN = { opacity: "1", transform: "none" };

/** Where a window grows from: the control that opened it, or its own middle. */
function originFrom(panel: HTMLElement, root: HTMLElement) {
  const opener = document.activeElement;
  if (!opener || opener === document.body || root.contains(opener)) return;
  const from = opener.getBoundingClientRect();
  const to = panel.getBoundingClientRect();
  panel.style.transformOrigin = `${from.x + from.width / 2 - to.x}px ${from.y + from.height / 2 - to.y}px`;
}

/** The window leads, and what is in it follows a moment later, 30ms apart. */
function details(panel: HTMLElement) {
  let list: Element | null | undefined = panel.querySelector("[data-details]");
  // Past the boxes that only hold one other box.
  while (list?.children.length === 1) list = list.children[0];
  [...(list?.children ?? [])].slice(0, 6).forEach((el, i) =>
    el.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: ms("--m-dur"), delay: 60 + i * 30, easing: token("--m-ease"), fill: "backwards" }),
  );
}

function appearing(kind: keyof typeof KINDS) {
  const { hidden, time } = KINDS[kind];
  return (el: HTMLElement | null) => {
    if (!el) return;
    // A window can have a veil behind it, which only fades.
    const panel = el.querySelector<HTMLElement>("[data-panel]") ?? el;
    const veil = panel === el ? null : (el.querySelector<HTMLElement>("[data-veil]") ?? el);
    if (kind === "window") originFrom(panel, el);
    el.dataset.motion = kind;

    // Opened again while the last one is still leaving: carry on from there.
    const last = [...(el.parentElement?.children ?? [])].find(
      (n): n is HTMLElement => n !== el && n instanceof HTMLElement && n.dataset.motion === kind && "leaving" in n.dataset && n.className === el.className,
    );
    const start = last ? look(last.querySelector("[data-panel]") ?? last) : { opacity: "0", transform: hidden };
    last?.remove();
    const away = () => ({ opacity: "0", transform: still() ? "none" : hidden });
    const options = (share: number): KeyframeAnimationOptions => ({
      duration: still() ? STILL_MS : ms(time) * share,
      easing: token("--m-ease"),
    });

    panel.animate([still() ? { ...start, transform: "none" } : start, SHOWN], options(1));
    veil?.animate([{ opacity: start.opacity }, { opacity: "1" }], options(1));
    if (!last && !still()) details(panel);

    return () => {
      const parent = el.parentNode;
      const next = el.nextSibling;
      const now = look(panel);
      const veilNow = veil && getComputedStyle(veil).opacity;
      // Taking an element off the page forgets how far it was scrolled.
      const scrolled = [el, ...el.querySelectorAll<HTMLElement>("*")].flatMap((n) => (n.scrollTop || n.scrollLeft ? [[n, n.scrollTop, n.scrollLeft] as const] : []));
      queueMicrotask(() => {
        // Still there when React only checked the ref, gone for good when the whole page changed.
        if (el.isConnected || !parent?.isConnected) return;
        el.inert = true;
        el.dataset.leaving = "";
        parent.insertBefore(el, next?.parentNode === parent ? next : null);
        for (const [n, top, left] of scrolled) n.scrollTo({ top, left, behavior: "instant" });
        const out = { ...options(OUT), fill: "forwards" as const };
        veil?.animate([{ opacity: veilNow! }, { opacity: "0" }], out);
        panel.animate([now, away()], out).finished.then(() => el.remove(), () => el.remove());
      });
    };
  };
}

export const asWindow = appearing("window");
export const asMenu = appearing("menu");
export const asToast = appearing("toast");
export const asDrawer = appearing("drawer");

/** Which way the last highlight went, for the content that changes with it. */
let turn = { at: -1e9, way: 1 };

const ON = ":scope > .m-bevel-raised, :scope > [aria-selected='true']";

/**
 * For a row of choices with one on (.m-seg, or a tab list). When the choice
 * moves, a copy of the row with every choice drawn as chosen is laid over it, and
 * a clip travels from the old one to the new. The highlight and the text colour
 * move as one, so a letter can be half in and half out.
 */
export function sliding(row: HTMLElement | null) {
  if (!row) return;
  let was = row.querySelector<HTMLElement>(ON);
  let layer: HTMLElement | null = null;
  const clip = (to: HTMLElement) => {
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = to;
    return `inset(${y}px ${row.scrollWidth - x - w}px ${row.scrollHeight - y - h}px ${x}px round ${getComputedStyle(to).borderTopLeftRadius})`;
  };
  const clear = () => {
    layer?.remove();
    layer = null;
    delete row.dataset.sliding;
  };
  const watch = new MutationObserver(() => {
    const on = row.querySelector<HTMLElement>(ON);
    if (on === was) return;
    const from = layer ? getComputedStyle(layer).clipPath : was?.isConnected ? clip(was) : null;
    if (on && was) turn = { at: performance.now(), way: was.compareDocumentPosition(on) & Node.DOCUMENT_POSITION_PRECEDING ? -1 : 1 };
    clear();
    was = on;
    if (!on || !from || still()) return;

    const made = row.cloneNode(true) as HTMLElement;
    for (const a of ["id", "role", "aria-label"]) made.removeAttribute(a);
    made.inert = true;
    made.ariaHidden = "true";
    made.dataset.slide = "";
    made.style.width = `${row.scrollWidth}px`;
    made.style.height = `${row.scrollHeight}px`;
    // Chosen text is heavier, so each copy is held to the width of the one it covers.
    const widths = [...row.children].map((c) => c.getBoundingClientRect().width);
    [...made.children].forEach((c, i) => {
      c.className = on.className;
      (c as HTMLElement).style.cssText = `flex: none; width: ${widths[i]}px`;
      c.removeAttribute("id");
      // A copied radio button with the same name would take the choice away from the real one.
      c.querySelectorAll("input").forEach((i) => i.remove());
    });
    row.append(made);
    row.dataset.sliding = "";
    layer = made;
    made.animate([{ clipPath: from }, { clipPath: clip(on) }], { duration: ms("--m-dur-slow"), easing: token("--m-ease-move"), fill: "forwards" }).finished.then(
      () => layer === made && clear(),
      () => {},
    );
  });
  watch.observe(row, { subtree: true, attributes: true, attributeFilter: ["class", "aria-selected"] });
  return () => {
    watch.disconnect();
    clear();
  };
}

/**
 * For the box whose content a `sliding` row changes. One edge passes over it the
 * way the highlight goes: the old content is still there on one side of it and the
 * new is on the other, so there is never an empty moment.
 */
export function wiping(box: HTMLElement | null) {
  if (!box) return;
  let old: HTMLElement | null = null;
  // A step later, so that the row has said which way it went, whichever of the two is told first.
  const watch = new MutationObserver((changes) => queueMicrotask(() => {
    const nodes = (key: "addedNodes" | "removedNodes") =>
      [...new Set(changes.flatMap((c) => [...c[key]]))].filter((n): n is HTMLElement => n instanceof HTMLElement && !("wiped" in n.dataset) && !("leaving" in n.dataset));
    const came = nodes("addedNodes").filter((n) => n.isConnected);
    const went = nodes("removedNodes").filter((n) => !n.isConnected);
    // Only for a change of tab, not for anything else that comes or goes in here.
    if (!came.length || !went.length || performance.now() - turn.at > 100 || still()) return;
    turn.at = -1e9;

    old?.remove();
    const layer = document.createElement("div");
    old = layer;
    layer.className = box.className;
    layer.dataset.wiped = "";
    layer.inert = true;
    layer.append(...went);
    box.append(layer);

    const options = { duration: ms("--m-dur-slow"), easing: token("--m-ease-move") };
    const side = (n: string) => (turn.way > 0 ? `inset(-24px -24px -24px ${n})` : `inset(-24px ${n} -24px -24px)`);
    for (const n of came) n.animate([{ clipPath: side("100%") }, { clipPath: side("-24px") }], options);
    const rest = turn.way > 0 ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)";
    const done = () => {
      layer.remove();
      if (old === layer) old = null;
    };
    layer.animate([{ clipPath: "inset(0)" }, { clipPath: rest }], { ...options, fill: "forwards" }).finished.then(done, done);
  }));
  watch.observe(box, { childList: true });
  return () => {
    watch.disconnect();
    old?.remove();
  };
}

/** Words that change in place: the old ones go out of focus as the new ones come in. */
export function blend(el: HTMLElement, was: string) {
  const now = el.textContent ?? "";
  el.parentElement!.querySelector("[data-was]")?.remove();
  const worked = /^(Saved|Copied)/.test(now) && /(…|\.\.\.)$|^Copy/.test(was);
  if (worked) pulse(el.closest("button"));
  const gone = document.createElement("span");
  gone.textContent = was;
  gone.ariaHidden = "true";
  gone.dataset.was = "";
  el.after(gone);
  const blurred = still() ? { opacity: 0 } : { opacity: 0, filter: "blur(2px)", scale: "0.95" };
  const clear = still() ? { opacity: 1 } : { opacity: 1, filter: "blur(0)", scale: "1" };
  const options = { duration: still() ? STILL_MS : ms("--m-dur"), easing: token("--m-ease") };
  el.animate([blurred, clear], options);
  const done = () => gone.remove();
  gone.animate([clear, blurred], { ...options, duration: options.duration * OUT, fill: "forwards" }).finished.then(done, done);
}

/** A toggle's knob, longer in the direction it travels and back to a circle. Thinner as it gets longer, so it keeps its size. */
export function stretch(knob: Element | null) {
  if (!knob || still()) return;
  knob.animate([{ scale: "1" }, { scale: "1.12 0.893" }, { scale: "1" }], { duration: ms("--m-dur"), easing: token("--m-ease-move") });
}

/** Once, when something has worked. */
export function pulse(el: Element | null) {
  if (!el || still()) return;
  el.animate([{ scale: "1" }, { scale: "1.04" }, { scale: "1" }], { duration: ms("--m-dur-slow"), easing: token("--m-ease-move") });
}

/** For something that is only shown when it has worked, such as "Saved". */
export const pulsed = (el: HTMLElement | null) => pulse(el);

/**
 * For a list marked data-arriving. Its rows come in one after another the first
 * time; then the mark goes, so sorting or filtering never replays it.
 */
export function settle(list: HTMLElement | null) {
  if (!list) return;
  const t = setTimeout(() => list.removeAttribute("data-arriving"), 700);
  return () => clearTimeout(t);
}
