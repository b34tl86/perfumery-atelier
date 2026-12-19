import { brandAssetUrl } from "@/lib/brandAssets";

/** The print font and logo for a sheet printed from the screen. Both show only under @media print. */
export function BrandPrintHead({ fontId, logoId }: { fontId: string | null; logoId: string | null }) {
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
