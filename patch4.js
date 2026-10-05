const fs = require('fs');
const file = 'src/lib/materialDraft.ts';
let content = fs.readFileSync(file, 'utf8');

const target1 = "  const ifraLimit = i?.ifraLimit != null && i.ifraLimit > 0 ? i.ifraLimit : null;\n  return {";
const replacement1 = \`  const ifraLimit = i?.ifraLimit != null && i.ifraLimit > 0 ? i.ifraLimit : null;

  let draftPrice = i?.priceOriginal ?? i?.pricePerG ?? 0;
  if (i?.suppliers && i.suppliers.length > 0) {
    const preferred = i.suppliers.find((o) => o.preferred) ?? i.suppliers[0];
    if (preferred.packSizeG && preferred.packSizeG > 0) {
      const raw = preferred.sourceAmount ?? preferred.pricePerG ?? 0;
      draftPrice = raw / preferred.packSizeG;
    }
  }

  return {\`;

content = content.replace(target1, replacement1);

const target2 = "pricePerG: text(i?.priceOriginal ?? i?.pricePerG ?? 0),";
const replacement2 = "pricePerG: text(draftPrice),";

content = content.replace(target2, replacement2);

fs.writeFileSync(file, content);
