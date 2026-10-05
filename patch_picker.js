const fs = require('fs');
const file = 'src/components/ComponentPicker.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Imports
content = content.replace(
  'import { labelize } from "@/lib/format";',
  'import { labelize, FAMILIES } from "@/lib/format";'
);

// 2. State
const stateFind = '  const [custom, setCustom] = useState(false);';
const stateReplace = \`  const [custom, setCustom] = useState(false);
  const [filterNote, setFilterNote] = useState("");
  const [filterFamily, setFilterFamily] = useState("");
  const [filterStock, setFilterStock] = useState("");\`;
content = content.replace(stateFind, stateReplace);

// 3. Choices filter
const choicesFind = \`    return [
      ...accords
        .filter((a) => !a.deletedAt)
        .map((a) => ({
          kind: "accord" as const,
          id: a.id,
          name: a.name,
          detail: \`accord · \${labelize(a.family)}\`,
          strengths: [],
          defaultDilution: null,
        })),
      ...ingredients
        .map((i) => ({
          kind: "ingredient" as const,
          id: i.id,
          name: i.name,
          detail: [
            i.synonym,
            i.maker,
            i.cas,
            i.note && i.family ? \`\${labelize(i.note)} · \${labelize(i.family)}\` : labelize(i.family),
            i.owned && i.stockG > 0 ? \`\${i.stockG}g\` : "missing",
          ]
            .filter(Boolean)
            .join(" · "),
          strengths: strengthsOf(i),
          defaultDilution: 100,
        })),
    ];
  }, [ingredients, accords]);\`;

const choicesReplace = \`    return [
      ...accords
        .filter((a) => !a.deletedAt)
        .filter((a) => {
          if (filterNote) return false; // Accords have no note
          if (filterFamily && a.family !== filterFamily) return false;
          if (filterStock === "in") return false; // Accords are just recipes
          if (filterStock === "missing") return false;
          return true;
        })
        .map((a) => ({
          kind: "accord" as const,
          id: a.id,
          name: a.name,
          detail: \`accord · \${labelize(a.family)}\`,
          strengths: [],
          defaultDilution: null,
        })),
      ...ingredients
        .filter((i) => {
          if (filterNote && i.note !== filterNote) return false;
          if (filterFamily && i.family !== filterFamily) return false;
          if (filterStock === "in" && (!i.owned || i.stockG <= 0)) return false;
          if (filterStock === "missing" && (i.owned && i.stockG > 0)) return false;
          return true;
        })
        .map((i) => ({
          kind: "ingredient" as const,
          id: i.id,
          name: i.name,
          detail: [
            i.synonym,
            i.maker,
            i.cas,
            i.note && i.family ? \`\${labelize(i.note)} · \${labelize(i.family)}\` : labelize(i.family),
            i.owned && i.stockG > 0 ? \`\${i.stockG}g\` : "missing",
          ]
            .filter(Boolean)
            .join(" · "),
          strengths: strengthsOf(i),
          defaultDilution: 100,
        })),
    ];
  }, [ingredients, accords, filterNote, filterFamily, filterStock]);\`;
content = content.replace(choicesFind, choicesReplace);

// 4. UI
const uiFind = \`  return (
    <div className="flex flex-wrap items-end gap-2">\`;

const uiReplace = \`  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <select
          value={filterNote}
          onChange={(e) => { setFilterNote(e.target.value); setCursor(0); }}
          className="px-2 py-1 rounded bg-ink-900 border border-ink-700 max-w-[110px]"
        >
          <option value="">Any pyramid</option>
          <option value="top">Top</option>
          <option value="heart">Heart</option>
          <option value="base">Base</option>
        </select>
        <select
          value={filterFamily}
          onChange={(e) => { setFilterFamily(e.target.value); setCursor(0); }}
          className="px-2 py-1 rounded bg-ink-900 border border-ink-700 max-w-[120px]"
        >
          <option value="">Any family</option>
          {FAMILIES.map((f) => (
            <option key={f} value={f}>
              {labelize(f)}
            </option>
          ))}
        </select>
        <select
          value={filterStock}
          onChange={(e) => { setFilterStock(e.target.value); setCursor(0); }}
          className="px-2 py-1 rounded bg-ink-900 border border-ink-700 max-w-[120px]"
        >
          <option value="">Any stock</option>
          <option value="in">In stock</option>
          <option value="missing">Missing / To buy</option>
        </select>
      </div>
      <div className="flex flex-wrap items-end gap-2">\`;
content = content.replace(uiFind, uiReplace);

// 5. Close the wrapper div
content = content.replace('      </Button>\n    </div>\n  );\n}', '      </Button>\n    </div>\n    </div>\n  );\n}');

fs.writeFileSync(file, content);
