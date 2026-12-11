import re

with open("services/geminiService.ts", "r") as f:
    content = f.read()

# Fix translateQuestionWithAi to throw error instead of silent fallback
old_fallback = r"""  return \{
    \.\.\.question,
    questionHindi: question\.questionHindi \|\| question\.question,
    optionsHindi: question\.optionsHindi \|\| question\.options,
    explanationHindi: question\.explanationHindi \|\| question\.explanation
  \};"""

new_fallback = r"""  throw new Error("Translation failed: Backend API error or rate limited, and no client API keys are configured.");"""
content = re.sub(old_fallback, new_fallback, content)

with open("services/geminiService.ts", "w") as f:
    f.write(content)
