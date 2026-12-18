/** Compares a resume with a job description: which important words are covered and which are missing. */
const STOP = new Set(("a an and are as at be been but by can could do does for from had has have he her his i if in into is it its may more most must no not of on or our out over per should so such than that the their them then there these they this to up us was we were what when which who will with within would you your about across also any all after before between both each few other some very able etc using use used including include experience work working years year strong good great team teams role job candidate looking responsible responsibilities required requirements preferred plus ability skills skill knowledge understanding").split(" "));
const PHRASES = ["machine learning", "data analysis", "data structures", "problem solving", "project management", "customer service", "version control", "unit testing", "rest api", "ci/cd", "node.js", "react.js", "next.js", "vue.js", "spring boot", "power bi", "ms excel", "microsoft excel", "google analytics", "digital marketing", "content writing", "communication skills", "time management", "sql server", "web development", "mobile development", "cloud computing", "object oriented"];
const norm = (t: string) => t.toLowerCase().replace(/[“”‘’]/g, "'").replace(/[^a-z0-9+#./'\s-]/g, " ").replace(/\s+/g, " ").trim();
const words = (t: string) => norm(t).split(" ").map((w) => w.replace(/^[.'/-]+|[.'/-]+$/g, "")).filter(Boolean);

export type CheckResult = { score: number; matched: string[]; missing: string[]; total: number; tips: string[]; resumeWords: number };
export function extractKeywords(jd: string, limit = 25): { word: string; weight: number }[] {
  const text = norm(jd); const out = new Map<string, number>();
  for (const p of PHRASES) { const re = new RegExp(`(^|[^a-z0-9])${p.replace(/[.+/]/g, "\\$&")}([^a-z0-9]|$)`, "g"); const n = (text.match(re) || []).length; if (n) out.set(p, 2 + n); }
  const used = new Set([...out.keys()].flatMap((k) => k.split(" ")));
  const counts = new Map<string, number>();
  for (const w of words(jd)) { if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w) || used.has(w)) continue; counts.set(w, (counts.get(w) || 0) + 1); }
  for (const [w, n] of counts) out.set(w, n + (/[+#.]|^(sql|aws|api|css|html|git)$/.test(w) ? 1 : 0));
  return [...out.entries()].map(([word, weight]) => ({ word, weight })).sort((a, b) => b.weight - a.weight || a.word.localeCompare(b.word)).slice(0, limit);
}
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, "");
export function checkResume(resume: string, jd: string): CheckResult {
  const kws = extractKeywords(jd);
  const rText = ` ${norm(resume)} `; const rStems = new Set(words(resume).map(stem));
  const has = (k: string) => (k.includes(" ") || /[+#./]/.test(k) ? rText.includes(` ${k} `) || rText.includes(k) : rStems.has(stem(k)));
  const matched = kws.filter((k) => has(k.word)), missing = kws.filter((k) => !has(k.word));
  const total = kws.reduce((n, k) => n + k.weight, 0);
  const score = total ? Math.round((matched.reduce((n, k) => n + k.weight, 0) / total) * 100) : 0;
  const rw = words(resume).length, tips: string[] = [];
  if (rw && rw < 150) tips.push("Your resume is quite short. Add more detail about projects, tools and results.");
  if (rw > 900) tips.push("Your resume is long. Aim for one page for freshers, two at most.");
  if (rw && !/\d/.test(resume)) tips.push("Add numbers where you can (users, percentages, marks, team size). They make results concrete.");
  if (missing.length) tips.push(`Work the missing keywords in naturally where they are true for you, starting with: ${missing.slice(0, 3).map((m) => m.word).join(", ")}.`);
  if (score >= 75) tips.push("Strong match. Make sure the top third of the page shows your best fit.");
  return { score, matched: matched.map((k) => k.word), missing: missing.map((k) => k.word), total: kws.length, tips, resumeWords: rw };
}
