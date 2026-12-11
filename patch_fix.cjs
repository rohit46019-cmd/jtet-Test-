const fs = require('fs');
let code = fs.readFileSync('server/aiService.ts', 'utf-8');

// Fix QUIZ_RESPONSE_SCHEMA to { type: Type.OBJECT, properties: ... }
const schemaCode = `
const QUIZ_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            minItems: 4,
            maxItems: 4
          },
          correctAnswerIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING }
        },
        required: ["question", "options", "correctAnswerIndex", "explanation"]
      }
    }
  },
  required: ["title", "questions"]
};
`;

if (!code.includes('const QUIZ_RESPONSE_SCHEMA = {')) {
  code = code.replace("import crypto from 'crypto';", "import crypto from 'crypto';\n\n" + schemaCode);
}

// Fix askAiTutor
code = code.replace(
  /export async function askAiTutor\([\s\S]*?\} {[\s\S]*?return data \|\| "I'm sorry, I couldn't generate a response\.";\n\}/,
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


// Fix generateServerQuizFromImage
code = code.replace(
  /export async function generateServerQuizFromImage\([\s\S]*?const text = data;/m,
  `export async function generateServerQuizFromImage(
  base64Image: string,
  mimeType: string,
  prompt: string,
  count: number = 3,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[]
): Promise<QuizData> {
  const keys = getAvailableKeys(customKeys);

  const langInstruction = language.includes('Hindi') && language.includes('English')
    ? 'Return BOTH Hindi and English fields. The primary question/options/explanation should be in English, and you MUST populate questionHindi, optionsHindi, explanationHindi with pure Hindi translations, and questionEnglish, optionsEnglish, explanationEnglish with pure English.'
    : \`Generate the quiz primarily in \${language}.\`;

  const diffInstruction = difficulty === 'easy' ? 'Use simple concepts.' : difficulty === 'hard' ? 'Use complex, advanced concepts.' : 'Use standard concepts.';

  const finalPrompt = \`
You are an expert examiner. A user has uploaded an image (such as a chart, diagram, or text).
Generate a \${count}-question multiple choice quiz based entirely on the contents of the attached image.
Additional context from user: \${prompt}

Requirements:
- EXACTLY \${count} questions.
- \${langInstruction}
- \${diffInstruction}
- Each question must have 4 options.
- Thorough explanations for the correct answer.
- Focus purely on what is visible or implied by the image.
  \`;

  const data = await executeWithRetry(async (ai) => {
    const params: Parameters<typeof ai.models.generateContent>[0] = {
      model: PRIMARY_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { data: base64Image, mimeType: mimeType } },
            { text: finalPrompt }
          ]
        }
      ],
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: QUIZ_RESPONSE_SCHEMA
      }
    };
    const response = await generateWithFallback(ai, params);
    return response.text;
  });
  
  const text = data;`
);

fs.writeFileSync('server/aiService.ts', code);
console.log('Fixed');
