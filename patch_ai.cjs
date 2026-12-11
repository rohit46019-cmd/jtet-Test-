const fs = require('fs');

let summaryCode = fs.readFileSync('components/TestSummary.tsx', 'utf-8');
summaryCode = summaryCode.replace('Share2', 'Share2, BookOpen');
fs.writeFileSync('components/TestSummary.tsx', summaryCode);

let aiCode = fs.readFileSync('server/aiService.ts', 'utf-8');
aiCode = aiCode.replace(/getActiveKeys/g, 'getAvailableKeys');
aiCode = aiCode.replace(/initializeGenAi/g, 'getAiInstance');
aiCode = aiCode.replace(/QUIZ_SCHEMA/g, 'QUIZ_RESPONSE_SCHEMA');
aiCode = aiCode.replace(/response\.text\(\)/g, 'response.text');
fs.writeFileSync('server/aiService.ts', aiCode);

console.log("Patched");
