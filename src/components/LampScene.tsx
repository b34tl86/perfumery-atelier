"use client";

import { useLayoutEffect, useRef } from "react";
import { SEEN, startLamp } from "@/lib/lampScene";

/**
 * Runs while the page is still being read, so nothing flashes: the lamp is off
 * until it has been lit once on this device. The form is only ever hidden from
 * here, and comes back by itself if the rest of the page's script never arrives.
 */
const OFF_AT_FIRST = `(function(r){try{if(!localStorage.getItem("${SEEN}")){r.dataset.lamp="off";setTimeout(function(){if(!("ready" in r.dataset))r.dataset.lamp="on"},5000)}}catch(e){}})(document.currentScript.parentNode)`;

function Desk({ lit }: { lit: "on" | "off" }) {
  return (
    <picture>
      <source media="(max-aspect-ratio: 1/1)" srcSet={`/lamp/phone-${lit}.jpg`} />
      <img src={`/lamp/desk-${lit}.jpg`} alt="" fetchPriority="high" />
    </picture>
  );
}

/** The perfumer's desk behind every screen before sign-in. `sleeps`: the lamp can be off, and the form with it. */
export function LampScene({ sleeps, children }: { sleeps: boolean; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    // Reached from inside the app the script above does not run, so the same is done here.
    if (sleeps && !("ready" in el.dataset)) {
      try {
        if (!localStorage.getItem(SEEN)) el.dataset.lamp = "off";
      } catch {}
    }
    return startLamp(el, sleeps);
  }, [sleeps]);

  return (
    // The script and the lamp write to these attributes, so React leaves them alone.
    <div ref={root} className="lamp" data-scheme="dark" data-lamp="on" suppressHydrationWarning>
      {sleeps && (
        <script type={typeof window === "undefined" ? undefined : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: OFF_AT_FIRST }} />
      )}
      <div className="lamp-hold">
        <div data-part="scene" className="lamp-scene">
          <Desk lit="off" />
          <div className="lamp-lit">
            <Desk lit="on" />
          </div>
          <div data-part="clip" className="lamp-clip">
            <canvas data-part="rope" aria-hidden="true" />
          </div>
          <canvas data-part="mist" className="lamp-mist" aria-hidden="true" />
          {sleeps && (
            <>
              <span data-part="hint" id="lamp-hint" className="lamp-hint">
                Pull the chain
              </span>
              <button data-part="cord" type="button" role="switch" aria-checked="true" aria-label="Lamp" aria-describedby="lamp-hint" className="lamp-cord" suppressHydrationWarning />
            </>
          )}
        </div>
      </div>
      <div data-part="main" className="lamp-main">
        {children}
      </div>
    </div>
  );
}
