import re

with open("App.tsx", "r") as f:
    content = f.read()

# 1. Update saveToLibrary
old_saveToLibrary = r"""  const saveToLibrary = async \(newQuiz: QuizType, isAi: boolean = false\) => \{
    if \(isAi\) \{
      newQuiz\.isAiGenerated = true;
    \}
    setPendingUploadQuiz\(newQuiz\);
  \};"""

new_saveToLibrary = r"""  const saveToLibrary = async (newQuiz: QuizType, isAi: boolean = false) => {
    if (isAi || newQuiz.isAiGenerated) {
      newQuiz.isAiGenerated = true;
      
      // Bypass folder selection for AI quizzes, save to 'AI Quizzes' folder
      let aiFolderId = categories.find(c => c.name?.toLowerCase().includes("ai quiz") || c.id === 'cat_ai_quizzes')?.id;
      
      if (!aiFolderId) {
        const newAiFolder = {
          id: "cat_ai_quizzes",
          name: "AI Quizzes",
          parentId: null,
          icon: "🤖",
          createdAt: Date.now()
        };
        setCategories(prev => {
          const next = [newAiFolder, ...prev];
          localStorage.setItem("qf_categories", JSON.stringify(next));
          phoneStorageService.saveItem("qf_categories", next);
          return next;
        });
        aiFolderId = newAiFolder.id;
      }
      
      newQuiz.categoryId = aiFolderId;
      newQuiz.subCategoryId = undefined;
      
      await handleFinalizeUpload(newQuiz);
      return;
    }
    setPendingUploadQuiz(newQuiz);
  };"""

content = re.sub(old_saveToLibrary, new_saveToLibrary, content)

# 2. Update handleFinalizeUpload
old_finalize = r"""      // 2\. Post ONLY ONCE to /api/quizzes IF ADMIN
      if \(isAdmin && isOnline\) \{"""

new_finalize = r"""      // 2. Post ONLY ONCE to /api/quizzes IF ADMIN (and not AI generated)
      const shouldUploadToMongo = isAdmin && isOnline && !newQuiz.isAiGenerated;
      
      if (shouldUploadToMongo) {"""

content = re.sub(old_finalize, new_finalize, content)

# 3. Handle the else block for handleFinalizeUpload (when shouldUploadToMongo is false)
# Wait, let's just make sure we add an else block if shouldUploadToMongo is false
old_finalize_end = r"""          setTimeout\(\(\) => setSuccessMessage\(null\), 4000\);
        \}
      \}

      setAppState\('IDLE'\);
      setTab\('LIBRARY'\);"""

new_finalize_end = r"""          setTimeout(() => setSuccessMessage(null), 4000);
        }
      } else {
        setSuccessMessage("✓ Test saved securely in Local Device Storage!");
        setTimeout(() => setSuccessMessage(null), 4000);
      }

      setAppState('IDLE');
      setTab('LIBRARY');"""

content = re.sub(old_finalize_end, new_finalize_end, content)


with open("App.tsx", "w") as f:
    f.write(content)
