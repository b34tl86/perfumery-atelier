"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LIST_VIEWS, useLastView, type RowsPage } from "./compact-rows-store";
import { PageHeader } from "./ui";

/** Height on a phone, and on a wider screen, as the real one has: what follows then stays where it is. */
type Size = [phone: number, wide: number];
type List = { page: RowsPage; start?: "cards"; card: number; /** A picture leads the card. */ photo?: true; /** Its list is one card under another. */ lots?: true; /** Its cards bring a sort row, as they have no headings to sort by. */ sort?: true };
type Menu = { title: string; head: Size; body: ReactNode };

/** A flat block, still: nothing moves while waiting. */
const Bar = ({ className }: { className: string }) => <div className={`rounded-full bg-ink-700 ${className}`} />;

function Block({ size: [phone, wide], className = "ov-card", children }: { size: Size; className?: string; children?: ReactNode }) {
  return <div className={`${className} h-(--phone) min-[761px]:h-(--wide)`} style={{ "--phone": `${phone}px`, "--wide": `${wide}px` } as React.CSSProperties}>{children}</div>;
}

function Card({ height, photo }: { height: number; photo?: boolean }) {
  return (
    <div className="m-lot m-bevel-raised min-w-0" style={{ height }}>
      <div className="flex gap-3.5">
        {photo && <div className="h-20 w-20 shrink-0 rounded-[14px] bg-ink-700" />}
        <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
          <Bar className="h-4 w-3/5" />
          <Bar className="h-3 w-2/5" />
        </div>
      </div>
      <Bar className="mt-auto h-1.5 w-full" />
      <Bar className="h-3 w-1/3" />
    </div>
  );
}

const Cards = ({ height, photo }: { height: number; photo?: boolean }) => (
  <div className="m-cards">{Array.from({ length: 6 }, (_, k) => <Card key={k} height={height} photo={photo} />)}</div>
);

const Rows = () => (
  <div className="divide-y divide-ink-800">
    {Array.from({ length: 10 }, (_, k) => (
      <div key={k} className="flex h-[52px] items-center gap-6">
        <Bar className="h-3.5 w-2/5" />
        <Bar className="h-3 w-1/6" />
        <Bar className="ml-auto h-3 w-1/12" />
      </div>
    ))}
  </div>
);

/** The filters, then the cards or rows, in one container. */
function ListShape({ bar, tabs, list }: { bar: Size; tabs?: boolean; list: List }) {
  const [view] = useLastView(list.page, LIST_VIEWS, list.start ?? "list");
  const row = list.sort && view === "cards" ? 42 : 0;
  return (
    <div className="ov-card m-section min-w-0">
      {tabs && <div className="h-[38px] w-[min(100%,346px)] rounded-[12px] bg-ink-700" />}
      <Block size={[bar[0] + row, bar[1] + row]} className="m-toolbar" />
      {view === "cards" ? <Cards height={list.card} photo={list.photo} />
        : list.lots ? <div className="flex flex-col gap-3">{[0, 1, 2].map((k) => <Card key={k} height={132} />)}</div>
        : <Rows />}
    </div>
  );
}

const figures = <div className="m-kpis">{[0, 1, 2, 3].map((k) => <Block key={k} size={[106, 114]} />)}</div>;
const compare = (title: string): Menu => ({
  title, head: [109, 40],
  body: <><Block size={[198, 107]} className="m-toolbar" /><div className="ov-card m-section min-w-0"><Block size={[198, 77]} className="m-toolbar" /><Rows /></div></>,
});

