// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Zap, Mail, Shuffle, Send, Eye, Copy, Check, Database, Clock, ArrowLeft } from 'lucide-react';
import { Link } from '@/lib/router-compat';
import { Button } from '@/components/ui/button';
import AdminLayout from '@/exam/components/AdminLayout';
import { useAuth } from '@/exam/contexts/ExamAuthContext';
import { fetchSettings } from '@/exam/lib/codexamSettings';
import { mailRequestHeaders } from '@/exam/lib/mailRequest';
import { mergeDefaultTemplates } from '@/exam/lib/mailTemplates';
import { buildSqlPack } from '@/exam/data/sqlPack';
import { DEFAULT_BUFFER_MINUTES, allocatable, mcqOnlyExams, parsePeople } from '@/exam/lib/quickAllocation';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');

/** Give a test to people by email: preview the mail, approve, and the login + mail go out at once. */
export default function QuickAllocate() {
  const { exams, setExams, mcqs, setMcqs } = useAuth();
  const [people, setPeople] = useState('');
  const [examId, setExamId] = useState('');
  const [startAt, setStartAt] = useState('');
  const [buffer, setBuffer] = useState('');
  const [templateId, setTemplateId] = useState('credentials');
  const [templates, setTemplates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    fetchSettings().then(g => setTemplates(mergeDefaultTemplates(g.templates)));
    if (new URLSearchParams(window.location.search).get('mode') === 'mcq') setExamId('__random_mcq');
  }, []);
  const usable = useMemo(() => (exams || []).filter(allocatable), [exams]);
  const mcqCount = useMemo(() => mcqOnlyExams(exams || []).length, [exams]);
  const parsed = useMemo(() => parsePeople(people), [people]);
  const hasSql = (exams || []).some(e => /^sqlp-exam-/.test(e.id));
  const randomMcq = examId === '__random_mcq';
  const loginUrl = `${window.location.origin}/exam-login`;
  const bufferNum = Math.round(Number(buffer));
  const effectiveBuffer = Number.isFinite(bufferNum) && bufferNum >= 5 ? bufferNum : DEFAULT_BUFFER_MINUTES;

  const addSql = () => {
    const pack = buildSqlPack();
    const haveE = new Set(exams.map(e => e.id)); const haveM = new Set(mcqs.map(m => m.id));
    const newE = pack.exams.filter(e => !haveE.has(e.id)); const newM = pack.mcqs.filter(m => !haveM.has(m.id));
    if (!newE.length) return toast.info('SQL tests are already added');
    setMcqs(prev => [...prev, ...newM]); setExams(prev => [...prev, ...newE]);
    toast.success('Added 3 SQL tests (30 questions) as drafts. Start or schedule one in Tests & schedules to give it out.');
  };

  const call = async (isPreview) => {
    const r = await fetch('/api/public/quick-allocate', {
      method: 'POST', headers: await mailRequestHeaders(),
      body: JSON.stringify({ people, examId: randomMcq ? '' : examId, randomMcq, startAt, bufferMinutes: buffer, templateId, loginUrl, preview: isPreview, sendEmail: true, tzOffsetMinutes: -new Date().getTimezoneOffset() }),
    });
    const j = await r.json().catch(() => ({ error: `The server did not answer (status ${r.status}).` }));
    if (!r.ok || j.error) throw new Error(j.error || 'Something went wrong');
    return j;
  };
  const valid = parsed.people.length > 0 && (randomMcq ? mcqCount > 0 : !!examId);
  const doPreview = async () => {
    setBusy(true); setDone(null);
    try { setPreview(await call(true)); } catch (e) { toast.error(e.message); }
    setBusy(false);
  };
  const approve = async () => {
    setBusy(true);
    try {
      const j = await call(false); setDone(j); setPreview(null);
      const mailed = j.results.filter(x => x.mailed).length;
      toast.success(`${j.approved} student${j.approved === 1 ? '' : 's'} added · ${mailed} email${mailed === 1 ? '' : 's'} sent`);
      const bad = j.results.filter(x => !x.ok); if (bad.length) toast.error(bad.map(x => `${x.email}: ${x.error}`).join('\n'));
      if (j.approved && mailed < j.approved) toast.error(/brevo/i.test(j.mailError || '') ? 'Added, but emails could not be sent: the email service key is missing. Copy the details below and share them.' : `Some emails were not sent. ${j.mailError || ''}`);
    } catch (e) { toast.error(e.message); }
    setBusy(false);
  };
  const copy = (x) => { navigator.clipboard.writeText(`Login: ${loginUrl}\nEmail: ${x.email}\nPassword: ${x.password}\nTest: ${x.examTitle}\nOpen: ${fmt(x.start)} to ${fmt(x.end)}`); setCopied(x.email); setTimeout(() => setCopied(''), 1500); };
  const reset = () => { setPreview(null); setDone(null); setPeople(''); };

  return (
    <AdminLayout>
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Zap className="h-6 w-6 text-primary" /> Quick test allocation</h1>
          <p className="text-sm text-muted-foreground">Enter emails, choose a test and when it opens. Logins are created, added to Students, and emailed as soon as you approve.</p>
        </div>
        <Link to="/exam-admin/tests" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Tests & schedules</Link>
      </div>

      <div className="space-y-4 rounded-2xl border bg-card p-5">
        <label className="block text-sm font-semibold">Student emails
          <textarea value={people} onChange={e => { setPeople(e.target.value); setPreview(null); }} rows={4} placeholder={'priya@example.com\nRavi Kumar <ravi@example.com>, sam@example.com'}
            className="mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-primary/30" />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">One per line or separated by commas. “Name &lt;email&gt;” sets the name. {parsed.people.length} valid{parsed.invalid.length ? ` · ${parsed.invalid.length} ignored (${parsed.invalid.slice(0, 2).join(', ')})` : ''}.</span>
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-semibold">Test
            <select value={examId} onChange={e => { setExamId(e.target.value); setPreview(null); }} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-normal">
              <option value="">Choose a test…</option>
              <option value="__random_mcq">🎲 Random MCQ-only test ({mcqCount} available)</option>
              {usable.map(e => <option key={e.id} value={e.id}>{e.title}{e.status === 'scheduled' ? ' (scheduled)' : ''}</option>)}
            </select>
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Only started or scheduled tests are listed. Drafts must be started first.</span>
          </label>
          <label className="block text-sm font-semibold">Email template
            <select value={templateId} onChange={e => { setTemplateId(e.target.value); setPreview(null); }} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-normal">
              {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">When can they start? <span className="font-normal text-muted-foreground">(blank = right now)</span>
            <input type="datetime-local" value={startAt} onChange={e => { setStartAt(e.target.value); setPreview(null); }} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-normal" />
          </label>
          <label className="block text-sm font-semibold">Start window in minutes <span className="font-normal text-muted-foreground">(default {DEFAULT_BUFFER_MINUTES})</span>
            <input type="number" min={5} value={buffer} placeholder={String(DEFAULT_BUFFER_MINUTES)} onChange={e => { setBuffer(e.target.value); setPreview(null); }} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-normal" />
          </label>
        </div>
        <p className="flex items-start gap-2 rounded-xl bg-primary/5 p-3 text-xs text-muted-foreground"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          The test opens for each person {startAt ? <b className="text-foreground">{fmt(new Date(startAt).toISOString())}</b> : <b className="text-foreground">right now</b>} and stays open to start for <b className="text-foreground">{effectiveBuffer} minutes</b>. Before that time it stays locked.</p>

        <div className="flex flex-wrap gap-2">
          <Button onClick={doPreview} disabled={busy || !valid}><Eye className="h-4 w-4" /> {busy && !preview ? 'Preparing…' : 'Preview email'}</Button>
          {!hasSql && <Button variant="outline" onClick={addSql}><Database className="h-4 w-4" /> Add SQL tests</Button>}
          {randomMcq && mcqCount === 0 && <span className="self-center text-xs text-destructive">No started MCQ-only test yet. Start one in Tests & schedules.</span>}
        </div>
      </div>

      {preview && (
        <div className="space-y-3 rounded-2xl border border-primary/30 bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-bold"><Mail className="h-5 w-5 text-primary" /> This is what will be sent</h2>
            <span className="text-xs text-muted-foreground">Template: {preview.templateName} · opens {fmt(preview.window.startIso)} · {preview.window.buffer} min to start</span>
          </div>
          {preview.items.map(it => (
            <div key={it.email} className="overflow-hidden rounded-xl border">
              <div className="space-y-0.5 border-b bg-muted/40 px-4 py-2 text-sm">
                <div><span className="text-muted-foreground">To:</span> <b>{it.name}</b> &lt;{it.email}&gt; <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px]">{it.existing ? 'existing student' : 'new student'}</span></div>
                <div><span className="text-muted-foreground">Subject:</span> <b>{it.subject}</b></div>
                <div><span className="text-muted-foreground">Test:</span> {it.examTitle}</div>
              </div>
              <iframe title={`Mail to ${it.email}`} sandbox="" srcDoc={it.html} className="h-72 w-full bg-white" />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button onClick={approve} disabled={busy}><Send className="h-4 w-4" /> {busy ? 'Sending…' : `Approve & send to ${preview.items.length}`}</Button>
            <Button variant="outline" onClick={() => setPreview(null)} disabled={busy}>Edit details</Button>
          </div>
          <p className="text-xs text-muted-foreground">Passwords for new students are generated when you approve. They appear in the email and in Students.</p>
        </div>
      )}

      {done && (
        <div className="space-y-3 rounded-2xl border border-success/40 bg-card p-5">
          <h2 className="font-bold">Done — {done.approved} student{done.approved === 1 ? '' : 's'} added to Students</h2>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-2">Student</th><th className="p-2">Test</th><th className="p-2">Opens</th><th className="p-2">Closes to new starts</th><th className="p-2">Mail</th><th className="p-2" /></tr></thead>
              <tbody>{done.results.map(x => (
                <tr key={x.email} className="border-t">
                  <td className="p-2"><b>{x.name}</b><div className="text-xs text-muted-foreground">{x.email}</div></td>
                  <td className="p-2">{x.ok ? x.examTitle : <span className="text-destructive">{x.error}</span>}</td>
                  <td className="p-2">{x.ok ? fmt(x.start) : ''}</td><td className="p-2">{x.ok ? fmt(x.end) : ''}</td>
                  <td className="p-2">{x.ok ? (x.mailed ? <span className="text-success">Sent</span> : <span className="text-destructive" title={x.mailError}>Not sent</span>) : ''}</td>
                  <td className="p-2 text-right">{x.ok && <button onClick={() => copy(x)} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs hover:bg-muted">{copied === x.email ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} Copy login</button>}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <div className="flex gap-2"><Button onClick={reset}>Allocate to more people</Button><Link to="/exam-admin/students"><Button variant="outline">Open Students</Button></Link></div>
        </div>
      )}
    </div>
    </AdminLayout>
  );
}
