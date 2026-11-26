export function detectSubjectCategory(subjectName = '') {
  const s = String(subjectName || '').toLowerCase();

  if (/(biology|chemistry|physics)/.test(s)) return 'science';
  if (/(english|kiswahili|french|german|arabic|sign language)/.test(s)) return 'language';
  if (/(history|geography|cre|ire|christian|islamic|religious)/.test(s)) return 'humanities';
  if (/(math|mathematics|applied math|core math)/.test(s)) return 'mathematics';
  if (/(business|agriculture|commerce|accounting|economics)/.test(s)) return 'business';
  if (/(ict|computer|coding|programming|aviation|home science|art|design|music|performing|woodwork|metalwork|building|electricity)/.test(s)) {
    return 'technical_applied';
  }

  return 'general';
}

export function getPaperOptionsForSubject(subjectName = '') {
  const category = detectSubjectCategory(subjectName);
  const s = String(subjectName || '').toLowerCase();

  if (category === 'science') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Breadth & Quick Recall',
        marks: 80,
        duration: '2 Hours',
        desc: 'Compulsory short-answer items (1–4 marks each) sweeping across syllabus topics with concise answers.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Depth, Data Analysis & Essays',
        marks: 80,
        duration: '2 Hours',
        desc: 'Section A & Section B multi-part structured questions, data/graph analysis, and extended/essay items.',
      },
    ];
  }

  if (s.includes('english')) {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (101) — Functional Skills',
        marks: 60,
        duration: '2 Hours',
        desc: 'Functional writing (format, content, language), cloze test, and oral skills.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (101) — Comprehension, Set Excerpt, Poetry & Grammar',
        marks: 80,
        duration: '2½ Hours',
        desc: 'Comprehension & summary, set text excerpt analysis, poetry/oral literature, and grammar.',
      },
      {
        id: 'Paper 3',
        label: 'Paper 3 (101) — Creative Composition & Set Text Essays',
        marks: 60,
        duration: '2½ Hours',
        desc: 'Imaginative/discursive composition plus compulsory and optional set-text essays.',
      },
    ];
  }

  if (s.includes('kiswahili')) {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (102) — Insha',
        marks: 40,
        duration: '1¾ Hours',
        desc: 'Insha ya lazima / functional composition and creative/discursive essay choice.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (102) — Lugha',
        marks: 80,
        duration: '2½ Hours',
        desc: 'Ufahamu, Ufupisho, Sarufi na Matumizi ya Lugha, and Isimujamii.',
      },
      {
        id: 'Paper 3',
        label: 'Paper 3 (102) — Fasihi',
        marks: 80,
        duration: '2½ Hours',
        desc: 'Fasihi Simulizi plus Riwaya, Tamthilia, Hadithi Fupi, and Ushairi.',
      },
    ];
  }

  if (category === 'language') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Composition, Grammar & Functional Communication',
        marks: 60,
        duration: '2 Hours',
        desc: 'Functional/creative writing, vocabulary/cloze, and language structures.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Comprehension, Literature & Usage',
        marks: 80,
        duration: '2½ Hours',
        desc: 'Reading comprehension, summary/translation, grammar, and literary/oral appreciation.',
      },
    ];
  }

  if (category === 'humanities') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Core / National & Foundational Focus',
        marks: 100,
        duration: '2½ Hours',
        desc: 'Short-answer section followed by structured multi-part and analytical/essay questions.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Broader / Applied & Case Analysis Focus',
        marks: 100,
        duration: '2½ Hours',
        desc: 'Short-answer section, compulsory map/statistical/case analysis, and structured responses.',
      },
    ];
  }

  if (category === 'mathematics') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Core Algebra, Geometry, Calculus & Trigonometry',
        marks: 100,
        duration: '2½ Hours',
        desc: 'Section I short procedural problems and Section II structured multi-step problems.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Vectors, Matrices, Probability, Statistics & Applications',
        marks: 100,
        duration: '2½ Hours',
        desc: 'Section I short problems and Section II extended applied & analytical problems.',
      },
    ];
  }

  if (category === 'business' || category === 'technical_applied') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Concepts, Principles & Short Structured Tasks',
        marks: 80,
        duration: '2 Hours',
        desc: 'Short recall/definition/calculation items and structured practical/application questions.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Applied Case Studies, Design & Extended Analysis',
        marks: 80,
        duration: '2 Hours',
        desc: 'Multi-part real-world scenarios, flowcharts/diagrams/tables, and structured problem solving.',
      },
    ];
  }

  return [
    {
      id: 'Paper 1',
      label: 'Paper 1 — Core Concepts & Short Problems',
      marks: 100,
      duration: '2½ Hours',
      desc: 'Short-answer and structured questions testing core principles and methods.',
    },
    {
      id: 'Paper 2',
      label: 'Paper 2 — Extended Problem Solving & Application',
      marks: 100,
      duration: '2½ Hours',
      desc: 'Multi-step structured questions and applied analytical problems.',
    },
  ];
}

