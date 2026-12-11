const fs = require('fs');

const code = fs.readFileSync('server/aiService.ts', 'utf-8');

// The functions start around line 1120. Let's just find the start of generateServerQuizFromImage and replace the rest of the file.
const startIndex = code.indexOf('export async function generateServerQuizFromImage(');

const newFunctions = `
export async function generateServerQuizFromImage(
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

  const finalPrompt = \`You are an expert examiner. A user has uploaded an image (such as a chart, diagram, or text).
Generate a \${count}-question multiple choice quiz based entirely on the contents of the attached image.
Additional context from user: \${prompt}

Requirements:
- EXACTLY \${count} questions.
- \${langInstruction}
- \${diffInstruction}
- Each question must have 4 options.
- Thorough explanations for the correct answer.
- Focus purely on what is visible or implied by the image.\`;

  const text = await executeWithRetry(async (ai) => {
    const params = {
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
    const response = await generateWithFallback(ai, params as any);
    return response.text;
  });

  if (!text) throw new Error("Empty AI response.");
  const data = JSON.parse(text) as { questions: QuestionData[] };
  
  return {
    id: crypto.randomUUID(),
    title: \`Quiz from Image\`,
    questions: data.questions.map(q => ({ ...q, id: crypto.randomUUID() })),
    createdAt: Date.now(),
    isInfinite: true,
    language
  };
}

export async function askAiTutor(
  questionData: any,
  userDoubt: string,
  customKeys?: string[]
): Promise<string> {
  const keys = getAvailableKeys(customKeys);
  
  const prompt = \`You are a friendly, concise, and expert AI Tutor.
The student is taking a quiz and got stuck or has a specific doubt about a question.
Question: \${questionData.question}
Options: \${questionData.options.join(', ')}
Correct Answer: \${questionData.options[questionData.correctAnswerIndex]}
Official Explanation: \${questionData.explanation}
Student's Doubt: "\${userDoubt}"
Provide a clear, brief, and helpful response addressing the student's doubt directly. Keep it under 3-4 sentences. Use a supportive tone.\`;

  const text = await executeWithRetry(async (ai) => {
    const params = {
      model: PRIMARY_MODEL,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: { temperature: 0.3 }
    };
    const response = await generateWithFallback(ai, params as any);
    return response.text;
  });

  return text || "I'm sorry, I couldn't generate a response.";
}
`;

const newCode = code.substring(0, startIndex) + newFunctions;
fs.writeFileSync('server/aiService.ts', newCode);

console.log("Patched End");
