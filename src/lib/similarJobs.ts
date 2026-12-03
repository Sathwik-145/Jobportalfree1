import { normalizeSkill } from "@/lib/jobMatch";

export interface SimilarJobInput {
  id: string;
  company?: string | null;
  location?: string | null;
  job_type?: string | null;
  skills_required?: string[] | null;
}

/** Ranks other jobs by shared skills (strongest), job type, location and company. Zero-score jobs are dropped. */
export function rankSimilar<T extends SimilarJobInput>(job: SimilarJobInput, candidates: T[], limit = 3): T[] {
  const mine = new Set((job.skills_required || []).map(normalizeSkill));
  const eq = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
  return candidates
    .filter((c) => c.id !== job.id)
    .map((c) => {
      const shared = (c.skills_required || []).filter((s) => mine.has(normalizeSkill(s))).length;
      const score = shared * 3 + (eq(c.job_type, job.job_type) ? 2 : 0) + (eq(c.location, job.location) ? 1 : 0) + (eq(c.company, job.company) ? 1 : 0);
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.c);
}