function getBlueprintInstructions({
  isCat,
  category,
  subjLower,
  activeSubject,
  paperCode,
  paperMeta,
  chosenStrand,
  chosenSubstrand,
  targetTotal,
  secACount,
  secBCount,
}) {
  if (isCat) {
    if (category === 'mathematics') {
      return `
30-MARK MATHEMATICS CAT BLUEPRINT:
- section_a (5 items, 3 marks each = 15 marks): Five compulsory short procedural problems testing core steps and formulas (4 options each for quick interactive check, with full step-by-step working in explanation).
- section_b (2 structured items totaling 15 marks, e.g., 10 marks + 5 marks): Structured application problems requiring clear working, formulas, and final units.`;
    }
    if (category === 'science') {
      return `
30-MARK SCIENCE (${activeSubject}) CAT BLUEPRINT:
- section_a (5 items, 3 marks each = 15 marks): Short-answer / recall & calculation items (definitions, equations, apparatus/observations, SI units).
- section_b (2 multi-part structured items totaling 15 marks, e.g., 8 marks + 7 marks): Structured questions with experimental setup/data/ASCII diagram where helpful and clear marking points.`;
    }
    if (category === 'language') {
      return `
30-MARK LANGUAGE (${activeSubject}) CAT BLUEPRINT:
- section_a (5 items, 2 marks each = 10 marks): Cloze / grammar / vocabulary / oral skills or sarufi items.
- section_b (2 structured items totaling 20 marks, e.g., 10 marks + 10 marks): Focused reading/excerpt/functional or composition/sarufi tasks with clear grading criteria.`;
    }
    return `
30-MARK ${activeSubject.toUpperCase()} CAT BLUEPRINT:
- section_a (5 short 2-mark items = 10 marks): Direct recall / definition / "State two..." items.
- section_b (2 structured 10-mark items = 20 marks): Each question split into part (a) (2–4 marks, listing/identifying) and part (b) (6–8 marks, explaining 3–4 points in prose with point + explanation).`;
  }

  if (category === 'science') {
    if (paperCode === 'Paper 1') {
      return `
KNEC THEORY SCIENCE PAPER 1 (80 MARKS — 2 HOURS — BREADTH & QUICK RECALL):
- Sweep broadly across "${chosenStrand}" and related syllabus topics (emphasizing "${chosenSubstrand}").
- section_a (8 objective/short-recall items totaling 20 marks, e.g., 2–3 marks each): Rapid recall, definitions, state-and-explain, SI units, and short calculations.
- section_b (4 structured short/medium questions totaling 60 marks, e.g., 15 marks each): Compulsory multi-part questions testing breadth, diagrams/ASCII sketches where useful, and concise explanations.`;
    }

    return subjLower.includes('biology')
      ? `
KNEC BIOLOGY PAPER 2 (80 MARKS — 2 HOURS — DEPTH, DATA ANALYSIS & ESSAYS):
- section_a (8 structured/analytical items totaling 40 marks): Multi-part biological processes, experimental reasoning, and data interpretation.
- section_b (4 questions totaling 40 marks): Include a compulsory data/table/graph-interpretation question and extended/essay-style biological questions with detailed marking schemes.`
      : `
KNEC ${activeSubject.toUpperCase()} PAPER 2 (80 MARKS — 2 HOURS — DEPTH & INTEGRATED PROBLEM SOLVING):
- section_a (8 structured/multi-step items totaling 40 marks): Flowcharts/reaction schemes/circuits/mechanics and multi-step calculations.
- section_b (4 extended structured questions totaling 40 marks): Integrated multi-topic problems requiring method, working, equations/formulas, and final units.`;
  }

  if (category === 'language') {
    return `
KNEC ${activeSubject.toUpperCase()}${paperCode.toUpperCase()} (${targetTotal} MARKS —${paperMeta.duration}):
- Follow KNEC ${activeSubject} ${paperCode} conventions (${paperMeta.desc}).
- section_a (${secACount} items totaling${Math.round(targetTotal * 0.35)} marks): Targeted language/comprehension/grammar/oral or fasihi items.
- section_b (${secBCount} structured/extended items totaling${targetTotal - Math.round(targetTotal * 0.35)} marks): Functional/set-text/comprehension/composition or sarufi/ufupisho/fasihi tasks with explicit format, content, and language/analytical marking criteria.`;
  }

  if (category === 'humanities') {
    return `
KNEC ${activeSubject.toUpperCase()}${paperCode.toUpperCase()} (${targetTotal} MARKS —${paperMeta.duration}):
- Follow KNEC Humanities structure (${paperMeta.desc}).
- section_a (${secACount} short-answer items totaling${Math.round(targetTotal * 0.25)} marks): Direct factual recall / short structured items (1–3 marks each).
- section_b (${secBCount} structured questions totaling${targetTotal - Math.round(targetTotal * 0.25)} marks): Multi-part questions broken into sub-parts (a), (b), (c) testing listing/identification, data/map/case analysis, and explained prose points (statement + explanation).`;
  }

  return `
KNEC ${activeSubject.toUpperCase()}${paperCode.toUpperCase()} (${targetTotal} MARKS —${paperMeta.duration}):
- Follow KNEC ${activeSubject} ${paperCode} conventions (${paperMeta.desc}).
- section_a (${secACount} items totaling${Math.round(targetTotal * 0.35)} marks): Short-answer and concept/calculation items.
- section_b (${secBCount} structured questions totaling${targetTotal - Math.round(targetTotal * 0.35)} marks): Multi-part structured questions with step-by-step working, diagrams/tables where helpful, and clear marking schemes.`;
}

