export type PracticeQ = { id: string; topic: "Aptitude" | "Tech" | "English" | "Career"; q: string; options: string[]; answer: number; why: string };

export const BANK: PracticeQ[] = [
  { id: "a1", topic: "Aptitude", q: "A train 120 m long passes a pole in 6 seconds. Its speed is:", options: ["12 m/s", "20 m/s", "72 m/s", "30 m/s"], answer: 1, why: "Speed = distance / time = 120 / 6 = 20 m/s." },
  { id: "a2", topic: "Aptitude", q: "What is 15% of 240?", options: ["24", "30", "36", "40"], answer: 2, why: "10% is 24 and 5% is 12, so 15% is 36." },
  { id: "a3", topic: "Aptitude", q: "The next number in 2, 6, 12, 20, 30, … is:", options: ["38", "40", "42", "44"], answer: 2, why: "Differences are 4, 6, 8, 10, so the next difference is 12: 30 + 12 = 42." },
  { id: "a4", topic: "Aptitude", q: "If 5 workers finish a job in 12 days, 10 workers finish it in:", options: ["24 days", "6 days", "8 days", "10 days"], answer: 1, why: "Twice the workers take half the time." },
  { id: "a5", topic: "Aptitude", q: "A shop gives 20% off a ₹500 item. The price is:", options: ["₹380", "₹400", "₹420", "₹450"], answer: 1, why: "20% of 500 is 100, so the price is 400." },
  { id: "a6", topic: "Aptitude", q: "The average of 4, 8, 12 and 16 is:", options: ["9", "10", "11", "12"], answer: 1, why: "Sum 40 divided by 4 numbers = 10." },
  { id: "t1", topic: "Tech", q: "Which HTTP status code means “Not Found”?", options: ["200", "301", "404", "500"], answer: 2, why: "404 means the server cannot find the requested resource." },
  { id: "t2", topic: "Tech", q: "In JavaScript, which keyword declares a block-scoped variable that can change?", options: ["var", "let", "const", "def"], answer: 1, why: "let is block-scoped and reassignable; const cannot be reassigned." },
  { id: "t3", topic: "Tech", q: "SQL: which clause filters rows after grouping?", options: ["WHERE", "HAVING", "ORDER BY", "LIMIT"], answer: 1, why: "HAVING filters groups; WHERE filters rows before grouping." },
  { id: "t4", topic: "Tech", q: "What is the time complexity of binary search?", options: ["O(n)", "O(log n)", "O(n log n)", "O(1)"], answer: 1, why: "Each step halves the search space." },
  { id: "t5", topic: "Tech", q: "Which data structure works as First-In-First-Out?", options: ["Stack", "Queue", "Tree", "Graph"], answer: 1, why: "A queue serves items in the order they arrived." },
  { id: "t6", topic: "Tech", q: "In Git, which command saves your staged changes as a snapshot?", options: ["git push", "git add", "git commit", "git clone"], answer: 2, why: "git commit records the staged changes in history." },
  { id: "t7", topic: "Tech", q: "Which of these is NOT a programming paradigm?", options: ["Object-oriented", "Functional", "Procedural", "Hyperlinked"], answer: 3, why: "Hyperlinked is not a paradigm." },
  { id: "t8", topic: "Tech", q: "CSS: which property changes the text colour?", options: ["font-color", "text-style", "color", "foreground"], answer: 2, why: "The color property sets text colour." },
  { id: "e1", topic: "English", q: "Choose the correct sentence.", options: ["He don't like tea.", "He doesn't likes tea.", "He doesn't like tea.", "He not like tea."], answer: 2, why: "With “he/she/it” use “doesn't” and the base verb." },
  { id: "e2", topic: "English", q: "Synonym of “rapid”:", options: ["Slow", "Quick", "Late", "Heavy"], answer: 1, why: "Rapid means fast; quick is the closest." },
  { id: "e3", topic: "English", q: "Fill in the blank: She has been working here ___ 2020.", options: ["for", "since", "from", "at"], answer: 1, why: "Use “since” with a starting point in time." },
  { id: "e4", topic: "English", q: "Antonym of “expand”:", options: ["Grow", "Stretch", "Shrink", "Spread"], answer: 2, why: "Shrink means to become smaller." },
  { id: "e5", topic: "English", q: "Which is a complete sentence?", options: ["Running down the road.", "Because it rained.", "The manager approved the leave.", "After the meeting ended."], answer: 2, why: "It has a subject and a verb and expresses a full thought." },
  { id: "c1", topic: "Career", q: "In an interview, the STAR method stands for:", options: ["Skill, Task, Answer, Result", "Situation, Task, Action, Result", "Story, Time, Aim, Review", "Strength, Test, Action, Reply"], answer: 1, why: "STAR structures answers: Situation, Task, Action, Result." },
  { id: "c2", topic: "Career", q: "The best length for a fresher's resume is usually:", options: ["1 page", "3 pages", "5 pages", "As long as possible"], answer: 0, why: "Recruiters skim; one focused page is best for freshers." },
  { id: "c3", topic: "Career", q: "When asked “Tell me about yourself”, you should:", options: ["Read your whole resume", "Give a short summary of background, skills and goal", "Talk about family problems", "Say there is nothing to tell"], answer: 1, why: "Keep it to about a minute: who you are, what you can do, what you want." },
  { id: "c4", topic: "Career", q: "Before an interview you should:", options: ["Research the company", "Skip sleeping", "Memorise random answers", "Arrive just in time"], answer: 0, why: "Knowing the company lets you give relevant answers and ask good questions." },
  { id: "c5", topic: "Career", q: "A professional email subject line should be:", options: ["Empty", "All capital letters", "Short and specific", "A long paragraph"], answer: 2, why: "A short, specific subject gets opened and understood." },
  { id: "a7", topic: "Aptitude", q: "If x + 7 = 19, then x is:", options: ["10", "11", "12", "13"], answer: 2, why: "19 − 7 = 12." },
  { id: "a8", topic: "Aptitude", q: "How many minutes are in 2.5 hours?", options: ["120", "140", "150", "160"], answer: 2, why: "2.5 × 60 = 150." },
  { id: "t9", topic: "Tech", q: "What does “API” stand for?", options: ["Applied Program Internet", "Application Programming Interface", "Automatic Process Input", "Advanced Page Index"], answer: 1, why: "An API lets programs talk to each other." },
  { id: "t10", topic: "Tech", q: "Which one is a relational database?", options: ["PostgreSQL", "Photoshop", "Figma", "Excel Chart"], answer: 0, why: "PostgreSQL stores data in related tables." },
];

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export { dayKey };
function seeded(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** The same 5 questions for everyone on the same day, mixed across topics. */
export function pickDaily(date: Date, n = 5): PracticeQ[] {
  const rnd = seeded(Number(dayKey(date).replace(/-/g, "")));
  const pool = [...BANK];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, n);
}
export type PracticeState = { streak: number; best: number; lastDay: string; history: { day: string; score: number; total: number }[] };
export const EMPTY_STATE: PracticeState = { streak: 0, best: 0, lastDay: "", history: [] };
/** Records a finished day. Same-day repeats do not add to the streak; a gap of more than one day resets it. */
export function recordDay(state: PracticeState, date: Date, score: number, total: number): PracticeState {
  const today = dayKey(date);
  if (state.lastDay === today) return state;
  const y = new Date(date); y.setDate(date.getDate() - 1);
  const streak = state.lastDay === dayKey(y) ? state.streak + 1 : 1;
  return { streak, best: Math.max(state.best, streak), lastDay: today, history: [{ day: today, score, total }, ...state.history].slice(0, 30) };
}
