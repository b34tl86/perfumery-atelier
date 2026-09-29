const fs = require('fs');
let code = fs.readFileSync('src/app/ingredients/page.tsx', 'utf8');

code = code.replace(
  'import { listIngredients, getSettings } from "@/db/queries";',
  'import { listIngredients, getSettings } from "@/db/queries";\nimport { getRates } from "@/lib/fx";'
);

code = code.replace(
  'const [ingredients, settings, { open, new: isNew, own }] = await Promise.all([',
  'const [ingredients, settings, rates, { open, new: isNew, own }] = await Promise.all(['
);

code = code.replace(
  'getSettings(),',
  'getSettings(),\n    getRates(),'
);

code = code.replace(
  'tableRowsPerPage={settings.tableRowsPerPage}',
  'tableRowsPerPage={settings.tableRowsPerPage}\n      rates={rates}'
);

fs.writeFileSync('src/app/ingredients/page.tsx', code);
