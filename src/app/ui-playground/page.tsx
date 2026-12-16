import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { Button, Tag, StatusTag, NoteTag, Meter, Panel, PyramidBar } from "@/components/ui";

export default async function UIPlayground() {
  // A design sandbox for development; the live site does not serve it.
  if (process.env.NODE_ENV === "production") notFound();
  await requireSession();
  return (
    <div className="p-8 space-y-8 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-bright">Dense UI Component Playground</h1>
      <p className="text-mute text-sm">A fast, inline sandbox to verify design system constraints.</p>

      <Panel title="Buttons">
        <div className="p-4 flex gap-4 items-center">
          <Button variant="primary">Primary</Button>
          <Button variant="danger">Danger</Button>
          <Button>Secondary / Default</Button>
        </div>
      </Panel>

      <Panel title="Badges & Tags">
        <div className="p-4 flex gap-4 items-center flex-wrap">
          <Tag>Default Tag</Tag>
          <StatusTag status="concept" />
          <StatusTag status="trial" />
          <StatusTag status="approved" />
          <NoteTag note="top" />
          <NoteTag note="heart" />
          <NoteTag note="base" />
        </div>
      </Panel>

      <Panel title="Data Vis (Compact)">
        <div className="p-4 space-y-4 max-w-sm">
          <div>
             <label className="text-xs text-mute block mb-1">Meters (OK, Warn, Danger)</label>
             <div className="space-y-2">
               <Meter value={20} max={100} tone="ok" />
               <Meter value={80} max={100} tone="warn" />
               <Meter value={95} max={100} tone="danger" />
             </div>
          </div>
          <div>
             <label className="text-xs text-mute block mb-1">PyramidBar</label>
             <PyramidBar pyramid={{ top: 20, heart: 50, base: 30 }} height={8} />
          </div>
        </div>
      </Panel>
    </div>
  );
}
