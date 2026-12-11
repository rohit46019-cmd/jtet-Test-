const fs = require('fs');
let code = fs.readFileSync('server/aiService.ts', 'utf-8');

code = code.replace(
  /const keys = getAvailableKeys\(customKeys\);\n  const { ai } = getAiInstance\(keys\);/,
  'const keys = getAvailableKeys(customKeys);'
);

code = code.replace(
  /const response = await generateWithFallback\(ai, params\);\n\n  const text = response\.text;/,
  `const data = await executeWithRetry(async (ai) => {
    const response = await generateWithFallback(ai, params);
    return response.text;
  });
  const text = data;`
);

code = code.replace(
  /export async function askAiTutor\([\s\S]*?\) {[\s\S]*?const keys = getAvailableKeys\(customKeys\);[\s\S]*?const response = await generateWithFallback\(ai, params\);\n\n  return response\.text \|\| "I'm sorry, I couldn't generate a response.";\n}/,
  `export async function askAiTutor(
  question: any,
  doubt: string,
  customKeys?: string[]
) {
  const keys = getAvailableKeys(customKeys);
  const prompt = \`
You are an expert AI tutor. A student has a doubt about a specific question.
Provide a clear, pedagogical, and encouraging explanation. Use formatting (bolding, bullet points).

Question Context:
Question: \${question.question}
Options: \${question.options.join(', ')}
Correct Answer: \${question.options[question.correctAnswerIndex]}
Original Explanation: \${question.explanation}

Student's Doubt: \${doubt}
\`;

  const params: any = {
    model: PRIMARY_MODEL,
    contents: prompt,
    config: {
      temperature: 0.7
    }
  };

  const data = await executeWithRetry(async (ai) => {
    const response = await generateWithFallback(ai, params);
    return response.text;
  });

  return data || "I'm sorry, I couldn't generate a response.";
}`
);

fs.writeFileSync('server/aiService.ts', code);
console.log('Patched');
