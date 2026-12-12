import { useEffect, useState } from "react";
import { StickyNote, Check } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { useFeature } from "@/hooks/useFeature";

const k = (id: string) => `job-note-${id}`;
/** Private notes for a job, saved on this device only. */
export default function JobNotes({ jobId }: { jobId: string }) {
  const feat = useFeature("job-notes");
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { try { setText(localStorage.getItem(k(jobId)) || ""); } catch { /* ignore */ } setSaved(false); }, [jobId]);
  useEffect(() => {
    if (!feat.on) return;
    const t = setTimeout(() => { try { text ? localStorage.setItem(k(jobId), text) : localStorage.removeItem(k(jobId)); setSaved(true); } catch { /* ignore */ } }, 700);
    return () => clearTimeout(t);
  }, [text, jobId, feat.on]);
  if (!feat.on) return null;
  return (
    <section className="surface mt-6 p-5" aria-label="My notes">
      <div className="mb-2 flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold"><StickyNote className="h-4 w-4 text-primary" /> My notes {feat.preview && <span className="rounded bg-amber-500 px-1 text-[10px] text-black">Preview</span>}</h3>{saved && <span className="flex items-center gap-1 text-xs text-emerald-600"><Check className="h-3 w-3" /> Saved</span>}</div>
      <Textarea rows={4} value={text} maxLength={2000} onChange={(e) => { setText(e.target.value); setSaved(false); }} placeholder="Contact person, questions to ask, things to prepare… Only you can see this, and it stays on this device." aria-label="My notes for this job" />
    </section>
  );
}
