import { useState } from "react";
import { Scale, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { Tables } from "@/integrations/supabase/types";
import type { MatchResult } from "@/lib/jobMatch";
import { getJobSkills } from "@/lib/jobFallback";
import { Link } from "@/lib/router-compat";

type Job = Tables<"jobs">;
export const MAX_COMPARE = 3;

/** Floating bar plus side-by-side table for up to three selected jobs. */
const JobCompare = ({ jobs, matches, onRemove, onClear }: { jobs: Job[]; matches: Map<string, MatchResult | null>; onRemove: (id: string) => void; onClear: () => void }) => {
  const [open, setOpen] = useState(false);
  if (jobs.length === 0) return null;

  const rows: [string, (j: Job) => React.ReactNode][] = [
    ["Company", (j) => j.company || "-"],
    ["Location", (j) => j.location || "-"],
    ["Job type", (j) => j.job_type || "-"],
    ["Experience", (j) => j.experience_level || "-"],
    ["Salary", (j) => j.salary_range || "Not listed"],
    ["Deadline", (j) => (j.deadline ? new Date(j.deadline).toLocaleDateString() : "Open")],
    ["Match", (j) => { const m = matches.get(j.id); return m ? `${m.score}%` : "Sign in and add skills"; }],
    ["Skills", (j) => <div className="flex flex-wrap gap-1">{getJobSkills(j).slice(0, 8).map((s) => <Badge key={s} variant="secondary" className="text-[10px]">{s}</Badge>)}</div>],
  ];

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 p-3 shadow-2xl backdrop-blur">
        <div className="container mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <Scale className="h-4 w-4 text-primary" />
            <span className="font-semibold">Compare {jobs.length}/{MAX_COMPARE}</span>
            {jobs.map((j) => (
              <span key={j.id} className="inline-flex max-w-[11rem] items-center gap-1 rounded-full bg-muted px-2 py-1 text-xs">
                <span className="truncate">{j.title}</span>
                <button type="button" aria-label={`Remove ${j.title}`} onClick={() => onRemove(j.id)}><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClear}>Clear</Button>
            <Button size="sm" disabled={jobs.length < 2} onClick={() => setOpen(true)}>{jobs.length < 2 ? "Pick one more" : "Compare now"}</Button>
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-auto">
          <DialogHeader><DialogTitle>Compare jobs</DialogTitle></DialogHeader>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className="w-28 p-2" />
                  {jobs.map((j) => (
                    <th key={j.id} className="p-2 text-left align-top">
                      <Link to={`/jobs/${j.id}`} className="font-display font-semibold text-primary hover:underline">{j.title}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, render]) => (
                  <tr key={label} className="border-t">
                    <th className="p-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</th>
                    {jobs.map((j) => <td key={j.id} className="p-2 align-top">{render(j)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default JobCompare;
