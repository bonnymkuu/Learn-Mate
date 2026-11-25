import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';

const GEMINI_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];

function slugify(value = '') {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function parseJsonResponse(rawText = '') {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  const startIdx = cleaned.indexOf('{');
  if (startIdx > 0) {
    cleaned = cleaned.slice(startIdx);
  }
  return JSON.parse(cleaned);
}

function normalizeExamSections(rawData = {}) {
  let data = rawData;
  for (const wrapper of ['exam', 'paper', 'exam_paper', 'data', 'result']) {
    if (data[wrapper] && typeof data[wrapper] === 'object' && !data.section_a && !data.section_1) {
      data = data[wrapper];
    }
  }

  const secAKeys = ['section_a', 'sectionA', 'section_1', 'section1', 'Section I', 'Section A', 'mcq', 'multiple_choice'];
  const secBKeys = ['section_b', 'sectionB', 'section_2', 'section2', 'Section II', 'Section B', 'structured', 'structured_questions'];

  const section_a = secAKeys.map((k) => data[k]).find(Array.isArray) || [];
  const section_b = secBKeys.map((k) => data[k]).find(Array.isArray) || [];

  return { ...data, section_a, section_b };
}

async function callGeminiJson(prompt) {
  if (!GEMINI_API_KEY) {
    throw new Error('VITE_GEMINI_API_KEY is missing in your frontend .env file.');
  }

  let lastErr = 'Unknown Gemini error';

  for (const model of GEMINI_MODELS) {
    const url = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){model}:generateContent?key=${GEMINI_API_KEY}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.7,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          lastErr = `[${model}] HTTP ${res.status}: ${errText}`;
          if ([429, 500, 502, 503, 504].includes(res.status) && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          break;
        }

        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return { parsed: parseJsonResponse(text), model };
      } catch (err) {
        lastErr = `[${model}] ${err.message}`;
        break;
      }
    }
  }

  throw new Error(`Online AI models are temporarily busy. Please try again. (${lastErr})`);
}

/**
 * Fetches KICD subjects with nested { strand, substrands } from Firestore.
 */
