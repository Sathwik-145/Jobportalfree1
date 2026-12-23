// @ts-nocheck
import { useEffect, useState } from 'react';
import AdminLayout from '@/exam/components/AdminLayout';
import { useAuth } from '@/exam/contexts/ExamAuthContext';
import { fetchStudents, fetchExams } from '@/exam/lib/supabase-helpers';
import { Activity, AlertTriangle, CheckCircle2, Eye } from 'lucide-react';
import { Student, Exam } from '@/exam/types';
import { mailRequestHeaders } from '@/exam/lib/mailRequest';
import { liveState } from '@/exam/lib/reportList';

export default function LiveProctoring() {
  const { exams: ctxExams = [], students: ctxStudents = [] } = useAuth();
  const [students, setStudents] = useState<Student[]>(ctxStudents || []);
  const [exams, setExams] = useState<Exam[]>(ctxExams || []);
  const [tick, setTick] = useState(0);
  const [live, setLive] = useState<any[]>([]);

  // Always keep context as the source of truth (localStorage-backed); try Supabase as a bonus.
  useEffect(() => { setStudents(ctxStudents || []); setExams(ctxExams || []); }, [ctxStudents, ctxExams]);

  useEffect(() => {
    const refresh = async () => {
      try {
        const [s, e] = await Promise.all([fetchStudents(), fetchExams()]);
        if (s && s.length) setStudents(s);
        if (e && e.length) setExams(e);
      } catch { /* offline / no tables — fall back to context state */ }
      try {
        const r = await fetch('/api/public/exam-live', { method: 'POST', headers: await mailRequestHeaders(), body: '{}' });
        const j = await r.json(); if (r.ok) setLive(j.rows || []);
      } catch { /* heartbeat list unavailable; the list below still shows saved status */ }
      setTick(t => t + 1);
    };
    refresh();
    const i = setInterval(refresh, 4000);
    return () => clearInterval(i);
  }, []);

  const examTitle = (id: string) => (exams || []).find(e => e.id === id)?.title || 'Test';
  // One row per student and test: live heartbeat first, then anyone the database already marks as in progress.
  const sessions = (() => {
    const out: any[] = []; const seen = new Set<string>(); const now = Date.now();
    for (const l of live) {
      const st = (students || []).find(x => x.id === l.studentId);
      if (!st) continue;
      seen.add(l.studentId);
      const state = l.finished ? 'done' : liveState(l.lastSeen, false, now);
      out.push({ id: `${l.studentId}:${l.examId}`, student: st, exam: examTitle(l.examId), state, lastSeen: l.lastSeen, startedAt: l.startedAt, section: l.section, counts: l.counts || {}, tabs: Number(l.tabSwitches ?? st.tabSwitchCount ?? 0), max: st.maxTabSwitches || 3, terminated: st.examStatus === 'terminated' });
    }
    for (const st of students || []) {
      if (seen.has(st.id) || !['in_progress', 'terminated'].includes(st.examStatus)) continue;
      const ex = (exams || []).find(e => (e.assignedStudentIds || []).includes(st.id) && (e.status === 'active' || e.status === 'ended'));
      out.push({ id: st.id, student: st, exam: ex?.title || 'Test', state: st.examStatus === 'terminated' ? 'terminated' : 'live', tabs: st.tabSwitchCount || 0, max: st.maxTabSwitches || 3, counts: {}, terminated: st.examStatus === 'terminated' });
    }
    const rank: any = { live: 0, idle: 1, terminated: 2, offline: 3, done: 4 };
    return out.sort((a, b) => (rank[a.state] - rank[b.state]) || String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')));
  })();
  const nLive = sessions.filter(x => x.state === 'live' || x.state === 'idle').length;
  const nDone = sessions.filter(x => x.state === 'done').length;
  const nBad = sessions.filter(x => x.terminated || x.state === 'terminated').length;
  const ago = (t?: string) => { if (!t) return '—'; const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toLocaleString(); };
  const badge: any = { live: ['text-primary', 'Live'], idle: ['text-warning', 'Idle'], offline: ['text-muted-foreground', 'Left the test'], done: ['text-primary', 'Submitted'], terminated: ['text-destructive', 'Terminated'] };

  return (
    <AdminLayout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto">
        <div className="portal-banner flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 rounded-2xl bg-primary bg-gradient-to-br from-primary to-primary/75 text-primary-foreground p-6 sm:p-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
              <Activity className="w-6 h-6 text-primary-foreground animate-pulse" /> Live Proctoring
            </h1>
            <p className="text-primary-foreground/80 text-sm mt-2">Real-time view of students currently taking exams (refresh #{tick})</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-card border rounded-2xl p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">In Progress</p><span className="rounded-xl bg-accent p-2.5 text-accent-foreground"><Activity className="h-5 w-5" /></span></div>
            <p className="text-3xl font-bold text-warning">{nLive}</p>
          </div>
          <div className="bg-card border rounded-2xl p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Submitted</p><span className="rounded-xl bg-accent p-2.5 text-accent-foreground"><CheckCircle2 className="h-5 w-5" /></span></div>
            <p className="text-3xl font-bold text-primary">{nDone}</p>
          </div>
          <div className="bg-card border rounded-2xl p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Terminated</p><span className="rounded-xl bg-accent p-2.5 text-accent-foreground"><AlertTriangle className="h-5 w-5" /></span></div>
            <p className="text-3xl font-bold text-destructive">{nBad}</p>
          </div>
        </div>

        <div className="bg-card border rounded-2xl overflow-hidden">
          <div className="p-4 border-b font-semibold text-sm flex items-center gap-2">
            <Eye className="w-4 h-4" /> Currently Active &amp; Recent Sessions
          </div>
          {sessions.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No active or recent exam sessions.</p>
          ) : (
            <table className="block w-full text-sm sm:table">
              <thead className="hidden sm:table-header-group bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left p-3">Student</th>
                  <th className="text-left p-3">Exam</th>
                  <th className="text-left p-3">Progress</th>
                  <th className="text-left p-3">Tab Switches</th>
                  <th className="text-left p-3">Status</th>
                </tr>
              </thead>
              <tbody className="block space-y-3 bg-muted/30 p-3 sm:table-row-group sm:space-y-0 sm:bg-transparent sm:p-0">
                {sessions.map(x => {
                  const danger = x.tabs >= x.max - 1;
                  const [cls, label] = badge[x.terminated ? 'terminated' : x.state] || badge.offline;
                  const c = x.counts || {};
                  return (
                    <tr key={x.id} className="block rounded-2xl border bg-card p-3 shadow-sm sm:table-row sm:rounded-none sm:border-0 sm:border-t sm:p-0 sm:shadow-none">
                      <td className="block min-w-0 break-words py-2 sm:table-cell sm:p-4">
                        <div className="font-medium">{x.student.name}</div>
                        <div className="text-xs text-muted-foreground">{x.student.email}</div>
                      </td>
                      <td className="block min-w-0 break-words py-2 sm:table-cell sm:p-4">
                        <div>{x.exam}</div>
                        <div className="text-xs text-muted-foreground">{x.section ? `Now: ${x.section}` : ''}</div>
                      </td>
                      <td className="block min-w-0 py-2 text-xs sm:table-cell sm:p-4">
                        {c.mcq ? <div>MCQ answered: {c.mcq}</div> : null}
                        {c.fib ? <div>Fill-ups answered: {c.fib}</div> : null}
                        {c.writing ? <div>Writing answered: {c.writing}</div> : null}
                        {c.code ? <div>Code written: {c.code}</div> : null}
                        {!c.mcq && !c.fib && !c.writing && !c.code && <span className="text-muted-foreground">Nothing answered yet</span>}
                      </td>
                      <td className="block min-w-0 break-words py-2 sm:table-cell sm:p-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${danger ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'}`}>
                          {x.tabs}/{x.max}{danger && <AlertTriangle className="inline w-3 h-3 ml-1" />}
                        </span>
                      </td>
                      <td className="block min-w-0 break-words py-2 sm:table-cell sm:p-4">
                        <span className={`${cls} text-xs font-medium flex items-center gap-1`}>{x.state === 'live' && <span className="w-2 h-2 bg-primary rounded-full animate-pulse" />}{x.state === 'done' && <CheckCircle2 className="w-3 h-3" />}{label}</span>
                        <span className="text-[11px] text-muted-foreground">{x.startedAt ? `Started ${ago(x.startedAt)} · ` : ''}seen {ago(x.lastSeen)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
