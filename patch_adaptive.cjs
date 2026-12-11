const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf-8');

const adaptiveCode = `
      // Adaptive Difficulty: Monitor recent performance
      let diff = quiz.difficulty || quizDifficulty || 'medium';
      if (quizSessionService) {
        const session = quizSessionService.getActiveSession();
        if (session && session.userAnswers && session.userAnswers.length >= 3) {
           const recent = session.userAnswers.slice(-3);
           const correctCount = recent.filter(a => {
              const q = quiz.questions.find(q => q.id === a.questionId);
              return q && a.selectedOptionIndex === q.correctAnswerIndex;
           }).length;
           if (correctCount === 3) diff = 'hard';
           else if (correctCount === 0) diff = 'easy';
        }
      }
`;

code = code.replace("const diff = quiz.difficulty || quizDifficulty || 'medium';", adaptiveCode);
fs.writeFileSync('App.tsx', code);
console.log("Adaptive patched");
