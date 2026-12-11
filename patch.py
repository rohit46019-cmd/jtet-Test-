import re

with open("App.tsx", "r") as f:
    content = f.read()

# 1. Remove aiFolderPromiseRef
content = re.sub(r'  // Lock to prevent duplicate AI folder creation\n  const aiFolderPromiseRef = useRef<Promise<{ aiFolder: Category; allCats: Category\[\] }> \| null>\(null\);\n', '', content)

# 2. Replace ensureAiFolder and saveToLibrary
save_logic = """  const saveToLibrary = async (newQuiz: QuizType, isAi: boolean = false) => {
    if (isAi) {
      newQuiz.isAiGenerated = true;
    }
    setPendingUploadQuiz(newQuiz);
  };

  const handleFinalizeUpload = async (newQuiz: QuizType) => {
    setPendingUploadQuiz(null);
    try {
      setAppState('PROCESSING_PDF');
      
      const quizId = newQuiz.id || crypto.randomUUID();
      const localStoredQuiz: StoredQuiz = {
        ...newQuiz,
        id: quizId,
        createdAt: newQuiz.createdAt || Date.now(),
        order: 0
      };

      // 1. Immediately save to local phone storage & deduplicate
      setLibrary(prev => {
        const withoutDuplicates = prev.filter(q => {
          if (q.id === quizId) return false;
          if (
            newQuiz.title &&
            q.title?.trim().toLowerCase() === newQuiz.title.trim().toLowerCase() &&
            Array.isArray(q.questions) &&
            Array.isArray(newQuiz.questions) &&
            q.questions.length === newQuiz.questions.length
          ) {
            return false;
          }
          return true;
        });
        const nextLib = deduplicateLibrary([localStoredQuiz, ...withoutDuplicates]);
        localStorage.setItem('qf_lib_v4', JSON.stringify(nextLib));
        phoneStorageService.saveItem('qf_lib_v4', nextLib);
        return nextLib;
      });

      // 2. Post ONLY ONCE to /api/quizzes IF ADMIN
      if (isAdmin && isOnline) {
        try {
          const res = await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(localStoredQuiz)
          });

          if (res.ok) {
            const savedDoc = await res.json();
            setLibrary(prev => {
              const nextLib = deduplicateLibrary(prev.map(q => q.id === quizId ? { ...q, ...savedDoc } : q));
              localStorage.setItem('qf_lib_v4', JSON.stringify(nextLib));
              phoneStorageService.saveItem('qf_lib_v4', nextLib);
              return nextLib;
            });
            setSuccessMessage("✓ Test saved directly to Mobile Storage & MongoDB Cloud!");
            setTimeout(() => setSuccessMessage(null), 4000);
            fetchMongoStatus();
          } else {
            setSuccessMessage("✓ Test saved securely in Mobile Device Storage!");
            setTimeout(() => setSuccessMessage(null), 4000);
          }
        } catch (postErr) {
          setSuccessMessage("✓ Test saved in Mobile Offline Storage!");
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      } else {
        setSuccessMessage(`✓ Test "${newQuiz.title}" saved securely in Mobile Offline Storage!`);
        setTimeout(() => setSuccessMessage(null), 4000);
      }

      setAppState('IDLE');
    } catch (e) {
      console.error("Error saving quiz to library", e);
      setAppState('IDLE');
      setSuccessMessage("✓ Quiz saved to Mobile Phone Storage!");
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };"""

# Replace from `const ensureAiFolder` up to the end of `saveToLibrary`
content = re.sub(
    r'  const ensureAiFolder = async.*?setTimeout\(\(\) => setSuccessMessage\(null\), 4000\);\n    }\n  };',
    save_logic,
    content,
    flags=re.DOTALL
)

# 3. Add window.confirm for delete folder
folder_del = r"""  const handleDeleteFolder = async (folderId: string) => {
    if (!isAdmin) {
      setSuccessMessage("Only admins can delete folders!");
      setTimeout(() => setSuccessMessage(null), 3000);
      return;
    }
    
    if (!window.confirm("Admin: Are you sure you want to delete this folder and all its contents? This cannot be undone.")) {
      return;
    }"""
content = re.sub(
    r'  const handleDeleteFolder = async \(folderId: string\) => \{\n    if \(\!isAdmin\) \{\n      setSuccessMessage\("Only admins can delete folders!"\);\n      setTimeout\(\(\) => setSuccessMessage\(null\), 3000\);\n      return;\n    \}',
    folder_del,
    content
)

# 4. Hide Mongo Sync if not admin
content = re.sub(
    r'(<button[^>]+onClick=\{\(\) => setShowMongoModal\(true\)\}[^>]+>\s*Sync Cloud\s*</button>)',
    r'{isAdmin && \1}',
    content
)

# 5. Insert Modal UI for Folder selection before {showMongoModal &&
modal_ui = """      {pendingUploadQuiz && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4 animate-in fade-in zoom-in duration-300">
          <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] p-6 shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">Select Folder for Quiz</h3>
            <p className="text-xs text-slate-500 mb-4">Where do you want to save "{pendingUploadQuiz.title}"?</p>
            
            <div className="max-h-60 overflow-y-auto space-y-2 mb-6 p-1">
              <button
                onClick={() => {
                  const quizToSave = { ...pendingUploadQuiz };
                  quizToSave.categoryId = undefined;
                  handleFinalizeUpload(quizToSave);
                }}
                className="w-full text-left px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 transition-all active:scale-95"
              >
                🏠 Main Library (Root)
              </button>
              {categories.filter(c => !c.parentId).map(folder => (
                <button
                  key={folder.id}
                  onClick={() => {
                    const quizToSave = { ...pendingUploadQuiz };
                    quizToSave.categoryId = folder.id;
                    handleFinalizeUpload(quizToSave);
                  }}
                  className="w-full text-left px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 transition-all flex items-center gap-2 active:scale-95"
                >
                  <span className="text-lg">{folder.icon || '📁'}</span>
                  {folder.name}
                </button>
              ))}
            </div>
            
            <button
              onClick={() => setPendingUploadQuiz(null)}
              className="w-full py-3 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider transition-all active:scale-95"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {showMongoModal && ("""

content = content.replace('{showMongoModal && (', modal_ui)

with open("App.tsx", "w") as f:
    f.write(content)
