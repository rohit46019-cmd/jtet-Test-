import re

with open("server/aiService.ts", "r") as f:
    content = f.read()

old_retry = r"""        if \(code === 429 \|\| code === 503\) \{
          if \(attempt < MAX_RETRIES_PER_KEY - 1\) \{
            const delay = Math\.pow\(2, attempt\) \* 600 \+ Math\.random\(\) \* 400;
            // Suppress noisy retry logs
            await sleep\(delay\);
            continue;
          \}
        \}"""

new_retry = r"""        if (code === 429 || code === 503) {
          // Immediately rotate to the next key if multiple keys are available
          if (keys.length > 1) {
            break; // Break the attempt loop to move to the next key in the outer loop
          }
          
          if (attempt < MAX_RETRIES_PER_KEY - 1) {
            const delay = Math.pow(2, attempt) * 600 + Math.random() * 400;
            await sleep(delay);
            continue;
          }
        }"""

content = re.sub(old_retry, new_retry, content)

with open("server/aiService.ts", "w") as f:
    f.write(content)

