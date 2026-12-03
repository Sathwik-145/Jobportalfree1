import { useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";
import type { Tables } from "@/integrations/supabase/types";
import { rankSimilar } from "@/lib/similarJobs";
import JobCard from "@/components/JobCard";

/** "You may also like" row on a job page. Renders nothing when no related jobs exist. */
const SimilarJobs = ({ job }: { job: Tables<"jobs"> }) => {
  const [similar, setSimilar] = useState<Tables<"jobs">[]>([]);
  useEffect(() => {
    let cancelled = false;
    supabase.from("jobs").select("*").eq("is_active", true).neq("id", job.id).order("created_at", { ascending: false }).limit(60)
      .then(({ data }) => { if (!cancelled) setSimilar(rankSimilar(job, (data as Tables<"jobs">[]) || [], 3)); });
    return () => { cancelled = true; };
  }, [job.id]);
  if (similar.length === 0) return null;
  return (
    <section className="mt-8" aria-label="Similar jobs">
      <h3 className="mb-4 font-display text-lg font-semibold">You may also like</h3>
      <div className="grid gap-4 md:grid-cols-3">
        {similar.map((j) => <JobCard key={j.id} job={j} showActions={false} />)}
      </div>
    </section>
  );
};

export default SimilarJobs;
