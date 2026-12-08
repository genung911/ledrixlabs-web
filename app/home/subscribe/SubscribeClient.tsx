'use client';

// /home/subscribe and /home/subscribe/done — Ledrix Home Intelligence, bought on the website with Stripe (owner
// 2026-11-28; NOT Apple in-app purchase). The Ledrix Home app's "Subscribe on ledrixlabs.com" opens this in Safari with
// ?home=<homeId>. Approved mockup (phone width, light): Δ Ledrix · "Ledrix Home Intelligence" · a card "Monthly · price"
// with "For <address> · signed in as <email>" · black Subscribe · "Payments by Stripe…". After paying: "You're
// subscribed." with one button, "Back to Ledrix Home" (the app's own scheme, ledrixhome — ledrix-app app.config.js).
//
// Signing in is the same email code the Home Record claim uses (Supabase OTP, lib/supabaseClient) — but never makes a
// new account here: the person already has one from the app. Nothing on this page can turn anything on; only the signed
// billing webhook writes home_subscriptions.
//
// Free after an inspection and founders' price (owner 2026-11-28, lib/billing/homeModel.ts): inside the home's free window
// the card says "Free through <date> · from your inspection" and subscribing starts billing when the window ends; the
// price shown is the person's own from /api/home/subscription (a founder keeps the founders' price), else the page's.
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';
import { LedrixDelta } from '@/components/LedrixDelta';

/** Back into the Ledrix Home app on its Home lens (expo-router path; `subscribed=1` lets the app re-check). */
export const HOME_APP_LINK = 'ledrixhome:///HomeScreen?lens=home&subscribed=1';

type Price = { amount: string; cadence: string } | null;
type Sub = {
  active: boolean; status: string | null; currentPeriodEnd: string | null; address?: string | null; available?: boolean;
  freeUntil?: string | null; source?: 'subscription' | 'inspection' | 'gift' | null; founder?: boolean; price?: string | null; founderPrice?: string | null;
};

const C = { bg: '#FFFFFF', text: '#111113', med: '#6B6F76', line: '#E4E6EA', card: '#F5F6F8', red: '#C8312B' };
const page: CSSProperties = { minHeight: '100vh', background: C.bg, color: C.text, fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Helvetica, Arial, sans-serif', colorScheme: 'light' };
const col: CSSProperties = { maxWidth: 420, margin: '0 auto', padding: '28px 16px 40px', boxSizing: 'border-box' };
const blackBtn = (on = true): CSSProperties => ({ width: '100%', background: '#000', color: '#fff', border: 'none', borderRadius: 14, padding: 16, fontSize: 16, fontWeight: 600, cursor: on ? 'pointer' : 'default', opacity: on ? 1 : 0.45, textAlign: 'center', textDecoration: 'none', display: 'block', boxSizing: 'border-box' });
const linkBtn: CSSProperties = { background: 'none', border: 'none', color: C.text, fontSize: 15, fontWeight: 500, textDecoration: 'underline', cursor: 'pointer', padding: 8 };
const field: CSSProperties = { width: '100%', boxSizing: 'border-box', border: `1px solid ${C.line}`, borderRadius: 12, padding: '14px 14px', fontSize: 16, background: '#fff', color: C.text, marginBottom: 10 };
const fine: CSSProperties = { color: C.med, fontSize: 13, lineHeight: 1.5, textAlign: 'center', margin: '14px 0 0' };

const when = (iso: string | null) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null; };
const token = async () => (await supabase.auth.getSession()).data.session?.access_token ?? '';
async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await fetch(path, { method: init?.method ?? 'GET', headers: { Authorization: `Bearer ${await token()}`, ...(init?.body ? { 'Content-Type': 'application/json' } : {}) }, body: init?.body ? JSON.stringify(init.body) : undefined, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || 'Something went wrong. Try again.');
  return j as T;
}

function Mark() {
  return <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 22 }}><LedrixDelta size={26} /><span style={{ fontSize: 17, fontWeight: 600, letterSpacing: -0.2 }}>Ledrix</span></div>;
}

