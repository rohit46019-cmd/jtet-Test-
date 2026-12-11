import re

with open("components/Quiz.tsx", "r") as f:
    content = f.read()

# 1. Update the translation check inside handleSetDisplayLang
old_check = r"if \(\(lang === 'hi' \|\| lang === 'both'\) && currentQuiz\.questions\.some\(q => !q\.questionHindi\)\) \{"
new_check = r"if ((lang === 'hi' || lang === 'both') && currentQuiz.questions.some(q => !q.questionHindi || q.questionHindi === q.question)) {"
content = re.sub(old_check, new_check, content)

# 2. Update the button condition to show the translation button in Quiz.tsx
old_btn_check = r"\{currentQuiz\.questions\.some\(q => !q\.questionHindi\) && \("
new_btn_check = r"{currentQuiz.questions.some(q => !q.questionHindi || q.questionHindi === q.question) && ("
content = re.sub(old_btn_check, new_btn_check, content)

with open("components/Quiz.tsx", "w") as f:
    f.write(content)
