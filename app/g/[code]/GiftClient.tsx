'use client';

// /g/<code> — the gift page body (mockup board 11, "approved"): Δ Ledrix Home · "<Giver> gave you 3 months of Ledrix
// Home Intelligence" · what it does · the free card · email + button (POST /api/home/gifts/redeem) · Get Ledrix Home ·
// "Sign in in the app with this email and the gift is already there." A code that's unknown or used up gets a calm line.
import { useState, type CSSProperties } from 'react';
import { LedrixDelta } from '@/components/LedrixDelta';

// The install wording the Ledrix Home invite email uses today (app/api/home/invite-email/route.ts: TestFlight, no public
// App Store link yet). Change both together when Ledrix Home is on the App Store.
const INSTALL_LINE = 'Install Ledrix Home from the TestFlight invite Apple emailed you.';

const C = { bg: '#FFFFFF', text: '#111113', med: '#6B6F76', line: '#E4E6EA', card: '#F5F6F8', red: '#C8312B' };
const page: CSSProperties = { minHeight: '100vh', background: C.bg, color: C.text, fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Helvetica, Arial, sans-serif', colorScheme: 'light' };
const col: CSSProperties = { maxWidth: 420, margin: '0 auto', padding: '28px 16px 40px', boxSizing: 'border-box' };
const blackBtn = (on = true): CSSProperties => ({ width: '100%', background: '#000', color: '#fff', border: 'none', borderRadius: 14, padding: 16, fontSize: 16, fontWeight: 600, cursor: on ? 'pointer' : 'default', opacity: on ? 1 : 0.45, textAlign: 'center', display: 'block', boxSizing: 'border-box' });
const field: CSSProperties = { width: '100%', boxSizing: 'border-box', border: `1px solid ${C.line}`, borderRadius: 12, padding: '14px 14px', fontSize: 16, background: '#fff', color: C.text, marginBottom: 10 };
const body: CSSProperties = { color: C.med, fontSize: 15, lineHeight: 1.5, margin: '0 0 18px' };

const when = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; };

export default function GiftClient({ code, state, giver, then }: { code: string; state: 'ok' | 'unknown' | 'used_up'; giver: string; then: string }) {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [done, setDone] = useState<string | null>(null);

  const redeem = async () => {
    const e = email.trim();
    if (!/.+@.+\..+/.test(e)) { setErr('Enter a valid email.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/home/gifts/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, email: e }), cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(j?.error || 'Something went wrong. Try again.');
      else setDone(String(j.freeUntil ?? ''));
    } catch { setErr('Something went wrong. Try again.'); }
    setBusy(false);
  };

  let main: React.ReactNode;
  if (state !== 'ok') {
    main = (<>
      <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.5, margin: '0 0 14px', lineHeight: 1.2 }}>
        {state === 'used_up' ? `${giver}’s gifts for this year have all been given.` : 'This gift link isn’t working.'}
      </h1>
      <p style={body}>{state === 'used_up' ? 'Each person can give a few a year. Ask them again next year — or ask someone else who uses Ledrix Home.' : 'Check the link you were sent, or ask the person who sent it.'}</p>
    </>);
  } else {
    main = (<>
      <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.5, margin: '0 0 14px', lineHeight: 1.2 }}>{giver} gave you 3 months of Ledrix Home Intelligence</h1>
      <p style={body}>Ledrix Home keeps your home&apos;s record, reminds you what&apos;s due, warns you before a freeze, and checks your appliances for recalls.</p>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 16, marginBottom: 18 }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>Free for 3 months · No card.</div>
        <div style={{ color: C.med, fontSize: 14, lineHeight: 1.5, marginTop: 6 }}>{then}</div>
      </div>
      {done === null ? (<>
        <input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === 'Enter' && !busy && redeem()} style={field} aria-label="Your email" />
        <button type="button" disabled={busy} onClick={redeem} style={blackBtn(!busy)}>{busy ? 'Saving…' : 'Get my 3 months'}</button>
        {err && <p role="alert" style={{ color: C.red, fontSize: 13.5, margin: '10px 0 0' }}>{err}</p>}
      </>) : (
        <p style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.5, margin: '0 0 4px' }}>It&apos;s yours{done ? ` — free through ${when(done)}` : ''}.</p>
      )}
      <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 24, paddingTop: 18 }}>
        <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>Get Ledrix Home</div>
        <p style={{ ...body, margin: '0 0 8px' }}>{INSTALL_LINE}</p>
        <p style={{ ...body, margin: 0 }}>Sign in in the app with this email and the gift is already there.</p>
      </div>
    </>);
  }

  return (
    <main style={page}>
      <div style={col}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 22 }}><LedrixDelta size={26} /><span style={{ fontSize: 17, fontWeight: 600, letterSpacing: -0.2 }}>Ledrix Home</span></div>
        {main}
      </div>
    </main>
  );
}
