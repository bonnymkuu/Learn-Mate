import { collection, addDoc, getDocs, query, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

const DEFAULT_DISTRACTIONS = [
  "👀 Don't blink! Your teacher is watching the clock!",
  '🦓 A zebra just crossed the road outside—stay focused!',
  '🧠 Quick! Is 7 × 8 = 56 or 54? Ignore that, solve THIS one!',
  "⚡ Speed bonus ticking down! Don't overthink it!",
  '🥭 Someone is eating a ripe mango nearby... focus on the numbers!',
  "🚀 Faster than a matatu on Thika Superhighway—let's go!",
  "🔥 Combo streak on the line! Don't miss!",
  "🤖 Buddy says: 'I bet I can solve this faster than you!'",
];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function getRandomDistraction() {
  return DEFAULT_DISTRACTIONS[randInt(0, DEFAULT_DISTRACTIONS.length - 1)];
}

export function generateMathChallenge(difficulty = 'medium') {
  for (let attempt = 1; attempt <= 100; attempt++) {
    let expression = '';
    let result = 0;

    if (difficulty === 'easy') {
      const n1 = randInt(10, 35);
      const n2 = randInt(5, 25);
      const op = Math.random() < 0.5 ? '+' : '-';
      expression = `${n1} ${op} ${n2}`;
      result = op === '+' ? n1 + n2 : n1 - n2;
    } else if (difficulty === 'hard') {
      const n1 = randInt(15, 50);
      const n2 = randInt(10, 40);
      const n3 = randInt(2, 12);
      const op = Math.random() < 0.5 ? '+' : '-';
      const inner = op === '+' ? n1 + n2 : n1 - n2;
      expression = `(${n1} ${op} ${n2}) + ${n3}`;
      result = inner + n3;
    } else {
      const n1 = randInt(20, 60);
      const n2 = randInt(20, 60);
      const op = Math.random() < 0.5 ? '+' : '-';
      expression = `${n1} ${op} ${n2}`;
      result = op === '+' ? n1 + n2 : n1 - n2;
    }

    if (Number.isInteger(result) && result >= 0 && result <= 100) {
      const complexity = attempt > 50 ? 'hard' : attempt > 20 ? 'medium' : difficulty;
      return {
        id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random()}`,
        expression,
        mathQuestion: expression,
        distractionText: getRandomDistraction(),
        answer: result,
        createdAt: new Date().toISOString(),
        complexity,
      };
    }
  }

  const a = randInt(1, 9);
  const b = randInt(1, 9);
  const expr = `${a} + ${b}`;
  return {
    id: `${Date.now()}`,
    expression: expr,
    mathQuestion: expr,
    distractionText: getRandomDistraction(),
    answer: a + b,
    createdAt: new Date().toISOString(),
    complexity: 'easy',
  };
}

export async function saveAssessmentResult({
  assessmentType,
  subject,
  topic = 'General',
  score,
  totalMarks,
  xpEarned = 0,
}) {
  const docRef = await addDoc(collection(db, 'assessment_results'), {
    assessment_type: assessmentType,
    subject,
    topic,
    score,
    total_marks: totalMarks,
    xp_earned: xpEarned,
    created_at: serverTimestamp(),
  });
  return { status: 'saved', id: docRef.id };
}

export async function getAssessmentHistory(maxItems = 30) {
  const q = query(collection(db, 'assessment_results'), orderBy('created_at', 'desc'), limit(maxItems));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}