const fs = require('fs');
let code = fs.readFileSync('src/components/MaterialModal.tsx', 'utf8');

// I need to add rates to the props of MaterialModal
code = code.replace(
  'shoppingMode = false,\n}: {',
  'shoppingMode = false,\n  rates,\n}: {'
);
code = code.replace(
  'shoppingMode?: boolean;\n}) {',
  'shoppingMode?: boolean;\n  rates?: any;\n}) {'
);

// Fix the calculation
code = code.replace(
  'const preferred = preferredRaw ? {\n    ...preferredRaw,\n    pricePerG: (preferredRaw.sourceAmount && preferredRaw.packSizeG && preferredRaw.packSizeG > 0)\n      ? (preferredRaw.sourceAmount / preferredRaw.packSizeG)\n      : (preferredRaw.sourceAmount ?? preferredRaw.pricePerG)\n  } : undefined;',
  `const preferred = preferredRaw ? (() => {
    let raw = preferredRaw.sourceAmount ?? preferredRaw.pricePerG;
    const cur = preferredRaw.sourceCurrency || "AED";
    let aed = raw;
    if (rates && cur !== "AED" && rates[cur]) {
      aed = raw * rates[cur];
    }
    return {
      ...preferredRaw,
      pricePerG: (preferredRaw.packSizeG && preferredRaw.packSizeG > 0)
        ? (aed / preferredRaw.packSizeG)
        : aed
    };
  })() : undefined;`
);

fs.writeFileSync('src/components/MaterialModal.tsx', code);