/** The email-code sign-in the Home Record claim uses (LedrixPanel), minus account creation. */
export function SignIn() {
  const [email, setEmail] = useState(''), [code, setCode] = useState('');
  const [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const send = async () => {
    const e = email.trim();
    if (!/.+@.+\..+/.test(e)) { setErr('Enter a valid email.'); return; }
    setBusy(true); setErr('');
    const back = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    const { error } = await supabase.auth.signInWithOtp({ email: e, options: { emailRedirectTo: back, shouldCreateUser: false } });
    setBusy(false);
    if (error) setErr(/signups? not allowed|not found|otp_disabled/i.test(error.message) ? 'No Ledrix Home account uses that email. Use the email you sign in to the app with.' : error.message);
    else setSent(true);
  };
  const verify = async () => {
    const t = code.replace(/\D/g, '');
    if (t.length < 6) { setErr('Enter the 6-digit code from the email.'); return; }
    setBusy(true); setErr('');
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: t, type: 'email' });
    setBusy(false);
    if (error) setErr(/expired|invalid/i.test(error.message) ? 'That code didn’t work. Check the newest email, or send a new code.' : error.message);
  };
  return (
    <div>
      <p style={{ color: C.med, fontSize: 15, lineHeight: 1.5, margin: '0 0 16px' }}>Sign in with the email you use in the Ledrix Home app. We&apos;ll email you a code.</p>
      {!sent ? (<>
        <input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} style={field} aria-label="Email" />
        <button type="button" disabled={busy} onClick={send} style={blackBtn(!busy)}>{busy ? 'Sending…' : 'Email me a code'}</button>
      </>) : (<>
        <p style={{ fontSize: 14, margin: '0 0 10px' }}>Code sent to <b>{email.trim()}</b>.</p>
        <input autoComplete="one-time-code" inputMode="numeric" placeholder="6-digit code" value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => e.key === 'Enter' && verify()} style={{ ...field, letterSpacing: 4, fontSize: 20, textAlign: 'center' }} aria-label="Code" />
        <button type="button" disabled={busy} onClick={verify} style={blackBtn(!busy)}>{busy ? 'Checking…' : 'Sign in'}</button>
        <div style={{ textAlign: 'center' }}><button type="button" onClick={() => { setSent(false); setCode(''); setErr(''); }} style={{ ...linkBtn, fontSize: 13, color: C.med }}>Use a different email</button></div>
      </>)}
      {err && <p role="alert" style={{ color: C.red, fontSize: 13.5, margin: '10px 0 0' }}>{err}</p>}
    </div>
  );
}

