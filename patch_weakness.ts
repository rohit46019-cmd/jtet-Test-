export const patch = `
  const handleGenerateWeaknessQuiz = async (incorrectQs: Question[]) => {
    if (incorrectQs.length === 0) return;
    try {
      setError(null);
      generationCancelledRef.current = false;
      setAppState('GENERATING_QUIZ');
      const weakTopics = incorrectQs.slice(0, 5).map(q => q.question).join(" ");
      const prompt = \`Remedial practice focusing on concepts related to these missed questions: \${weakTopics}\`;
      
      const targetCount = Math.max(5, incorrectQs.length);
      const generatedQuiz = await generateQuizFromPrompt(prompt, targetCount, aiLanguage, quizDifficulty, []);
      if (generationCancelledRef.current) return;
      
      const retryQuiz: QuizType = {
        ...generatedQuiz,
        id: 'remedial-' + Date.now(),
        title: \`Remedial: \${quiz?.title || 'Weak Spots'}\`,
      };
      
      saveToLibrary(retryQuiz, true);
      setAppState('IDLE');
      handleInitiateQuiz(retryQuiz);
    } catch (err: any) {
      if (generationCancelledRef.current) return;
      setError(err.message || "Failed to generate remedial quiz.");
      setAppState('IDLE');
    }
  };
`
