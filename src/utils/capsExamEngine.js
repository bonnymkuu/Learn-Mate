export function detectCapsSubjectCategory(subjectName = '') {
  const s = String(subjectName || '').toLowerCase();

  if (/(physical sciences|physics|chemistry|natural sciences|life sciences|biology)/.test(s)) {
    return 'sciences';
  }
  if (/(mathematical literacy|math literacy)/.test(s)) {
    return 'math_lit';
  }
  if (/(math|mathematics)/.test(s)) {
    return 'mathematics';
  }
  if (/(english|afrikaans|isizulu|isixhosa|sepedi|sesotho|setswana|siswati|tshivenda|xitsonga|language)/.test(s)) {
    return 'languages';
  }
  if (/(accounting|business|economics|ems|economic and management)/.test(s)) {
    return 'commerce';
  }
  if (/(geography|history|social sciences|life orientation)/.test(s)) {
    return 'humanities';
  }
  if (/(information technology|computer applications|cat|technology)/.test(s)) {
    return 'computing_tech';
  }

  return 'general';
}

export function getCapsPaperOptionsForSubject(subjectName = '', grade = 'Grade 10') {
  const category = detectCapsSubjectCategory(subjectName);
  const s = String(subjectName || '').toLowerCase();
  const isSeniorPhase = ['Grade 7', 'Grade 8', 'Grade 9'].includes(grade);

  if (isSeniorPhase) {
    return [
      {
        id: 'Term Test',
        label: 'CAPS Term Assessment Test',
        marks: 50,
        duration: '1 Hour',
        desc: 'Senior Phase CAPS test across core topics, short items, and structured multi-mark questions.',
      },
      {
        id: 'End-of-Term Exam',
        label: 'CAPS End-of-Term Examination',
        marks: 100,
        duration: '1½ Hours',
        desc: 'Comprehensive Senior Phase CAPS paper with Section A short/objective items and Section B structured application.',
      },
    ];
  }

  if (category === 'mathematics') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Algebra, Patterns, Functions & Calculus',
        marks: grade === 'Grade 12' ? 150 : 100,
        duration: grade === 'Grade 12' ? '3 Hours' : '2 Hours',
        desc: 'CAPS Paper 1: expressions, equations/inequalities, number patterns, functions & graphs, finance, and (Grade 12) calculus.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Analytical Geometry, Trigonometry, Euclidean Geometry & Stats',
        marks: grade === 'Grade 12' ? 150 : 100,
        duration: grade === 'Grade 12' ? '3 Hours' : '2 Hours',
        desc: 'CAPS Paper 2: statistics, analytical geometry, trigonometry, Euclidean geometry, and measurement.',
      },
    ];
  }

  if (category === 'math_lit') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Finance, Measurement & Data Handling',
        marks: grade === 'Grade 12' ? 150 : 100,
        duration: grade === 'Grade 12' ? '3 Hours' : '2 Hours',
        desc: 'CAPS Mathematical Literacy Paper 1: tariffs, budgets, interest/taxation, measurement, and data interpretation.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Maps, Plans, Probability & Applied Contexts',
        marks: grade === 'Grade 12' ? 150 : 100,
        duration: grade === 'Grade 12' ? '3 Hours' : '2 Hours',
        desc: 'CAPS Mathematical Literacy Paper 2: scale, floor/elevation plans, probability, and real-life problem solving.',
      },
    ];
  }

  if (s.includes('physical sciences')) {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 (Physics) — Mechanics, Waves, Electricity & Matter',
        marks: grade === 'Grade 12' ? 150 : 100,
        duration: grade === 'Grade 12' ? '3 Hours' : '2 Hours',
        desc: 'CAPS Physics: vectors/motion/Newton’s laws/momentum/work-energy, waves/Doppler, and electricity/electromagnetism.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 (Chemistry) — Matter, Bonding, Stoichiometry, Rates, Acids & Electrochemistry',
        marks: grade === 'Grade 12' ? 150 : 100,
        duration: grade === 'Grade 12' ? '3 Hours' : '2 Hours',
        desc: 'CAPS Chemistry: matter & materials, chemical change/stoichiometry, organic chemistry, equilibrium, acids & bases, and electrochemistry.',
      },
    ];
  }

  if (s.includes('life sciences')) {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Plant/Animal Processes, Reproduction, Nervous/Endocrine & Homeostasis',
        marks: 150,
        duration: '2½ Hours',
        desc: 'CAPS Life Sciences Paper 1: short questions, structured process/diagram items, and extended response.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — DNA, Genetics, Evolution & Environmental Studies',
        marks: 150,
        duration: '2½ Hours',
        desc: 'CAPS Life Sciences Paper 2: genetics/inheritance/DNA, evolution/biodiversity, and environmental/population data analysis.',
      },
    ];
  }

  if (category === 'languages') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Language in Context (Comprehension, Summary, Visual Literacy & Language)',
        marks: 70,
        duration: '2 Hours',
        desc: 'CAPS Language Paper 1: comprehension, summary, advertisements/cartoons analysis, and language conventions.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Literature (Poetry, Novel & Drama)',
        marks: 80,
        duration: '2½ Hours',
        desc: 'CAPS Literature Paper 2: contextual extracts, literary analysis, and essay/structured literature items.',
      },
    ];
  }

  if (category === 'commerce') {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Core Principles, Statements/Environments & Calculations',
        marks: 150,
        duration: '2 Hours',
        desc: 'CAPS Commerce Paper 1: short items, structured calculations/interpretations, and scenario analysis.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Applied Case Studies, Internal Control & Evaluation',
        marks: 150,
        duration: '2 Hours',
        desc: 'CAPS Commerce Paper 2: applied business/economic/accounting problems, ethics/legislation, and problem solving.',
      },
    ];
  }

  if (s.includes('geography') || s.includes('history')) {
    return [
      {
        id: 'Paper 1',
        label: 'Paper 1 — Core Themes, Source/Mapwork & Structured Analysis',
        marks: 150,
        duration: '3 Hours',
        desc: 'CAPS Paper 1: short questions, source/map/data interpretation, and structured/paragraph responses.',
      },
      {
        id: 'Paper 2',
        label: 'Paper 2 — Applied & Thematic Perspectives',
        marks: 150,
        duration: '3 Hours',
        desc: 'CAPS Paper 2: applied case analysis, extended/paragraph responses, and curriculum skills.',
      },
    ];
  }

  return [
    {
      id: 'Paper 1',
      label: 'Paper 1 — Theory, Concepts & Structured Application',
      marks: 100,
      duration: '2 Hours',
      desc: 'CAPS Paper 1: short recall/concept items and multi-part structured questions.',
    },
    {
      id: 'Paper 2',
      label: 'Paper 2 — Problem Solving & Practical/Case Scenarios',
      marks: 100,
      duration: '2 Hours',
      desc: 'CAPS Paper 2: applied scenarios, step-by-step problem solving, and evaluation.',
    },
  ];
}

