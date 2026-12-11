const fs = require('fs');
let code = fs.readFileSync('components/TestSolutionsPage.tsx', 'utf-8');
code = code.replace(/htmlContent \+= \\\`/g, 'htmlContent += `');
code = code.replace(/Q\\\$\\{idx/g, 'Q${idx');
code = code.replace(/\\$\\{isEnglish/g, '${isEnglish');
code = code.replace(/\\$\\{String.fromCharCode/g, '${String.fromCharCode');
code = code.replace(/\\$\\{q.explanation/g, '${q.explanation');
code = code.replace(/\\$\\{q.question/g, '${q.question');
code = code.replace(/\\$\\{q.options/g, '${q.options');
code = code.replace(/\\`/g, '`');

fs.writeFileSync('components/TestSolutionsPage.tsx', code);
console.log('Patched');
