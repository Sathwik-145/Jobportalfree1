export type StrengthInput = { full_name?: string; phone?: string; college?: string; degree?: string; graduation_year?: string | number; skills?: string; bio?: string; location?: string; linkedin_url?: string; github_url?: string; hasResume?: boolean };
const CHECKS: { key: string; label: string; weight: number; ok: (p: StrengthInput) => boolean }[] = [
  { key: "name", label: "Add your full name", weight: 10, ok: (p) => !!p.full_name?.trim() },
  { key: "phone", label: "Add a phone number", weight: 10, ok: (p) => !!p.phone?.trim() },
  { key: "skills", label: "List at least 5 skills", weight: 20, ok: (p) => (p.skills || "").split(",").filter((s) => s.trim()).length >= 5 },
  { key: "resume", label: "Upload your resume", weight: 20, ok: (p) => !!p.hasResume },
  { key: "education", label: "Add your college and degree", weight: 15, ok: (p) => !!p.college?.trim() && !!p.degree?.trim() },
  { key: "bio", label: "Write a short bio (at least 40 characters)", weight: 10, ok: (p) => (p.bio || "").trim().length >= 40 },
  { key: "location", label: "Add your location", weight: 5, ok: (p) => !!p.location?.trim() },
  { key: "links", label: "Link LinkedIn or GitHub", weight: 10, ok: (p) => !!p.linkedin_url?.trim() || !!p.github_url?.trim() },
];
export function profileStrength(p: StrengthInput) {
  const done = CHECKS.filter((c) => c.ok(p));
  const score = done.reduce((s, c) => s + c.weight, 0);
  const todo = CHECKS.filter((c) => !c.ok(p)).sort((a, b) => b.weight - a.weight).map((c) => c.label);
  return { score, todo, label: score >= 90 ? "Excellent" : score >= 70 ? "Strong" : score >= 40 ? "Getting there" : "Just started" };
}
