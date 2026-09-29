const fs = require('fs');

['src/app/formulas/page.tsx', 'src/app/accords/page.tsx'].forEach(file => {
  let code = fs.readFileSync(file, 'utf8');
  
  if (!code.includes('getRates')) {
    code = code.replace(
      'import { getBenchData } from "@/db/queries";',
      'import { getBenchData } from "@/db/queries";\nimport { getRates } from "@/lib/fx";'
    );
    
    code = code.replace(
      'getBenchData(),\n    searchParams,',
      'getBenchData(),\n    getRates(),\n    searchParams,'
    );
    
    // In FormulasPage
    if (code.includes('[{ formulas, ingredients, accords, settings }, params]')) {
      code = code.replace(
        'const [{ formulas, ingredients, accords, settings }, params] =',
        'const [{ formulas, ingredients, accords, settings }, rates, params] ='
      );
    }
    // In AccordsPage
    else if (code.includes('[{ formulas, accords, ingredients, settings }, { open, new: isNew }]')) {
      code = code.replace(
        'const [{ formulas, accords, ingredients, settings }, { open, new: isNew }] =',
        'const [{ formulas, accords, ingredients, settings }, rates, { open, new: isNew }] ='
      );
    }
    
    code = code.replace(
      'tableRowsPerPage={settings.tableRowsPerPage}',
      'tableRowsPerPage={settings.tableRowsPerPage}\n      rates={rates}'
    );
    
    fs.writeFileSync(file, code);
  }
});