export function buildKnecExamPrompt({
  selectedGrade,
  activeSubject,
  examMode,
  paperCode,
  chosenStrand,
  chosenSubstrand,
  allTopics = [],
}) {
  const isCat = String(examMode || '').trim().toUpperCase() === 'CAT';
  const category = detectSubjectCategory(activeSubject);
  const subjLower = String(activeSubject || '').toLowerCase();
  const paperMeta =
    getPaperOptionsForSubject(activeSubject).find((p) => p.id === paperCode) ||
    getPaperOptionsForSubject(activeSubject)[0];

  const targetTotal = isCat ? 30 : paperMeta.marks;
  const secACount = isCat ? 5 : 8;
  const secBCount = isCat ? 2 : 4;

  const blueprintInstructions = getBlueprintInstructions({
    isCat,
    category,
    subjLower,
    activeSubject,
    paperCode,
    paperMeta,
    chosenStrand,
    chosenSubstrand,
    targetTotal,
    secACount,
    secBCount,
  });

  const scopeRule = isCat
    ? `This is a TOPIC CAT (${targetTotal} marks total) strictly testing Strand: "${chosenStrand}" and Sub-strand: "${chosenSubstrand}".`
    : `This is a FULL EXAM PAPER (${targetTotal} marks total, ${paperCode},${paperMeta.duration}) for ${selectedGrade}${activeSubject} across the curriculum, emphasizing Strand "${chosenStrand}" and Sub-strand "${chosenSubstrand}".`;

  return `
You are a senior Kenyan examiner setting an authentic KNEC / KICD Senior School exam paper for ${activeSubject} (${category} subject family).

Grade: ${selectedGrade}
Subject: ${activeSubject}
Subject Family: ${category}
Assessment Format: ${examMode}
Paper: ${paperCode} (${paperMeta.label})
Duration: ${paperMeta.duration}
Target Total Marks: ${targetTotal}
Selected Strand: ${chosenStrand}
Selected Sub-strand: ${chosenSubstrand}

Syllabus & Curriculum Reference:
${allTopics.map((t) => `- ${t}`).join('\n') || '- Official curriculum syllabus'}

Instructions:
1. ${scopeRule}
2. ${blueprintInstructions}
3. Adapt terminology, examples, and problem style naturally to "${activeSubject}" (whether STEM, Languages, Humanities, Business, Technical/Applied, or any other subject). Use authentic KNEC / CBE phrasing, Kenyan contexts where fitting, SI units, LaTeX math ($...$), and clean ASCII diagrams/tables in fenced code blocks (\`\`\`) when a diagram, table, or process helps.
4. Ensure integer marks across section_a and section_b sum to ${targetTotal}.
5. section_a must have ${secACount} items, each with "number", integer "marks", "question", "options" (4 distinct choices), "answer" (matching one option), and "explanation".
6. section_b must have ${secBCount} structured items, each with "number", integer "marks", "title", "description", and "marking_scheme".

Respond ONLY with valid JSON:
{
  "paper_info": {
    "council": "KENYA NATIONAL EXAMINATIONS COUNCIL (KNEC)",
    "assessment_title": "SCHOOL BASED ASSESSMENT / EXAMINATION PAPER",
    "tier": "KICD SENIOR SCHOOL / KCBE (${selectedGrade})",
    "paper": "${paperCode}",
    "subject_code": "",
    "duration": "${paperMeta.duration}",
    "subject": "${activeSubject}",
    "exam_type": "${examMode}",
    "strand": "${chosenStrand}",
    "substrand": "${chosenSubstrand}",
    "total_marks": ${targetTotal}
  },
  "section_a": [
    {
      "number": 1,
      "marks": 3,
      "question": "string",
      "options": ["string", "string", "string", "string"],
      "answer": "string",
      "explanation": "string"
    }
  ],
  "section_b": [
    {
      "number": 1,
      "marks": 15,
      "title": "string",
      "description": "string",
      "marking_scheme": "string"
    }
  ]
}
`;
}