import re

with open("server/aiService.ts", "r") as f:
    content = f.read()

# Update Specialized Rules injection in generateServerBatchQuestions
old_logic = r"""  const isVocab = /vocab\|vocabulary\|synonym\|antonym\|idiom\|phrase\|one word\|spelling\|shabdawali\|word power\|eng vocab\|english vocab/i\.test\(pLower\);
  const isGrammar = /grammar\|tense\|preposition\|verb\|voice\|narration\|error/i\.test\(pLower\);
  const isQuant = /math\|quant\|arithmetic\|percentage\|profit\|ratio\|algebra\|geometry\|speed\|time\|number/i\.test\(pLower\);
  const isReasoning = /reasoning\|logic\|series\|syllogism\|coding\|analogy\|puzzle/i\.test\(pLower\);

  let specializedRules = '';"""

new_logic = r"""  const isVocab = /vocab|vocabulary|synonym|antonym|idiom|phrase|one word|spelling|shabdawali|word power|eng vocab|english vocab/i.test(pLower);
  const isGrammar = /grammar|tense|preposition|verb|voice|narration|error/i.test(pLower);
  const isQuant = /math|quant|arithmetic|percentage|profit|ratio|algebra|geometry|speed|time|number/i.test(pLower);
  const isReasoning = /reasoning|logic|series|syllogism|coding|analogy|puzzle/i.test(pLower);

  let specializedRules = `
CRITICAL INPUT INSTRUCTION: 
The user prompt may be in English, Hindi (Devanagari), or Hinglish (Hindi written in English alphabet). You MUST seamlessly understand and interpret the user's intent across all three language forms. Generate the content exactly matching their desired topic, whether it is Math, Reasoning, Science, English, or General Knowledge.
`;"""

content = re.sub(old_logic, new_logic, content)

with open("server/aiService.ts", "w") as f:
    f.write(content)

