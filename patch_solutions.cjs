const fs = require('fs');
let code = fs.readFileSync('components/TestSolutionsPage.tsx', 'utf-8');
code = code.replace(/\\\`/g, '`');
code = code.replace(/\\\$/g, '$');
fs.writeFileSync('components/TestSolutionsPage.tsx', code);
console.log('Patched');
