import { createFileRoute } from '@tanstack/react-router';

const noStore = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
type PageState = 'ask' | 'approved' | 'denied' | 'error';
const ICONS: Record<PageState, string> = {
  ask: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9.5 12.5l2 2 3.5-4"/>',
  approved: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
  denied: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  error: '<path d="M12 4l9 16H3L12 4z"/><path d="M12 10v4M12 17.5v.1"/>',
};
const PAGE_CSS = `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;background:radial-gradient(900px 500px at 10% -10%,#dbe4ff,transparent),radial-gradient(800px 500px at 100% 110%,#ffe3d2,transparent),#f6f7fb}
.card{width:100%;max-width:440px;background:#fff;border:1px solid #e5e7eb;border-radius:24px;padding:32px 28px;text-align:center;box-shadow:0 30px 60px -30px rgba(30,41,90,.35)}
.badge{width:64px;height:64px;border-radius:18px;display:grid;place-items:center;margin:0 auto 18px;background:#e8edff;color:#2f4bd6}
.badge svg{width:32px;height:32px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.approved .badge{background:#dcfce7;color:#15803d}.denied .badge,.error .badge{background:#fee2e2;color:#b91c1c}
h1{margin:0 0 6px;font-size:22px;letter-spacing:-.01em}p{margin:0;color:#475569;font-size:14.5px}
dl{margin:20px 0 0;padding:14px 16px;border-radius:16px;background:#f1f5f9;text-align:left;font-size:13.5px}dt{color:#64748b;font-size:11.5px;text-transform:uppercase;letter-spacing:.08em;margin-top:8px}dt:first-child{margin-top:0}dd{margin:2px 0 0;font-weight:600;word-break:break-all}
form{display:grid;gap:10px;margin-top:22px}button{font:inherit;font-weight:600;border:0;border-radius:14px;padding:13px 16px;cursor:pointer;transition:transform .15s,box-shadow .15s}button:hover{transform:translateY(-1px)}
.yes{background:#2f4bd6;color:#fff;box-shadow:0 14px 26px -14px #2f4bd6}.no{background:#fff;color:#b91c1c;border:1px solid #fecaca}
.note{margin-top:18px;font-size:12.5px;color:#64748b}
@media (prefers-color-scheme:dark){body{color:#e5e7eb;background:radial-gradient(900px 500px at 10% -10%,#1b2450,transparent),#0b1020}.card{background:#121a33;border-color:#243055;box-shadow:none}p{color:#aab4cf}dl{background:#0e1630}dt{color:#8b97b8}.badge{background:#1d2a5c;color:#9db0ff}.approved .badge{background:#12341f;color:#4ade80}.denied .badge,.error .badge{background:#3a1717;color:#f87171}.no{background:transparent;border-color:#5b2a2a;color:#f87171}.note{color:#8b97b8}}`;
function approvalPage(token: string, opts: { state?: PageState; title?: string; message?: string; who?: string; when?: string } = {}) {
  const valid = /^[0-9a-f-]{72}$/i.test(token);
  const state: PageState = opts.state || 'ask';
  const asking = state === 'ask' && valid;
  const title = opts.title || (asking ? 'Approve this admin sign-in?' : 'Admin sign-in approval');
  const message = opts.message || (asking ? 'Approve only if you recognise this sign-in. Just opening this page does not approve anything.' : 'This link is not valid. Sign in again to get a new request.');
  const details = asking && (opts.who || opts.when)
    ? `<dl>${opts.who ? `<dt>Account</dt><dd>${esc(opts.who)}</dd>` : ''}${opts.when ? `<dt>Requested</dt><dd>${esc(opts.when)}</dd>` : ''}</dl>` : '';
  const form = asking
    ? `<form method="post"><input type="hidden" name="token" value="${esc(token)}"><button class="yes" name="decision" value="approved">Approve sign-in</button><button class="no" name="decision" value="denied">Deny sign-in</button></form><p class="note">This request expires 15 minutes after it was sent.</p>` : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Admin sign-in approval | JobPortalFree</title><style>${PAGE_CSS}</style></head><body><main class="card ${state}"><div class="badge"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[asking ? 'ask' : state === 'ask' ? 'error' : state]}</svg></div><h1>${esc(title)}</h1><p>${esc(message)}</p>${details}${form}</main></body></html>`;
  return new Response(html, { headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });
}
export const Route = createFileRoute('/api/public/admin-approval')({
  server: { handlers: {
    GET: async ({ request }) => {
      const url = new URL(request.url);
      if (url.searchParams.has('token')) {
        const token = url.searchParams.get('token') || '';
        try {
          const { describeApproval } = await import('@/lib/admin-approval.server');
          const info = await describeApproval(token);
          if (info?.state === 'decided') return approvalPage(token, { state: 'error', title: 'Already answered', message: 'This request was already approved or denied. Sign in again for a new one.' });
          if (info?.state === 'expired') return approvalPage(token, { state: 'error', title: 'Request expired', message: 'This request is older than 15 minutes. Sign in again for a new one.' });
          return approvalPage(token, { who: info?.email, when: info ? new Date(info.createdAt).toUTCString() : undefined });
        } catch { return approvalPage(token); }
      }
      try { const { readApproval } = await import('@/lib/admin-approval.server'); return Response.json(await readApproval(request), { headers: noStore }); }
      catch (error) { return Response.json({ error: error instanceof Error ? error.message : 'Could not check approval' }, { status: 403, headers: noStore }); }
    },
    POST: async ({ request }) => {
      try {
        if (request.headers.get('content-type')?.includes('application/x-www-form-urlencoded')) {
          const form = await request.formData();
          const token = String(form.get('token') || '');
          const decision = form.get('decision');
          if (decision !== 'approved' && decision !== 'denied') throw new Error('Invalid decision');
          const { decideApproval } = await import('@/lib/admin-approval.server');
          await decideApproval(token, decision);
          return decision === 'approved'
            ? approvalPage('', { state: 'approved', title: 'Sign-in approved', message: 'You can close this tab. The admin page opens by itself in a few seconds.' })
            : approvalPage('', { state: 'denied', title: 'Sign-in denied', message: 'Admin access stays blocked for that sign-in.' });
        }
        const input = await request.json() as { action?: string; enabled?: boolean; id?: string; decision?: string };
        const helpers = await import('@/lib/admin-approval.server');
        if (input.action === 'settings' && typeof input.enabled === 'boolean') return Response.json(await helpers.saveApprovalSettings(request, input.enabled), { headers: noStore });
        if (input.action === 'list') return Response.json(await helpers.listPending(request), { headers: noStore });
        if (input.action === 'decide' && (input.decision === 'approved' || input.decision === 'denied')) return Response.json(await helpers.decideById(request, String(input.id || ''), input.decision), { headers: noStore });
        if (input.action !== 'request') throw new Error('Invalid request');
        return Response.json(await helpers.requestApproval(request), { headers: noStore });
      } catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : 'Could not process approval' }, { status: 400, headers: noStore });
      }
    },
  } },
});