export async function fetchCurriculumByGrade(grade = 'Grade 10') {
  const gradeId = slugify(grade) || 'grade_10';
  const snap = await getDocs(collection(db, 'kicd_curriculum', gradeId, 'subjects'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Generates a KNEC/KICD exam paper via Gemini and uploads it to `active_exams/{examId}`.
 */
export async function generateAndSaveExamPaper({
  grade = 'Grade 10',
  subject,
  examType = 'CAT',
  strand = '',
  substrand = '',
}) {
  const gradeId = slugify(grade);
  const subjectId = slugify(subject);

  let allTopics = [];
  try {
    const subjSnap = await getDoc(doc(db, 'kicd_curriculum', gradeId, 'subjects', subjectId));
    if (subjSnap.exists()) {
      const sData = subjSnap.data();
      allTopics = (sData.strands || []).flatMap((s) => [s.strand, ...(s.substrands || [])]);
    }
  } catch (e) {
    console.warn('Could not load topic list from Firestore:', e);
  }

  const isCat = examType.trim().toUpperCase() === 'CAT';
  const targetTotal = isCat ? 30 : 100;
  const secACount = isCat ? 5 : 10;
  const secBCount = isCat ? 1 : 4;
  const chosenStrand = strand.trim() || 'All KICD Strands';
  const chosenSubstrand = substrand.trim() || chosenStrand;

  const scopeRule = isCat
    ? `This is a TOPIC CAT (30 marks total) strictly testing Strand: "${chosenStrand}" and Sub-strand: "${chosenSubstrand}".`
    : `This is a FULL EXAM PAPER (100 marks total) for ${grade} ${subject} across the KICD curriculum, emphasizing Strand "${chosenStrand}" and Sub-strand "${chosenSubstrand}".`;

  const prompt = `
You are a senior Kenyan examiner setting an authentic KNEC / KICD Senior School exam paper.

Grade: ${grade}
Subject: ${subject}
Exam Type: ${examType}
Target Total Marks: ${targetTotal}
Selected Strand: ${chosenStrand}
Selected Sub-strand: ${chosenSubstrand}

KICD Curriculum Reference:
${allTopics.map((t) => `- ${t}`).join('\n') || '- Official KICD syllabus'}

Instructions:
1. ${scopeRule}
2. Use authentic KNEC / CBE phrasing, Kenyan contexts where fitting, SI units, and LaTeX math ($...$) where helpful.
3. Ensure marks across section_a and section_b sum to ${targetTotal}.
4. section_a must have ${secACount} multiple-choice questions (4 distinct options, answer matching one option, integer marks, step-by-step explanation).
5. section_b must have ${secBCount} structured/calculation questions (number, integer marks, title, description, marking_scheme).

Respond ONLY with valid JSON:
{
  "paper_info": {
    "council": "KENYA NATIONAL EXAMINATIONS COUNCIL (KNEC)",
    "tier": "KICD SENIOR SCHOOL / KCBE (${grade})",
    "subject": "${subject}",
    "exam_type": "${examType}",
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
      "marks": 20,
      "title": "string",
      "description": "string",
      "marking_scheme": "string"
    }
  ]
}
`;

  const { parsed, model } = await callGeminiJson(prompt);
  const normalized = normalizeExamSections(parsed);

  if (!normalized.section_a.length || !normalized.section_b.length) {
    throw new Error('AI output did not contain valid section_a and section_b lists.');
  }

  const examId = `exam_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const computedTotal =
    normalized.section_a.reduce((acc, q) => acc + (Number(q.marks) || 0), 0) +
    normalized.section_b.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);

  const paper = {
    ...normalized,
    paper_info: {
      ...(normalized.paper_info || {}),
      exam_id: examId,
      council: 'KENYA NATIONAL EXAMINATIONS COUNCIL (KNEC)',
      tier: `KICD SENIOR SCHOOL / KCBE (${grade})`,
      grade,
      subject,
      exam_type: examType,
      strand: chosenStrand,
      substrand: chosenSubstrand,
      total_marks: computedTotal > 0 ? computedTotal : targetTotal,
      source: `online-ai (gemini/${model})`,
    },
  };

  // Save active exam JSON to Firestore (`active_exams`)
  await setDoc(doc(db, 'active_exams', examId), {
    ...paper,
    created_at: serverTimestamp(),
  });

  return paper;
}

/**
 * Grades a Section II structured answer via Gemini.
 */
export async function gradeStructuredAnswer({
  prompt,
  studentAnswer,
  maxMarks = 10,
  markingScheme = '',
}) {
  const evalPrompt = `
You are a KNEC examiner grading a student's structured response.

Question:
${prompt}

Marking Scheme:
${markingScheme || 'Evaluate accuracy, method/working, terminology, and completeness.'}

Student Response:
${studentAnswer}

Maximum Marks: ${maxMarks}

Respond ONLY with valid JSON:
{
  "awarded_marks": <integer between 0 and ${maxMarks}>,
  "max_marks": ${maxMarks},
  "feedback": "Clear examiner feedback in Markdown explaining marks awarded and areas to improve."
}
`;

  const { parsed } = await callGeminiJson(evalPrompt);
  const awarded_marks = Math.max(0, Math.min(maxMarks, Number(parsed.awarded_marks) || 0));

  return {
    awarded_marks,
    max_marks: maxMarks,
    feedback: parsed.feedback || '',
  };
}

/**
 * Records the completed exam in Firestore (`exam_results`) and deletes
 * the temporary exam document from `active_exams`.
 */
export async function submitExamAndCleanup({
  examId,
  grade,
  subject,
  examType,
  strand = '',
  substrand = '',
  score,
  totalMarks,
}) {
  const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 1000) / 10 : 0;
  const xpEarned = Math.max(10, score * 3);

  const resultRef = await addDoc(collection(db, 'exam_results'), {
    exam_id: examId,
    grade,
    subject,
    exam_type: examType,
    strand,
    substrand,
    score,
    total_marks: totalMarks,
    percentage,
    xp_earned: xpEarned,
    submitted_at: serverTimestamp(),
  });

  let tempDeleted = false;
  if (examId) {
    await deleteDoc(doc(db, 'active_exams', examId));
    tempDeleted = true;
  }

  return {
    status: 'recorded',
    id: resultRef.id,
    exam_id: examId,
    percentage,
    xp_earned: xpEarned,
    temp_json_deleted: tempDeleted,
  };
}