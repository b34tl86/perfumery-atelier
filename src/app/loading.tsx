import { MenuWait } from "@/components/MenuWait";

/** Shown while a page's data is read. */
export default function Loading() {
  return (
    <>
      {/* Without JavaScript this is as far as any page gets: a script puts the real one in place. */}
      <noscript>
        <p className="mb-4 text-bright">This page needs JavaScript. Turn it on, then open the page again.</p>
      </noscript>
      <MenuWait />
    </>
  );
}
