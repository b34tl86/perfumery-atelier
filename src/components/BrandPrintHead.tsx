"use client";

import { useEffect } from "react";
import { brandAssetUrl } from "@/lib/brandAssets";

/** The print font and logo for a sheet printed from the screen. Both show only under @media print. */
export function BrandPrintHead({ fontId, logoId }: { fontId: string | null; logoId: string | null }) {
  // The font is used only in print, so the browser would not fetch it before window.print(): ask for it now.
  useEffect(() => {
    if (fontId) document.fonts.load('12px "Atelier Print"').catch(() => {}); // a font that fails prints in the system font
  }, [fontId]);
  if (!fontId && !logoId) return null;
  return (
    <>
      {fontId && (
        <style>{`@font-face { font-family: "Atelier Print"; src: url("${brandAssetUrl(fontId)}"); }
@media print { body, body * { font-family: "Atelier Print", system-ui, sans-serif; } }`}</style>
      )}
      {logoId && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brandAssetUrl(logoId)} alt="" className="print-only" style={{ height: "12mm" }} />
      )}
    </>
  );
}
