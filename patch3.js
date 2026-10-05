const fs = require('fs');
const file = 'src/components/DashboardSearch.tsx';
let content = fs.readFileSync(file, 'utf8');

const rightPropOld = `        right={
          <div className="flex gap-2">
            <OwnPills value={own} onChange={setOwn} counts={ownCounts} />
            <NotePills value={note} onChange={setNote} counts={noteCounts} />
          </div>
        }`;

const rightPropNew = `        right={<NotePills value={note} onChange={setNote} counts={noteCounts} />}`;

content = content.replace(rightPropOld, rightPropNew);

const filtersOld = `          <div className="w-32">
            <select value={avail} onChange={(e) => setAvail(e.target.value)}>
              <option value="">Any stock</option>
              <option value="ok">In stock</option>
              <option value="low">Low</option>
              <option value="out">Out of stock</option>
            </select>
          </div>`;

const filtersNew = `          <div className="w-32">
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
          </div>`;

content = content.replace(filtersOld, filtersNew);

fs.writeFileSync(file, content);
