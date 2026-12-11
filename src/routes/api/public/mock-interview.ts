import { createFileRoute } from '@tanstack/react-router';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { databaseUrl, databaseKey } from '@/lib/database-target';
import { evaluatePrompt, parseEvaluation, parseQuestions, questionsPrompt } from '@/lib/mockInterview';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('questions'), role: z.string().min(2).max(80), level: z.string().max(30), round: z.enum(['technical', 'hr', 'behavioral']), count: z.number().int().min(3).max(10) }),
  z.object({ action: z.literal('evaluate'), role: z.string().min(2).max(80), level: z.string().max(30), round: z.enum(['technical', 'hr', 'behavioral']), question: z.string().min(5).max(400), answer: z.string().max(3000) }),
]);

async function gemini(apiKey: string, prompt: string) {
  // Each model has its own quota, so when one is limited we move on to the next.
  const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest'];
  let status = 0;
  for (const model of models) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.5, responseMimeType: 'application/json' } }),
      signal: AbortSignal.timeout(30000),
    });
    if (res.ok) { const data: any = await res.json(); return (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || '').join(''); }
    status = res.status;
    if (![429, 404, 500, 503].includes(res.status)) break;
  }
  throw new Error(status === 429 ? 'The AI is busy right now. Please try again in a minute.' : `The AI could not answer (code ${status}). Please try again.`);
}

/** Signed-in users only. Unpublished feature: admins only (so the admin can test before publishing). */
export const Route = createFileRoute('/api/public/mock-interview')({
  server: { handlers: { POST: async ({ request }) => {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const url = databaseUrl(), key = databaseKey();
    if (!token || !url || !key) return Response.json({ error: 'Please sign in to practise.' }, { status: 401 });
    const db = createClient(url, key, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: u, error: ue } = await db.auth.getUser(token);
    if (ue || !u.user) return Response.json({ error: 'Please sign in to practise.' }, { status: 401 });
    const flags = await db.from('site_settings').select('value').eq('key', 'feature_flags').maybeSingle();
    if (flags.data?.value?.['mock-interviews']?.published !== true) {
      const admin = await db.rpc('has_role', { _user_id: u.user.id, _role: 'admin' });
      if (admin.error || admin.data !== true) return Response.json({ error: 'Mock interviews are not available yet.' }, { status: 403 });
    }
    let input: z.infer<typeof schema>;
    try { input = schema.parse(await request.json()); } catch { return Response.json({ error: 'Check the role, level and answer and try again.' }, { status: 400 }); }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return Response.json({ error: 'The AI is not set up yet (GEMINI_API_KEY is missing).' }, { status: 503 });
    try {
      if (input.action === 'questions') {
        const questions = parseQuestions(await gemini(apiKey, questionsPrompt(input)), input.count);
        return questions.length ? Response.json({ questions }) : Response.json({ error: 'Could not make questions. Please try again.' }, { status: 502 });
      }
      if (input.answer.trim().length < 3) return Response.json({ evaluation: { score: 0, strengths: [], improvements: ['Type or speak an answer first.'], better: '' } });
      const evaluation = parseEvaluation(await gemini(apiKey, evaluatePrompt(input)));
      return evaluation ? Response.json({ evaluation }) : Response.json({ error: 'Could not score that answer. Please try again.' }, { status: 502 });
    } catch (e) {
      console.error('mock-interview failed', e);
      return Response.json({ error: e instanceof Error ? e.message : 'Something went wrong.' }, { status: 502 });
    }
  } } },
});
