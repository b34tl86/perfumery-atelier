const fs = require('fs');

function fixFile(file) {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace('export const maxDuration = 60;\n"use server";', '"use server";\nexport const maxDuration = 60;');
  fs.writeFileSync(file, content);
}

fixFile('src/app/actions/enrich.ts');
fixFile('src/app/actions/extract.ts');
