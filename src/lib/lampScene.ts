/**
 * The lamp on the sign-in screens: its chain, its light and the mist.
 * It only adds to a page that already works: without it the lamp is simply on.
 */

/** Set on the device once the lamp has been lit there. */
export const SEEN = "lamp-seen";

/** How long the lamp burns with nobody there. */
const IDLE_MS = 30_000;

/** Where the lamp sits in each picture, as fractions of its width and height, and how the picture is placed on the screen. */
const TALL = { w: 990, h: 1760, cx: 0.49908, cy: 0.16056, unit: 0.13754, bx: 0.46211, by: 0.14879, lift: -0.00061, slope: -0.35714, left: 0.25, top: 0 };
const WIDE = { w: 1760, h: 1100, cx: 0.3265, cy: 0.32489, unit: 0.09096, bx: 0.30514, by: 0.30283, lift: 0.06324, slope: -0.64706, left: 0.08, top: 0.6 };

const SEG = 14;
type Point = { x: number; y: number; px: number; py: number };
type Puff = { x: number; y: number; vx: number; vy: number; t: number; life: number; cloud: boolean; k: number; r: number; s: number; far: boolean; p: number };

/** `sleeps`: the lamp can be switched off, and goes off by itself. Otherwise it stays on and its chain only hangs there. */
export function startLamp(root: HTMLElement, sleeps: boolean): () => void {
  const find = <T extends Element>(name: string) => root.querySelector<T>(`[data-part="${name}"]`)!;
  const [scene, clip, main] = [find<HTMLElement>("scene"), find<HTMLElement>("clip"), find<HTMLElement>("main")];
  const [rope, mist] = [find<HTMLCanvasElement>("rope"), find<HTMLCanvasElement>("mist")];
  const cord = root.querySelector<HTMLButtonElement>('[data-part="cord"]');
  const hint = root.querySelector<HTMLElement>('[data-part="hint"]');
  const [rx, mx] = [rope.getContext("2d"), mist.getContext("2d")];
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const tall = matchMedia("(max-aspect-ratio: 1/1)");
  const off = new AbortController();
  const listen = { signal: off.signal };
  const remember = () => {
    try {
      localStorage.setItem(SEEN, "1");
    } catch {}
  };

  let on = root.dataset.lamp !== "off";
  /** A picture did not load: the lamp stays on, so the form can always be reached. */
  let broken = false;
  let [W, H, U, bulbX, bulbY] = [0, 0, 100, 0, 0];

  // ── The chain: a hanging rope of weighted points. It follows the hand, swings freely and winds back into the lamp. ──
  const art = new Image();
  let rope_: Point[] = [];
  let [restLength, ext, extSpeed, pulse] = [100, 0, 0, 0];
  let hold: { x: number; y: number } | null = null;
  let grab: { dx: number; dy: number; x: number; y: number; moved: boolean } | null = null;
  let clicked = false;
  let [endX, endY, topX, topY, originX, originY] = [0, 0, 0, 0, 0, 0];
  let [ropeFrame, ropeAt, owed, fittedU] = [0, 0, 0, 0];

  const hang = () => {
    ext = extSpeed = 0;
    rope_ = Array.from({ length: SEG + 1 }, (_, i) => {
      const y = topY + (restLength * i) / SEG;
      return { x: topX, y, px: topX, py: y };
    });
  };
  const simulate = (dt: number) => {
    const end = rope_[SEG];
    const gravity = restLength * 36;
    const damp = Math.exp(-1.7 * dt);
    if (hold) {
      const [X, Y] = [hold.x - topX, Math.max(hold.y - topY, 0.45 * restLength)];
      const x = Math.sign(X) * Math.min(Math.abs(X), Y * 1.1);
      const m = Math.min(1, (restLength + 60) / Math.hypot(x, Y));
      const f = 1 - Math.exp(-38 * dt);
      [end.px, end.py] = [end.x, end.y];
      end.x += (topX + x * m - end.x) * f;
      end.y += (topY + Y * m - end.y) * f;
      ext = Math.max(0, Math.hypot(end.x - topX, end.y - topY) - restLength);
      extSpeed = 0;
    } else if (pulse > 0) {
      pulse -= dt;
      ext += (30 - ext) * (1 - Math.exp(-30 * dt));
      extSpeed = 0;
    } else {
      extSpeed += (-300 * ext - 20 * extSpeed) * dt;
      ext += extSpeed * dt;
      if (ext < 0) ext = extSpeed = 0;
    }
    for (let i = 1; i <= SEG; i++) {
      const n = rope_[i];
      if (i === SEG && hold) continue;
      const [vx, vy] = [(n.x - n.px) * damp, (n.y - n.py) * damp];
      [n.px, n.py] = [n.x, n.y];
      n.x += vx;
      n.y += vy + gravity * dt * dt;
    }
    const link = (restLength + ext) / SEG;
    for (let k = 0; k < 14; k++)
      for (let i = 0; i < SEG; i++) {
        const [a, b] = [rope_[i], rope_[i + 1]];
        const wa = i ? 1 : 0;
        const wb = i + 1 < SEG ? 1 : hold ? 0 : 0.06;
        const [X, Y] = [b.x - a.x, b.y - a.y];
        const d = Math.hypot(X, Y) || 1;
        if (d < link && hold) continue;
        const q = (d - link) / d / (wa + wb || 1);
        a.x += X * q * wa;
        a.y += Y * q * wa;
        b.x -= X * q * wb;
        b.y -= Y * q * wb;
      }
  };
  /** The point `s` pixels up the chain from its weight; carries on straight above the lamp's rim. */
  const along = (s: number) => {
    for (let i = SEG; ; i--) {
      const [a, b] = [rope_[i], rope_[i - 1]];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1e-6;
      if (s <= d || i === 1) {
        const t = s / d;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, r: Math.atan2(a.x - b.x, a.y - b.y) };
      }
      s -= d;
    }
  };
  const sharp = () => Math.min(devicePixelRatio || 1, 2);
  const paintRope = () => {
    if (!rx || !art.naturalWidth || !rope_.length) return;
    const [d, k] = [sharp(), U / 400];
    rx.setTransform(1, 0, 0, 1, 0, 0);
    rx.clearRect(0, 0, rope.width, rope.height);
    const put = (p: { x: number; y: number; r: number }, from: number, height: number, centre: number) => {
      rx.setTransform(d, 0, 0, d, (p.x - originX) * d, (p.y - originY) * d);
      rx.rotate(-p.r);
      rx.drawImage(art, 0, from, 120, height, -60 * k, -centre * k, 120 * k, height * k);
    };
    const end = rope_[SEG];
    const neck = along(0.28 * U);
    for (let s = 0.29 * U; s < restLength + ext + 0.1 * U; s += 0.05 * U) put(along(s), 522, 20.6, 10.3);
    put({ x: end.x, y: end.y, r: Math.atan2(end.x - neck.x, end.y - neck.y) }, 1050, 190, 114);
    if (cord) cord.style.transform = `translate(${end.x - endX}px,${end.y - endY}px)`;
  };
  const swing = (t: number) => {
    owed += Math.min(0.05, (t - ropeAt) / 1000);
    ropeAt = t;
    for (; owed >= 1 / 240; owed -= 1 / 240) simulate(1 / 240);
    if (hold && !clicked && ext > 18) {
      clicked = true;
      toggle();
    }
    paintRope();
    const [end, mid] = [rope_[SEG], rope_[SEG / 2]];
    const speed = Math.max(Math.hypot(end.x - end.px, end.y - end.py), Math.hypot(mid.x - mid.px, mid.y - mid.py)) * 240;
    const settled = !hold && pulse <= 0 && ext < 0.05 && speed < 2.5 && Math.abs(end.x - topX) < 0.35;
    if (settled) for (const n of rope_) [n.px, n.py] = [n.x, n.y];
    ropeFrame = settled ? 0 : requestAnimationFrame(swing);
  };
  const wake = () => {
    if (ropeFrame) return;
    ropeAt = performance.now();
    owed = 0;
    ropeFrame = requestAnimationFrame(swing);
  };
  const nudge = (v: number) => rope_.forEach((n, i) => (n.px -= ((v / 240) * i) / SEG));

  // ── Mist ──
  const puffs = [0, 1, 2].map(() => document.createElement("canvas"));
  const dot = document.createElement("canvas");
  let mistBits: Puff[] = [];
  let [mistFrame, mistAt, burst] = [0, 0, 0];
  const tint = () => {
    const colour = getComputedStyle(root).getPropertyValue("--g").trim().split(/\s+/).join(",");
    const blob = (c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      for (const [at, v] of [[0, 1], [0.4, 0.5], [0.75, 0.12], [1, 0]]) g.addColorStop(at, `rgba(${colour},${alpha * v})`);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const puff of puffs) {
      puff.width = puff.height = 256;
      const c = puff.getContext("2d");
      if (!c) return;
      for (let i = 0; i < 26; i++) {
        const [a, d] = [Math.random() * 6.3, Math.random() * 62];
        blob(c, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 26 + Math.random() * 40, 0.1);
      }
    }
    dot.width = dot.height = 32;
    const c = dot.getContext("2d");
    if (!c) return;
    blob(c, 16, 16, 16, 0.9);
    blob(c, 16, 16, 7, 1);
  };
  const emit = (fast: boolean) => {
    const R = Math.random;
    const cloud = R() < 0.3;
    const far = R() < 0.06;
    const angle = 0.95 + (R() + R() - 1) * 0.62;
    const v = (fast ? 1.6 + R() * 5.5 : 0.3 + R() * 0.9) * U;
    const across = (R() - 0.5) * 1.3 * U;
    mistBits.push({
      x: bulbX + 0.35 * U + across * 0.8, y: bulbY + 0.4 * U - across * 0.6, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      t: 0, life: cloud ? 3 + R() * 4 : 3 + R() * 6, cloud, far, k: Math.floor(R() * 3), r: R() * 6.3, p: R() * 6.3,
      s: cloud ? (0.35 + R() * 0.5) * U : far ? 3 + R() * 4 : 0.7 + R() * 1.5,
    });
  };
  const drift = (t: number) => {
    if (!mx) return;
    const dt = Math.min(0.05, (t - mistAt) / 1000);
    mistAt = t;
    if (burst > 0) {
      burst -= dt;
      for (let i = 0; i < 10; i++) emit(true);
    } else if (on && mistBits.length < 260 && Math.random() < dt * 34) emit(false);
    mx.clearRect(0, 0, W, H);
    mx.globalCompositeOperation = "screen";
    mistBits = mistBits.filter((q) => (q.t += dt * (on ? 1 : 3)) < q.life);
    for (const q of mistBits) {
      const f = Math.exp(-1.7 * dt);
      const u = q.t / q.life;
      q.vx = q.vx * f + (Math.sin(q.t * 1.1 + q.p + q.y * 0.007) * 14 + 6) * dt;
      q.vy = q.vy * f + (Math.cos(q.t * 0.9 + q.p + q.x * 0.007) * 14 - 7) * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const z = q.cloud ? q.s * (1 + u * 2.2) : q.s * 1.6;
      mx.globalAlpha = Math.min(1, q.t * 5) * (1 - u) ** 1.4 * (q.cloud ? 0.2 : q.far ? 0.3 : 0.5 + 0.4 * Math.sin(q.t * 3 + q.p));
      if (q.cloud) {
        mx.save();
        mx.translate(q.x, q.y);
        mx.rotate(q.r + q.t * 0.12);
        mx.drawImage(puffs[q.k], -z, -z, z * 2, z * 2);
        mx.restore();
      } else mx.drawImage(dot, q.x - z, q.y - z, z * 2, z * 2);
    }
    mx.globalAlpha = 1;
    mistFrame = on || mistBits.length ? requestAnimationFrame(drift) : 0;
  };
  const spray = (seconds: number) => {
    if (still.matches) return;
    burst = seconds;
    if (mistFrame) return;
    mistAt = performance.now();
    mistFrame = requestAnimationFrame(drift);
  };

  // ── The lamp ──
  const signingIn = () => main.querySelector('[type="submit"]:disabled') !== null;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const stir = () => {
    clearTimeout(idle);
    if (on && sleeps && !broken) idle = setTimeout(() => (signingIn() ? stir() : light(false)), IDLE_MS);
  };
  const light = (next: boolean) => {
    if (next === on) return;
    // Focus cannot stay on something hidden: it waits on the chain.
    if (!next && main.contains(document.activeElement)) cord?.focus({ preventScroll: true });
    on = next;
    root.dataset.lamp = on ? "on" : "off";
    root.dataset.struck = "";
    cord?.setAttribute("aria-checked", String(on));
    if (on) {
      remember();
      spray(0.4);
    }
    stir();
  };
  const toggle = () => {
    if (on && (broken || signingIn())) return;
    light(!on);
    // To the first box still empty; on a phone that would bring the keyboard up over the lamp.
    if (on && matchMedia("(pointer: fine)").matches)
      [...main.querySelectorAll<HTMLInputElement>("input:not([type=hidden])")].find((i) => !i.value)?.focus({ preventScroll: true });
  };
  const tug = () => {
    toggle();
    if (still.matches) return;
    pulse = 0.13;
    nudge((Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 50));
    wake();
  };

  const fit = () => {
    const v = tall.matches ? TALL : WIDE;
    [W, H] = [scene.clientWidth, scene.clientHeight];
    const s = Math.max(W / v.w, H / v.h);
    const [w, h] = [v.w * s, v.h * s];
    const [left, top] = [(W - w) * v.left, (H - h) * v.top];
    U = v.unit * w;
    [bulbX, bulbY] = [left + v.bx * w, top + v.by * h];
    const [X, Y] = [left + v.cx * w, top + v.cy * h];
    // The chain runs up inside the shade; the clip follows the slanted rim, so it always comes out of the lamp.
    const half = 0.95 * (1.8 * U + 60) + 0.2 * U;
    const slant = 0.15 * v.slope * U;
    const rim = 0.5 * U - v.lift * U;
    const [cw, ch, d] = [2 * half, 2.45 * U + 80, sharp()];
    [originX, originY] = [X - half, Y - 0.5 * U];
    Object.assign(clip.style, {
      left: `${originX}px`, top: `${originY}px`, width: `${cw}px`, height: `${ch}px`,
      clipPath: `polygon(0 ${rim - slant}px,${half - 0.15 * U}px ${rim - slant}px,${half + 0.15 * U}px ${rim + slant}px,100% ${rim + slant}px,100% 100%,0 100%)`,
    });
    [rope.width, rope.height] = [cw * d, ch * d];
    topX = endX = X;
    topY = Y - v.lift * U - 0.05 * U;
    endY = Y + 1.68 * U;
    restLength = endY - topY;
    if (fittedU !== U || !hold) hang();
    fittedU = U;
    paintRope();
    if (cord) Object.assign(cord.style, { left: `${X}px`, top: `${endY}px` });
    if (hint) Object.assign(hint.style, { left: `${X}px`, top: `${Y + 1.95 * U}px` });
    // On a tall screen the form starts below the chain.
    main.style.paddingTop = tall.matches ? `${Math.max(0.44 * H, Y + 1.95 * U + 12)}px` : "";
    [mist.width, mist.height] = [W * d, H * d];
    mx?.setTransform(d, 0, 0, d, 0, 0);
  };

  const at = (e: PointerEvent) => {
    const box = scene.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const drop = () => {
    if (!grab) return;
    const tapped = !grab.moved;
    grab = hold = null;
    if (tapped) tug();
    else if (still.matches) {
      hang();
      paintRope();
    } else wake();
  };
  cord?.addEventListener("pointerdown", (e) => {
    const [p, end] = [at(e), rope_[SEG]];
    grab = { dx: end.x - p.x, dy: end.y - p.y, x: p.x, y: p.y, moved: false };
    clicked = false;
    cord.setPointerCapture(e.pointerId);
  }, listen);
  cord?.addEventListener("pointermove", (e) => {
    if (!grab) return;
    const p = at(e);
    if (!grab.moved && Math.hypot(p.x - grab.x, p.y - grab.y) < 4) return;
    grab.moved = true;
    hold = { x: p.x + grab.dx, y: p.y + grab.dy };
    wake();
  }, listen);
  cord?.addEventListener("pointerup", drop, listen);
  cord?.addEventListener("pointercancel", () => {
    if (grab) grab.moved = true;
    drop();
  }, listen);
  // The keyboard and screen readers click without a pointer.
  cord?.addEventListener("click", (e) => e.detail === 0 && tug(), listen);

  const fail = () => {
    broken = true;
    light(true);
  };
  for (const img of scene.querySelectorAll("img")) {
    const lost = () => {
      img.style.visibility = "hidden";
      fail();
    };
    if (img.complete && !img.naturalWidth) lost();
    img.addEventListener("error", lost, listen);
  }
  art.onload = paintRope;
  art.onerror = fail;
  art.src = "/lamp/chain.png";

  for (const move of ["pointermove", "pointerdown", "touchmove", "wheel", "scroll", "keydown", "input"])
    window.addEventListener(move, stir, { capture: true, passive: true, signal: off.signal });
  const size = new ResizeObserver(fit);
  size.observe(scene);

  cord?.setAttribute("aria-checked", String(on));
  root.dataset.ready = "";
  fit();
  tint();
  if (on) {
    if (sleeps) remember();
    spray(0);
  }
  if (!still.matches) {
    nudge(70);
    wake();
  }
  stir();

  return () => {
    off.abort();
    size.disconnect();
    clearTimeout(idle);
    cancelAnimationFrame(ropeFrame);
    cancelAnimationFrame(mistFrame);
    art.onload = art.onerror = null;
  };
}
