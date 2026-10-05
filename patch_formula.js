const fs = require('fs');
const file = 'src/components/FormulaBench.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Imports
// Check if FAMILIES is imported
if (!content.includes('FAMILIES')) {
  content = content.replace(
    'auditNote, convertToAed } from "@/lib/currency";',
    'auditNote, convertToAed } from "@/lib/currency";\nimport { FAMILIES } from "@/lib/format";'
  );
}

// 2. States
const stateAnchor = 'const [searchQuery, setSearchQuery] = useState("");\n  const [filterNote, setFilterNote] = useState("");\n  const [filterFamily, setFilterFamily] = useState("");\n  const [filterStock, setFilterStock] = useState("");\n';
content = content.replace('  const [weighing, setWeighing] = useState(false);', stateAnchor + '  const [weighing, setWeighing] = useState(false);');

// 3. UI
const uiFind = \`            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-ink-800 bg-ink-850/50 px-3 py-2 sm:px-4 sm:py-2.5">
              {/* left group: sorts */}\`;

const uiReplace = \`            <div className="flex flex-col gap-2 border-b border-ink-800 bg-ink-850/50 px-3 py-2 sm:px-4 sm:py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  placeholder="Search in formula..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-40 sm:w-48 rounded border border-ink-700 bg-ink-900 px-2 py-1 outline-none focus:border-jade"
                />
                <select
                  value={filterNote}
                  onChange={(e) => setFilterNote(e.target.value)}
                  className="rounded border border-ink-700 bg-ink-900 px-2 py-1 outline-none focus:border-jade"
                >
                  <option value="">Any pyramid</option>
                  <option value="top">Top</option>
                  <option value="heart">Heart</option>
                  <option value="base">Base</option>
                </select>
                <select
                  value={filterFamily}
                  onChange={(e) => setFilterFamily(e.target.value)}
                  className="rounded border border-ink-700 bg-ink-900 px-2 py-1 outline-none focus:border-jade"
                >
                  <option value="">Any family</option>
                  {FAMILIES.map(f => <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</option>)}
                </select>
                <select
                  value={filterStock}
                  onChange={(e) => setFilterStock(e.target.value)}
                  className="rounded border border-ink-700 bg-ink-900 px-2 py-1 outline-none focus:border-jade"
                >
                  <option value="">Any stock</option>
                  <option value="in">In stock</option>
                  <option value="missing">Missing / To buy</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              {/* left group: sorts */}\`;
content = content.replace(uiFind, uiReplace);

// 4. Map filtering
const mapFind = '{components.map((c, idx) => {';
const mapReplace = \`{components.map((c, idx) => ({ c, idx })).filter(({ c }) => {
                    const ing = c.kind === "ingredient" ? ingredients.find((i) => i.id === c.refId) : undefined;
                    const acc = c.kind === "accord" ? accords.find((a) => a.id === c.refId) : undefined;
                    const name = (ing?.name || acc?.name || "").toLowerCase();
                    const syn = (ing?.synonym || "").toLowerCase();
                    const cas = (ing?.cas || "").toLowerCase();
                    if (searchQuery) {
                      const q = searchQuery.toLowerCase();
                      if (!name.includes(q) && !syn.includes(q) && !cas.includes(q)) return false;
                    }
                    if (filterNote && ing && ing.note !== filterNote) return false;
                    if (filterNote && acc) return false;
                    if (filterFamily) {
                      if (ing && ing.family !== filterFamily) return false;
                      if (acc && acc.family !== filterFamily) return false;
                    }
                    if (filterStock === "in" && ing && (!ing.owned || ing.stockG <= 0)) return false;
                    if (filterStock === "in" && acc) return false; // accords don't have stock
                    if (filterStock === "missing" && ing && (ing.owned && ing.stockG > 0)) return false;
                    if (filterStock === "missing" && acc) return false;
                    return true;
                  }).map(({ c, idx }) => {\`;
content = content.replace(mapFind, mapReplace);

fs.writeFileSync(file, content);
