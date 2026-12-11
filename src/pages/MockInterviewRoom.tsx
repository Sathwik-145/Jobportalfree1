import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/router-compat";
import { useSearchParams } from "@/lib/router-compat";
import { Mic, MicOff, Loader2, ArrowRight, RotateCcw, CheckCircle2, Lightbulb, TrendingUp, History } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { LEVELS, ROUNDS, ROLE_IDEAS, summarize, type Answered, type Evaluation, type RoundId } from "@/lib/mockInterview";

const HISTORY_KEY = "mock-interview-history-v1";
type Past = { at: string; role: string; round: string; average: number; count: number };
const readHistory = (): Past[] => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; } };
const pushHistory = (p: Past) => { try { localStorage.setItem(HISTORY_KEY, JSON.stringify([p, ...readHistory()].slice(0, 10))); } catch { /* storage unavailable */ } };

async function call(token: string, body: object) {
  const res = await fetch("/api/public/mock-interview", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Something went wrong. Please try again.");
  return data;
}
const tone = (s: number) => (s >= 8 ? "text-emerald-600" : s >= 5 ? "text-amber-600" : "text-red-600");

export default function MockInterviewRoom() {
  const { session, user } = useAuth();
  const [params] = useSearchParams();
  const [role, setRole] = useState(params.get("role") || "");
  const [level, setLevel] = useState<string>(LEVELS[0]);
  const [round, setRound] = useState<RoundId>("technical");
  const [count, setCount] = useState(5);
  const [stage, setStage] = useState<"setup" | "ask" | "done">("setup");
  const [questions, setQuestions] = useState<string[]>([]);
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<Evaluation | null>(null);
  const [done, setDone] = useState<Answered[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [past, setPast] = useState<Past[]>([]);
  const rec = useRef<any>(null);
  const SR: any = typeof window !== "undefined" ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;
  useEffect(() => { setPast(readHistory()); return () => rec.current?.stop?.(); }, []);
  const token = session?.access_token || "";

  const start = async () => {
    setError(""); setBusy(true);
    try { const d = await call(token, { action: "questions", role: role.trim(), level, round, count }); setQuestions(d.questions); setIdx(0); setDone([]); setAnswer(""); setResult(null); setStage("ask"); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const submit = async () => {
    rec.current?.stop?.(); setError(""); setBusy(true);
    try { const d = await call(token, { action: "evaluate", role: role.trim(), level, round, question: questions[idx], answer }); setResult(d.evaluation); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const next = () => {
    const all = [...done, { question: questions[idx], answer, evaluation: result! }];
    setDone(all); setAnswer(""); setResult(null);
    if (idx + 1 >= questions.length) { const s = summarize(all); pushHistory({ at: new Date().toISOString(), role: role.trim(), round, average: s.average, count: all.length }); setPast(readHistory()); setStage("done"); }
    else setIdx(idx + 1);
  };
  const toggleMic = () => {
    if (listening) { rec.current?.stop(); return; }
    const r = new SR(); r.lang = "en-IN"; r.continuous = true; r.interimResults = false;
    const base = answer;
    r.onresult = (e: any) => { let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + " "; setAnswer((base ? base + " " : "") + t.trim()); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-background text-foreground"><Navbar /><main className="container max-w-3xl px-4 py-8 md:py-12">{children}</main><Footer /></div>
  );
  if (!user) return shell(
    <div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Mock interviews</h1>
      <p className="mt-2 text-muted-foreground">Sign in to practise and get feedback on every answer.</p>
      <Link to="/login" className="btn-pill btn-pill-accent mt-5 inline-flex h-11 text-sm">Sign in</Link></div>);

  if (stage === "setup") return shell(<>
    <p className="eyebrow mb-2">Mock interview</p>
    <h1 className="font-display text-3xl font-extrabold tracking-tight">Practise like it's the real thing</h1>
    <p className="mt-2 text-muted-foreground">Pick a role, answer one question at a time (type or speak) and get a score with tips after each answer.</p>
    <div className="surface mt-6 space-y-5 p-5 md:p-6">
      <div><label className="text-sm font-semibold">Role you are preparing for</label>
        <Input className="mt-1.5" value={role} maxLength={80} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Frontend developer" />
        <div className="mt-2 flex flex-wrap gap-1.5">{ROLE_IDEAS.map((r) => <button key={r} type="button" onClick={() => setRole(r)} className="rounded-full border bg-background px-2.5 py-1 text-xs hover:bg-muted">{r}</button>)}</div></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="text-sm font-semibold">Experience</label>
          <select value={level} onChange={(e) => setLevel(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-sm">{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></div>
        <div><label className="text-sm font-semibold">Number of questions</label>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-sm">{[3, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
      </div>
      <div><label className="text-sm font-semibold">Round</label>
        <div className="mt-1.5 grid gap-2 sm:grid-cols-3">{ROUNDS.map((r) => (
          <button key={r.id} type="button" onClick={() => setRound(r.id)} aria-pressed={round === r.id} className={`rounded-xl border p-3 text-left text-sm ${round === r.id ? "border-primary bg-primary/10" : "bg-background hover:bg-muted"}`}>
            <b>{r.label}</b><span className="mt-0.5 block text-xs text-muted-foreground">{r.hint}</span></button>))}</div></div>
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      <Button size="lg" className="gap-2" disabled={busy || role.trim().length < 2} onClick={start}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} {busy ? "Preparing questions…" : "Start interview"}</Button>
    </div>
    {past.length > 0 && <div className="mt-8"><p className="eyebrow mb-3 flex items-center gap-2"><History className="h-3.5 w-3.5" /> Your recent practice</p>
      <ul className="space-y-2">{past.map((p) => <li key={p.at} className="surface flex items-center justify-between gap-3 px-4 py-3 text-sm"><span><b>{p.role}</b> · {p.round} · {p.count} questions<span className="block text-xs text-muted-foreground">{new Date(p.at).toLocaleString()}</span></span><b className={tone(p.average)}>{p.average}/10</b></li>)}</ul></div>}
  </>);

  if (stage === "done") { const s = summarize(done); return shell(<>
    <p className="eyebrow mb-2">Interview finished</p>
    <div className="surface p-6 text-center"><p className={`font-display text-6xl font-extrabold ${tone(s.average)}`}>{s.average}<span className="text-2xl text-muted-foreground">/10</span></p><p className="mt-1 font-semibold">{s.label}</p>
      <div className="mt-5 flex justify-center gap-3"><Button onClick={() => { setStage("setup"); }} className="gap-2"><RotateCcw className="h-4 w-4" /> Practise again</Button><Link to="/jobs"><Button variant="outline">Browse jobs</Button></Link></div></div>
    <div className="mt-6 space-y-3">{done.map((d, i) => (
      <details key={i} className="surface p-4"><summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold"><span>{i + 1}. {d.question}</span><b className={tone(d.evaluation.score)}>{d.evaluation.score}/10</b></summary>
        <p className="mt-3 text-sm"><b>Your answer:</b> {d.answer || "—"}</p>
        {d.evaluation.better && <p className="mt-2 text-sm text-muted-foreground"><b>A stronger answer:</b> {d.evaluation.better}</p>}</details>))}</div></>); }

  const last = idx + 1 >= questions.length;
  return shell(<>
    <div className="mb-4 flex items-center justify-between text-sm"><span className="font-semibold">{role} · {ROUNDS.find((r) => r.id === round)?.label}</span><span className="text-muted-foreground">Question {idx + 1} of {questions.length}</span></div>
    <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${((idx + (result ? 1 : 0)) / questions.length) * 100}%` }} /></div>
    <div className="surface p-5 md:p-6"><p className="font-display text-xl font-bold leading-snug">{questions[idx]}</p>
      <Textarea className="mt-4" rows={7} value={answer} disabled={!!result || busy} maxLength={3000} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer, or press the mic and speak…" />
      {error && <p role="alert" className="mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {!result && <div className="mt-4 flex flex-wrap items-center gap-2">
        {SR && <Button type="button" variant={listening ? "destructive" : "outline"} className="gap-2" onClick={toggleMic}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {listening ? "Stop" : "Speak"}</Button>}
        <Button className="gap-2" disabled={busy || answer.trim().length < 3} onClick={submit}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} {busy ? "Scoring…" : "Submit answer"}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => { setAnswer(""); setResult({ score: 0, strengths: [], improvements: ["You skipped this one."], better: "" }); }}>Skip</Button></div>}
    </div>
    {result && <div className="surface mt-5 space-y-3 p-5 md:p-6">
      <p className="flex items-baseline gap-2"><span className={`font-display text-4xl font-extrabold ${tone(result.score)}`}>{result.score}</span><span className="text-muted-foreground">/ 10</span></p>
      {result.strengths.length > 0 && <div><p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-600"><TrendingUp className="h-4 w-4" /> What worked</p><ul className="list-disc pl-5 text-sm">{result.strengths.map((t) => <li key={t}>{t}</li>)}</ul></div>}
      {result.improvements.length > 0 && <div><p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-amber-600"><Lightbulb className="h-4 w-4" /> To improve</p><ul className="list-disc pl-5 text-sm">{result.improvements.map((t) => <li key={t}>{t}</li>)}</ul></div>}
      {result.better && <div className="rounded-xl bg-muted p-3 text-sm"><b>A stronger answer:</b> {result.better}</div>}
      <Button className="gap-2" onClick={next}>{last ? "See my results" : "Next question"} <ArrowRight className="h-4 w-4" /></Button></div>}
  </>);
}