export default function SubscribeClient({ mode, homeId, price, available, beta = false }: { mode: 'subscribe' | 'done'; homeId: string; price: Price; available: boolean; beta?: boolean }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [sub, setSub] = useState<Sub | null>(null);
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    if (!session) { setSub(null); return; }
    try { setErr(''); setSub(await call<Sub>(`/api/home/subscription${homeId ? `?home=${encodeURIComponent(homeId)}` : ''}`)); }
    catch (e) { setErr((e as Error).message); }
  }, [session, homeId]);
  useEffect(() => { void load(); }, [load]);

  // The done page arrives a moment before Stripe's webhook lands: look again a few times so Manage subscription appears.
  useEffect(() => {
    if (mode !== 'done' || !session || sub?.source === 'subscription') return;
    let n = 0; const t = setInterval(() => { if (++n > 6) clearInterval(t); else void load(); }, 2500);
    return () => clearInterval(t);
  }, [mode, session, sub?.active, load]);

  const subscribe = async () => {
    setBusy(true); setErr('');
    try { const { url } = await call<{ url: string }>('/api/home/subscribe/checkout', { method: 'POST', body: { homeId } }); window.location.assign(url); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const manage = async () => {
    setBusy(true); setErr('');
    try { const { url } = await call<{ url: string }>('/api/home/subscribe/portal', { method: 'POST', body: { homeId } }); window.location.assign(url); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const signOut = () => supabase.auth.signOut({ scope: 'local' });

  const email = session?.user?.email ?? '';
  // A free window (an inspection's or a gift's) alone is not a subscription: the page still offers Subscribe (billing
  // then starts when it ends).
  const subscribed = mode === 'done' || (!!sub?.active && sub.source === 'subscription');
  const freeFrom = sub?.source === 'gift' ? 'a gift' : 'from your inspection';
  const freeThrough = when(sub?.freeUntil ?? null);
  // Checkout only defers billing to the window's end when that is ≥ 48 hours away (Stripe's rule); closer, it bills now.
  const deferred = !!freeThrough && Date.parse(sub?.freeUntil ?? '') - Date.now() >= 48 * 3600 * 1000;
  const manageRow = session && sub?.status && (
    <div style={{ textAlign: 'center', marginTop: 10 }}><button type="button" disabled={busy} onClick={manage} style={linkBtn}>Manage subscription</button></div>
  );

  let body: React.ReactNode;
  if (session === undefined) body = null;
  else if (beta) {
    body = (<>
      <p style={{ fontSize: 17, lineHeight: 1.5, margin: '0 0 6px', fontWeight: 600 }}>Free while in beta.</p>
      <p style={{ color: C.med, fontSize: 15, lineHeight: 1.5, margin: '0 0 24px' }}>Everything in Ledrix Home is on. Nothing to buy yet.</p>
      <a href={HOME_APP_LINK} style={blackBtn()}>Back to Ledrix Home</a>
    </>);
  } else if (subscribed) {
    const renews = sub?.active && sub.source === 'subscription' ? when(sub.currentPeriodEnd) : null;
    body = (<>
      <p style={{ fontSize: 17, lineHeight: 1.5, margin: '0 0 6px', fontWeight: 600 }}>You&apos;re subscribed.</p>
      <p style={{ color: C.med, fontSize: 15, lineHeight: 1.5, margin: '0 0 24px' }}>{sub?.address ? `${sub.address} · ` : ''}Ledrix Home Intelligence is on{renews ? ` · renews ${renews}` : ''}.</p>
      <a href={HOME_APP_LINK} style={blackBtn()}>Back to Ledrix Home</a>
      {manageRow}
    </>);
  } else if (!homeId) {
    body = session ? (<>
      <p style={{ color: C.med, fontSize: 15, lineHeight: 1.5, margin: '0 0 16px' }}>Open the Ledrix Home app and tap <b>Subscribe on ledrixlabs.com</b> to subscribe for your home.</p>
      {manageRow}
    </>) : <SignIn />;
  } else if (!available || !(sub?.price || price)) {
    body = session && freeThrough
      ? <p style={{ fontSize: 16, lineHeight: 1.5 }}>Free through {freeThrough} · {freeFrom}.</p>
      : <p style={{ color: C.med, fontSize: 16, lineHeight: 1.5 }}>Not available yet.</p>;
  } else if (!session) {
    body = <SignIn />;
  } else {
    body = (<>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: '16px 16px', marginBottom: 18 }}>
        {freeThrough && <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Free through {freeThrough} · {freeFrom}</div>}
        <div style={{ fontSize: 17, fontWeight: 600 }}>{price?.cadence ?? 'Monthly'} · {sub?.price || price?.amount}{sub?.founder ? ' · Founders’ price' : ''}</div>
        <div style={{ color: C.med, fontSize: 13.5, lineHeight: 1.5, marginTop: 6 }}>For {sub?.address || 'your home'} · signed in as {email}</div>
      </div>
      <button type="button" disabled={busy || !sub} onClick={subscribe} style={blackBtn(!busy && !!sub)}>{busy ? 'Opening Stripe…' : 'Subscribe'}</button>
      <p style={fine}>Payments by Stripe.{deferred ? ` Nothing is charged until ${freeThrough}.` : ''} Cancel any time from Account on this site.</p>
      {manageRow}
    </>);
  }

  return (
    <main style={page}>
      <div style={col}>
        <Mark />
        <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.6, margin: '0 0 20px', lineHeight: 1.15 }}>Ledrix Home Intelligence</h1>
        {body}
        {err && <p role="alert" style={{ color: C.red, fontSize: 14, lineHeight: 1.5, margin: '14px 0 0' }}>{err}</p>}
        {session && (
          <p style={{ ...fine, marginTop: 28 }}>{email} · <button type="button" onClick={signOut} style={{ ...linkBtn, fontSize: 13, color: C.med, padding: 0 }}>Sign out</button></p>
        )}
      </div>
    </main>
  );
}
