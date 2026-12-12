import { useMemo, useState } from "react";
import { Flame, CheckCircle2, XCircle, RotateCcw, Trophy } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/hooks/useFeature";
import { EMPTY_STATE, dayKey, pickDaily, recordDay, type PracticeState } from "@/lib/dailyPractice";

const KEY = "daily-practice-v1";
const read = (): PracticeState => { try { return { ...EMPTY_STATE, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return EMPTY_STATE; } };
const write = (s: PracticeState) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } };

function Practice() {
  const today = useMemo(() => new Date(), []);
  const qs = useMemo(() => pickDaily(today), [today]);
  const [state, setState] = useState<PracticeState>(read);
  const doneToday = state.lastDay === dayKey(today);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const q = qs[i];
  const choose = (n: number) => { if (picked !== null) return; setPicked(n); if (n === q.answer) setScore((s) => s + 1); };
  const next = () => {
    if (i + 1 < qs.length) { setI(i + 1); setPicked(null); return; }
    const s = recordDay(state, today, score, qs.length); setState(s); write(s); setFinished(true);
  };
  const last = state.history[0];
  return (
    <>
      <PageHeader icon={Flame} eyebrow="Daily practice" title="5 quick questions a day" description="Aptitude, tech, English and career questions. Keep your streak going by finishing once every day." />
      <div className="mb-5 grid grid-cols-3 gap-3 text-center">
        {[["Streak", `${state.streak} 🔥`], ["Best", String(state.best)], ["Last score", last ? `${last.score}/${last.total}` : "—"]].map(([k, v]) => <div key={k} className="surface p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="font-display text-xl font-extrabold">{v}</p></div>)}
      </div>
      {finished || (doneToday && i === 0 && picked === null && !finished && false) ? (
        <div className="surface p-8 text-center"><Trophy className="mx-auto mb-3 h-10 w-10 text-primary" /><p className="font-display text-3xl font-extrabold">{score}/{qs.length}</p>
          <p className="mt-1 text-muted-foreground">{score === qs.length ? "Perfect! Come back tomorrow for a new set." : "Nice work. Come back tomorrow for a new set."}</p>
          <p className="mt-2 text-sm font-semibold">Streak: {state.streak} day{state.streak === 1 ? "" : "s"}</p></div>
      ) : (
        <div className="surface p-5 md:p-6">
          <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground"><span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">{q.topic}</span><span>Question {i + 1} of {qs.length}</span></div>
          <p className="font-display text-lg font-bold leading-snug">{q.q}</p>
          <div className="mt-4 grid gap-2">{q.options.map((o, n) => {
            const state2 = picked === null ? "" : n === q.answer ? "border-emerald-500 bg-emerald-500/10" : n === picked ? "border-red-500 bg-red-500/10" : "opacity-60";
            return <button key={o} type="button" disabled={picked !== null} onClick={() => choose(n)} className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${picked === null ? "hover:bg-muted" : ""} ${state2}`}>{o}{picked !== null && n === q.answer && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}{picked === n && n !== q.answer && <XCircle className="h-4 w-4 text-red-500" />}</button>;
          })}</div>
          {picked !== null && <div className="mt-4 rounded-xl bg-muted p-3 text-sm"><b>{picked === q.answer ? "Correct. " : "Not quite. "}</b>{q.why}</div>}
          {picked !== null && <Button className="mt-4" onClick={next}>{i + 1 < qs.length ? "Next question" : "Finish"}</Button>}
          {doneToday && <p className="mt-3 text-xs text-muted-foreground">You already finished today's set — you can still practise it again; your streak will not change.</p>}
        </div>)}
      {finished && <Button variant="outline" className="mt-4 gap-2" onClick={() => { setI(0); setPicked(null); setScore(0); setFinished(false); }}><RotateCcw className="h-4 w-4" /> Practise again</Button>}
    </>
  );
}

export default function DailyPractice() {
  const feat = useFeature("daily-practice");
  const shell = (c: React.ReactNode) => <div className="min-h-screen bg-background text-foreground"><Navbar /><main className="container max-w-2xl px-4 py-8">{c}</main><Footer /></div>;
  if (!feat.ready) return null;
  if (!feat.on) return shell(<div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Daily practice isn't available yet</h1><p className="mt-2 text-muted-foreground">Check back soon.</p></div>);
  return shell(<>{feat.preview && <p className="mb-4 rounded-lg bg-amber-500 px-3 py-1.5 text-center text-xs font-semibold text-black">Preview — only admins can see this. Publish it in Admin → Feature releases.</p>}<Practice /></>);
}