/** Each menu's own shape, by its address. */
const MENUS: Record<string, Menu> = {
  "/": {
    title: "Bench", head: [143, 38],
    body: <><Block size={[1258, 482]} /><div className="bench-split"><Block size={[320, 640]} /><Block size={[320, 640]} /></div></>,
  },
  "/ingredients": { title: "Materials", head: [184, 40], body: <ListShape bar={[304, 77]} list={{ page: "materials", card: 232, photo: true, sort: true }} /> },
  "/shopping": { title: "Shopping", head: [88, 40], body: <>{figures}<Block size={[154, 123]} /><ListShape bar={[304, 77]} tabs list={{ page: "shopping", card: 252, photo: true, sort: true }} /></> },
  "/inspired-oils": { title: "Inspired oils", head: [136, 40], body: <ListShape bar={[223, 77]} list={{ page: "oils", card: 172 }} /> },
  "/formulas": { title: "Formulas", head: [136, 40], body: <>{figures}<ListShape bar={[346, 119]} list={{ page: "formulas", card: 232 }} /></> },
  "/accords": { title: "Accords", head: [136, 40], body: <ListShape bar={[304, 119]} list={{ page: "accords", start: "cards", card: 196 }} /> },
  "/formulas/compare": compare("Compare"),
  "/accords/compare": compare("Compare accords"),
  "/evaluations": { title: "Evaluations", head: [88, 40], body: <div className="ov-card m-section min-w-0"><Block size={[139, 77]} className="m-toolbar" /><Cards height={170} /></div> },
  "/production": { title: "Production", head: [157, 40], body: <ListShape bar={[181, 77]} list={{ page: "production", card: 300, lots: true }} /> },
  "/orders": { title: "Orders", head: [88, 40], body: <><div className="h-[38px] w-[min(100%,352px)] rounded-[12px] bg-ink-700" /><div className="max-sm:hidden">{figures}</div><ListShape bar={[139, 77]} tabs list={{ page: "orders", card: 116 }} /></> },
  "/finance": { title: "Finance", head: [88, 40], body: <><Block size={[230, 230]} />{figures}<Block size={[240, 240]} /><Block size={[320, 320]} /><div className="ov-card m-section min-w-0"><Block size={[139, 77]} className="m-toolbar" /><Rows /></div></> },
  "/labels": {
    title: "Labels", head: [82, 34],
    body: <><Block size={[133, 54]} /><div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[212px_minmax(0,1fr)_300px]"><Block size={[240, 470]} className="ov-card max-xl:hidden" /><Block size={[420, 650]} /><Block size={[320, 650]} /></div></>,
  },
  "/import": { title: "Import a formula", head: [61, 40], body: <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"><Block size={[260, 260]} className="rounded-[16px] border border-dashed border-ink-700" /><Block size={[260, 260]} /></div> },
  "/feeds": { title: "Feeds", head: [82, 34], body: <><Block size={[421, 362]} /><Block size={[200, 145]} /><div className="ov-card m-section min-w-0"><Rows /></div></> },
  "/deleted": { title: "Deleted items", head: [40, 40], body: <><Block size={[86, 47]} className="pt-1"><Bar className="h-3 w-4/5" /></Block><div className="ov-card m-section min-w-0"><Rows /></div></> },
  "/settings": { title: "Settings", head: [107, 86], body: <div className="m-settings"><div><Block size={[313, 420]} /><Block size={[313, 420]} /></div><div className="max-[1200px]:hidden"><Block size={[313, 300]} /><Block size={[313, 300]} /></div></div> },
};

/** Shown while a page's data is read: the shape of the menu being opened, so it fills in rather than jumps. */
export function MenuWait() {
  const menu = MENUS[usePathname()];
  if (!menu)
    return (
      <div role="status" aria-live="polite" className="space-y-4">
        <p className="text-dim">Loading…</p>
        <div aria-hidden className="space-y-4">
          <div className="ov-card h-14" />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="ov-card h-80" />
            <div className="ov-card h-80" />
          </div>
        </div>
      </div>
    );
  return (
    <div role="status" aria-live="polite" className="space-y-[18px]">
      <Block size={menu.head} className=""><PageHeader title={menu.title} meta="Loading…" /></Block>
      <div aria-hidden className="space-y-[18px]">{menu.body}</div>
    </div>
  );
}
