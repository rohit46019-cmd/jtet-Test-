import re

with open("server/aiService.ts", "r") as f:
    content = f.read()

# We need to change `specializedRules = ` to `specializedRules += ` for the if statements.
# But only the first assignment inside the if blocks. Let's do it safely.
old_vocab = r"specializedRules = `\nCRITICAL VOCABULARY EXAMINATION SPECIFICATION:"
new_vocab = r"specializedRules += `\nCRITICAL VOCABULARY EXAMINATION SPECIFICATION:"
content = re.sub(old_vocab, new_vocab, content)

old_grammar = r"specializedRules = `\nCRITICAL ENGLISH GRAMMAR EXAMINATION SPECIFICATION:"
new_grammar = r"specializedRules += `\nCRITICAL ENGLISH GRAMMAR EXAMINATION SPECIFICATION:"
content = re.sub(old_grammar, new_grammar, content)

old_quant = r"specializedRules = `\nCRITICAL QUANTITATIVE APTITUDE SPECIFICATION:"
new_quant = r"specializedRules += `\nCRITICAL QUANTITATIVE APTITUDE SPECIFICATION:"
content = re.sub(old_quant, new_quant, content)

old_reasoning = r"specializedRules = `\nCRITICAL LOGICAL REASONING SPECIFICATION:"
new_reasoning = r"specializedRules += `\nCRITICAL LOGICAL REASONING SPECIFICATION:"
content = re.sub(old_reasoning, new_reasoning, content)

with open("server/aiService.ts", "w") as f:
    f.write(content)

