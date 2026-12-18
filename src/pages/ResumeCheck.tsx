import { useState } from "react";
import { CheckCircle2, ScanSearch, XCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useFeature } from "@/hooks/useFeature";
import { checkResume, type CheckResult } from "@/lib/resumeCheck";

function Checker() {
  const [resume, setResume] = useState("");
  const [jd, setJd] = useState("");
  const [r, setR] = useState<CheckResult | null>(null);
  const tone = !r ? "" : r.score >= 70 ? "text-emerald-500" : r.score >= 40 ? "text-amber-500" : "text-red-500";
  return (<>
    <PageHeader icon={ScanSearch} eyebrow="Resume tools" title="Resume keyword check" description="Paste your resume and a job description. See how well they match and which important keywords are missing. Nothing is saved or sent anywhere." />
    <form className="grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); setR(checkResume(resume, jd)); }}>
      <div><label htmlFor="rc-r" className="mb-1 block text-sm font-semibold">Your resume (plain text)</label><Textarea id="rc-r" rows={12} value={resume} onChange={(e) => setResume(e.target.value)} placeholder="Paste your resume text here…" required /></div>
      <div><label htmlFor="rc-j" className="mb-1 block text-sm font-semibold">Job description</label><Textarea id="rc-j" rows={12} value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the job description here…" required /></div>
      <div className="md:col-span-2"><Button type="submit" disabled={resume.trim().length < 20 || jd.trim().length < 20} className="gap-2"><ScanSearch className="h-4 w-4" /> Check match</Button></div>
    </form>
    {r && (
      <section className="surface mt-6 p-5" aria-live="polite">
        <div className="flex flex-wrap items-center gap-5">
          <div className="text-center"><p className={`font-display text-5xl font-extrabold ${tone}`}>{r.score}%</p><p className="text-xs text-muted-foreground">keyword match</p></div>
          <p className="min-w-[12rem] flex-1 text-sm text-muted-foreground">{r.total ? `${r.matched.length} of ${r.total} important keywords from the job description appear in your resume.` : "We could not find keywords in that job description. Paste more of it."}</p>
        </div>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div><h3 className="mb-2 flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Found ({r.matched.length})</h3><div className="flex flex-wrap gap-1.5">{r.matched.map((w) => <span key={w} className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{w}</span>)}{!r.matched.length && <span className="text-sm text-muted-foreground">None yet.</span>}</div></div>
          <div><h3 className="mb-2 flex items-center gap-2 font-semibold"><XCircle className="h-4 w-4 text-red-500" /> Missing ({r.missing.length})</h3><div className="flex flex-wrap gap-1.5">{r.missing.map((w) => <span key={w} className="rounded-full bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-300">{w}</span>)}{!r.missing.length && <span className="text-sm text-muted-foreground">Nothing missing.</span>}</div></div>
        </div>
        {r.tips.length > 0 && <ul className="mt-5 list-disc space-y-1 pl-5 text-sm">{r.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
        <p className="mt-4 text-xs text-muted-foreground">This is a simple word match, not a real recruiter system. Only add keywords for skills you actually have.</p>
      </section>)}
  </>);
}

export default function ResumeCheck() {
  const feat = useFeature("resume-check");
  const shell = (c: React.ReactNode) => <div className="min-h-screen bg-background text-foreground"><Navbar /><main className="container max-w-4xl px-4 py-8">{c}</main><Footer /></div>;
  if (!feat.ready) return null;
  if (!feat.on) return shell(<div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Resume keyword check isn't available yet</h1><p className="mt-2 text-muted-foreground">Check back soon.</p></div>);
  return shell(<>{feat.preview && <p className="mb-4 rounded-lg bg-amber-500 px-3 py-1.5 text-center text-xs font-semibold text-black">Preview — only admins can see this. Publish it in Admin → Feature releases.</p>}<Checker /></>);
}
