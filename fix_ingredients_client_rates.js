const fs = require('fs');
let code = fs.readFileSync('src/components/IngredientsClient.tsx', 'utf8');

code = code.replace(
  'tableRowsPerPage = 25,',
  'tableRowsPerPage = 25,\n  rates,'
);

code = code.replace(
  'tableRowsPerPage?: number;',
  'tableRowsPerPage?: number;\n  rates?: any;'
);

code = code.replace(
  '<MaterialModal',
  '<MaterialModal\n          rates={rates}'
);

fs.writeFileSync('src/components/IngredientsClient.tsx', code);