export function buildCapsExamPrompt({
  selectedGrade,
  activeSubject,
  examMode,
  paperCode,
  chosenStrand,
  chosenSubstrand,
  allTopics = [],
}) {
  const isCat = String(examMode || '').trim().toUpperCase() === 'CAT';
  const category = detectCapsSubjectCategory(activeSubject);
  const paperMeta =
    getCapsPaperOptionsForSubject(activeSubject, selectedGrade).find((p) => p.id === paperCode) ||
    getCapsPaperOptionsForSubject(activeSubject, selectedGrade)[0];

  const targetTotal = isCat ? 30 : paperMeta.marks;
  const secACount = isCat ? 5 : 8;
  const secBCount = isCat ? 2 : 4;

  const secATotal = Math.max(5, Math.round(targetTotal * 0.25));
  const secBTotal = Math.max(5, targetTotal - secATotal);

  const scopeInstruction = isCat
    ? `This is a CAPS Topic Control Test / CAT (${targetTotal} marks total) focusing on Content Area / Strand "${chosenStrand}" and Topic "${chosenSubstrand}".`
    : `This is a CAPS ${paperCode} (${targetTotal} marks total, ${paperMeta.duration}) for ${selectedGrade} ${activeSubject}, emphasizing Strand "${chosenStrand}" and Topic "${chosenSubstrand}".`;

  return `
You are an experienced South African DBE / CAPS / NSC examiner setting an authentic CAPS examination paper for ${selectedGrade} ${activeSubject} (${category} category).

Country / Curriculum: South Africa — CAPS (Department of Basic Education / National Senior Certificate)
Grade: ${selectedGrade}
Subject: ${activeSubject}
Subject Category: ${category}
Assessment Format: ${examMode}
Paper: ${paperCode} (${paperMeta.label})
Duration: ${paperMeta.duration}
Target Total Marks: ${targetTotal}
Strand / Content Area: ${chosenStrand}
Topic / Subtopic: ${chosenSubstrand}

CAPS Syllabus Topics Reference:
${allTopics.map((t) => `- ${t}`).join('\n') || '- Official DBE CAPS curriculum'}

Rules:
1. ${scopeInstruction}
2. Use South African CAPS terminology, conventions, SI units, Rand (R) where financial contexts apply, LaTeX math ($...$), and clean ASCII diagrams/tables in fenced code blocks (\`\`\`) when helpful.
3. Align cognitive demand to CAPS levels (routine procedures, problem solving, analytical/application).
4. Ensure integer marks across section_a sum to ${secATotal} and integer marks across section_b sum to ${secBTotal}, so total marks equal ${targetTotal}.
5. section_a must contain ${secACount} items with "number", integer "marks", "question", "options" (4 distinct choices), "answer" (matching one option), and "explanation".
6. section_b must contain ${secBCount} structured items with "number", integer "marks", "title", "description", and "marking_scheme".

Respond ONLY with valid JSON:
{
  "paper_info": {
    "council": "DEPARTMENT OF BASIC EDUCATION (DBE) • CAPS / NSC",
    "assessment_title": "SOUTH AFRICA CAPS ASSESSMENT PAPER",
    "tier": "CAPS CURRICULUM (${selectedGrade})",
    "paper": "${paperCode}",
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
      "marks": 2,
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