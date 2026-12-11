/**
 * Parses user prompt instructions into structured academic metadata.
 * Strips filler words, target exams, and conversational phrasing so questions
 * are generated on the actual subject topic rather than turning prompt instructions into questions.
 */

export interface ParsedPromptInstruction {
  cleanTopic: string;
  subject: string;
  targetExams: string[];
  isPyq: boolean;
  instructionSummary: string;
}

export function parsePromptInstructions(rawPrompt: string): ParsedPromptInstruction {
  const p = (rawPrompt || '').trim();
  if (!p) {
    return {
      cleanTopic: 'General Knowledge',
      subject: 'General Awareness',
      targetExams: [],
      isPyq: false,
      instructionSummary: 'General Knowledge questions'
    };
  }

  // 1. Detect target exams
  const examPatterns = [
    { name: 'SSC CGL', regex: /\bssc\s*cgl\b/i },
    { name: 'SSC CHSL', regex: /\bssc\s*chsl\b/i },
    { name: 'SSC MTS', regex: /\bssc\s*mts\b/i },
    { name: 'JTET', regex: /\bjtet\b/i },
    { name: 'CTET', regex: /\bctet\b/i },
    { name: 'UPTET', regex: /\buptet\b/i },
    { name: 'DSSSB', regex: /\bdsssb\b/i },
    { name: 'UPSC', regex: /\bupsc\b/i },
    { name: 'BPSC', regex: /\bbpsc\b/i },
    { name: 'RRB NTPC', regex: /\b(rrb|ntpc|railway)\b/i },
    { name: 'Banking', regex: /\b(banking|ibps|sbi)\b/i }
  ];

  const targetExams: string[] = [];
  for (const ep of examPatterns) {
    if (ep.regex.test(p)) {
      targetExams.push(ep.name);
    }
  }

  // 2. Detect PYQ flag
  const isPyq = /\b(pyq|previous\s*year|past\s*paper|pehle\s*aaye)\b/i.test(p);

  // 3. Detect primary subject
  let subject = 'General Studies';
  if (/\b(history|इतिहास|harappa|indus|ancient|medieval|modern|mughal|sultanate|sultanat|delhi|maurya|gupta|1857|buddha|jain|battle|plassey|panipat|gandhi|freedom|khilji|tughlaq|lodi|balban)\b/i.test(p)) {
    subject = 'History';
  } else if (/\b(polity|constitution|संविधान|article|amendment|parliament|president|judiciary)\b/i.test(p)) {
    subject = 'Indian Polity';
  } else if (/\b(geography|भूगोल|river|mountain|himalaya|soil|climate|plateau)\b/i.test(p)) {
    subject = 'Geography';
  } else if (/\b(science|विज्ञान|physics|chemistry|biology|cell|newton|vitamin)\b/i.test(p)) {
    subject = 'General Science';
  } else if (/\b(cdp|pedagogy|child\s*development|bal\s*vikas|piaget|vygotsky|nep|rte)\b/i.test(p)) {
    subject = 'Child Development & Pedagogy';
  } else if (/\b(vocab|vocabulary|english|grammar|synonym|antonym|idiom|spelling)\b/i.test(p)) {
    subject = 'English Language & Comprehension';
  } else if (/\b(math|quant|arithmetic|percentage|profit|loss|ratio|algebra|geometry)\b/i.test(p)) {
    subject = 'Quantitative Aptitude';
  } else if (/\b(reasoning|logic|puzzle|series|syllogism|analogy|coding)\b/i.test(p)) {
    subject = 'Logical Reasoning';
  }

  // 4. Extract clean topic by stripping meta instructions
  let cleaned = p
    // Remove "Sub history topic Delhi Sultanat..." or "Subject history..." pattern
    .replace(/\b(sub|subj|subject|विषय)\s*[:=\-]?\s*(history|polity|geography|science|math|reasoning|english|cdp|pedagogy)?/gi, ' ')
    .replace(/\b(topic|शीर्षक|अध्याय|chapter|unit)\s*[:=\-]?\s*/gi, ' ')
    .replace(/\b(for|ke\s*liye|keliye)\s+(ssc\s*cgl|ssc|cgl|jtet|ctet|uptet|dsssb|upsc|bpsc|railway|rrb|banking|ibps)\b/gi, ' ')
    .replace(/\b(ssc\s*cgl|ssc|cgl|jtet|ctet|uptet|dsssb|upsc|bpsc|railway|rrb|banking|ibps)\b/gi, ' ')
    .replace(/\b(pyq|previous\s*year|past\s*year|paper|questions?|mcqs?|quiz|test|types?|all\s*the\s*types?|cover\s*all\s*the\s*types?|cover\s*all|cover)\b/gi, ' ')
    .replace(/[\/\,\-\:\;\.\(\)\[\]\"\'\`\?\!\#\*\+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Handle specific subtopic overrides
  if (/delhi\s*sultanat|sultanate|slave\s*dynasty|khilji|tughlaq|lodi/i.test(p)) {
    cleaned = 'Delhi Sultanate';
  } else if (/mughal|akbar|babur|shah\s*jahan|aurangzeb/i.test(p)) {
    cleaned = 'Mughal Empire';
  } else if (cleaned.length < 3) {
    if (/indus|harappa/i.test(p)) cleaned = 'Indus Valley Civilization';
    else if (/vedic/i.test(p)) cleaned = 'Vedic Period';
    else if (/maurya|ashoka/i.test(p)) cleaned = 'Mauryan Empire';
    else if (/gupta/i.test(p)) cleaned = 'Gupta Empire';
    else if (/1857|freedom|gandhi/i.test(p)) cleaned = 'Modern Indian History';
    else if (/article|constitution|fundamental\s*right/i.test(p)) cleaned = 'Indian Constitution & Articles';
    else if (/cell|mitochondria/i.test(p)) cleaned = 'Cell Biology';
    else if (/newton|gravity/i.test(p)) cleaned = 'Laws of Motion & Mechanics';
    else cleaned = subject;
  } else {
    // Title Case the clean topic
    cleaned = cleaned
      .split(' ')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  return {
    cleanTopic: cleaned,
    subject,
    targetExams,
    isPyq,
    instructionSummary: `${subject} - ${cleaned}${targetExams.length > 0 ? ` (${targetExams.join(', ')})` : ''}`
  };
}
