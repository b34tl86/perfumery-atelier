const fs = require('fs');
const file = 'src/components/DashboardSearch.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Remove own state
content = content.replace('  const [own, setOwn] = useState("");\n', '');

// 2. Remove ownCounts
const ownCountsCode = \`  const ownCounts = useMemo(() => {
    const c = { all: ingredients.length, owned: 0, wishlist: 0 };
    for (const i of ingredients) {
      if (i.owned) c.owned++;
      else c.wishlist++;
    }
    return c;
  }, [ingredients]);\`;
content = content.replace(ownCountsCode, '');

// 3. Update filter logic
const oldFilter = \`    return ingredients
      .filter((i) => {
        if (own === "owned" && !i.owned) return false;
        if (own === "wishlist" && i.owned) return false;
        if (note && i.note !== note) return false;
        const out = i.stockG <= 0;
        const low = !out && i.stockG <= i.reorderG;
        if (avail === "out" && !out) return false;
        if (avail === "low" && !low) return false;
        if (avail === "ok" && (out || low)) return false;\`;

const newFilter = \`    return ingredients
      .filter((i) => {
        if (note && i.note !== note) return false;
        const isWishlist = !i.owned;
        const isOut = i.owned && i.stockG <= 0;
        const isLow = i.owned && !isOut && i.stockG <= i.reorderG;
        const isOk = i.owned && !isOut && !isLow;

        if (avail === "ok" && !isOk) return false;
        if (avail === "low" && !isLow) return false;
        if (avail === "tobuy" && !(isOut || isWishlist)) return false;\`;

content = content.replace(oldFilter, newFilter);

// 4. Update dependencies
content = content.replace(/}, \[ingredients, q, avail, note, own\]\);/g, '}, [ingredients, q, avail, note]);');

// 5. Update JSX
const oldJsx = \`          <div className="w-32">
            <select value={own} onChange={(e) => setOwn(e.target.value)}>
              <option value="">Any ownership</option>
              <option value="owned">Owned (\${ownCounts.owned})</option>
              <option value="wishlist">Wishlist (\${ownCounts.wishlist})</option>
            </select>
          </div>
          <div className="w-32">
            <select value={avail} onChange={(e) => setAvail(e.target.value)}>
              <option value="">Any stock</option>
              <option value="ok">In stock</option>
              <option value="low">Low</option>
              <option value="out">Out of stock</option>
            </select>
          </div>\`;

const newJsx = \`          <div className="w-32">
            <select value={avail} onChange={(e) => setAvail(e.target.value)}>
              <option value="">All</option>
              <option value="ok">In Stock</option>
              <option value="low">Low</option>
              <option value="tobuy">To Buy</option>
            </select>
          </div>\`;

content = content.replace(oldJsx, newJsx);

fs.writeFileSync(file, content);
