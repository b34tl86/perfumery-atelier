const fs = require('fs');
const file = 'src/components/DashboardSearch.tsx';
let content = fs.readFileSync(file, 'utf8');

const ownPillsDef = `
function OwnPills({
  value,
  onChange,
  counts,
}: {
  value: string;
  onChange: (v: string) => void;
  counts: { all: number; owned: number; wishlist: number };
}) {
  const options = [
    { key: "", label: "All", count: counts.all },
    { key: "owned", label: "Owned", count: counts.owned },
    { key: "wishlist", label: "Wishlist", count: counts.wishlist },
  ];
  return (
    <div className="flex gap-1">
      {options.map((o) => {
        const on = value === o.key;
        return (
          <button
            key={o.key || "all"}
            onClick={() => onChange(o.key)}
            aria-pressed={on}
            className={\`rounded border px-2 py-0.5 text-[10px] uppercase tracking-wide transition-colors \${
              on
                ? "border-ink-500 bg-ink-700 text-bright"
                : "border-ink-700 bg-ink-850 text-mute hover:text-dim"
            }\`}
          >
            {o.label} <span className="ml-1 opacity-50">{o.count}</span>
          </button>
        );
      })}
    </div>
  );
}
`;

content = content.replace('function NotePills({', ownPillsDef + '\nfunction NotePills({');

content = content.replace(
  'const [note, setNote] = useState("");',
  'const [note, setNote] = useState("");\n  const [own, setOwn] = useState("");'
);

const noteCountsReplace = `  const ownCounts = useMemo(() => {
    const c = { all: ingredients.length, owned: 0, wishlist: 0 };
    for (const i of ingredients) {
      if (i.owned) c.owned++;
      else c.wishlist++;
    }
    return c;
  }, [ingredients]);

  const noteCounts = useMemo(() => {`;

content = content.replace('  const noteCounts = useMemo(() => {', noteCountsReplace);

const filterReplace = `    return ingredients
      .filter((i) => {
        if (own === "owned" && !i.owned) return false;
        if (own === "wishlist" && i.owned) return false;
        if (note && i.note !== note) return false;`;

content = content.replace(/    return ingredients\n      \.filter\(\(i\) => {\n        if \(note && i\.note !== note\) return false;/g, filterReplace);

const rightPropReplace = `        right={
          <div className="flex gap-2">
            <OwnPills value={own} onChange={setOwn} counts={ownCounts} />
            <NotePills value={note} onChange={setNote} counts={noteCounts} />
          </div>
        }`;

content = content.replace(/        right={<NotePills value={note} onChange={setNote} counts={noteCounts} \/>}/g, rightPropReplace);

fs.writeFileSync(file, content);
