'use client';

// The hub's frame: sign in (the same emailed code as the Home Record and /home/subscribe — never makes an account),
// pick the home, then the header and the left menu around each page. The pages read the loaded home from HubContext.
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';
import { LedrixDelta } from '@/components/LedrixDelta';
import { SignIn } from '@/app/home/subscribe/SubscribeClient';
import { loadHome, myHomes, needsOf, type HomeRef, type HubData } from '@/lib/hub/data';
import { K, small, link } from './ui';

type Hub = { data: HubData; reload: () => Promise<void>; userId: string };
const HubCtx = createContext<Hub | null>(null);
export function useHub(): Hub {
  const h = useContext(HubCtx);
  if (!h) throw new Error('useHub outside the hub');
  return h;
}

const NAV = [
  { href: '/hub', label: 'Home' },
  { href: '/hub/notifications', label: 'Notifications' },
  { href: '/hub/sensors', label: 'Sensors' },
  { href: '/hub/work', label: 'Work' },
  { href: '/hub/house', label: 'House' },
  { href: '/hub/history', label: 'History' },
];
const HOME_KEY = 'ledrix_hub_home';

const CSS = `
.hub-body{display:flex;align-items:flex-start}
.hub-nav{flex:0 0 232px;padding:20px 14px;display:flex;flex-direction:column;gap:2px;box-sizing:border-box;position:sticky;top:0}
.hub-nav a{min-height:44px;padding:0 12px;border-radius:10px;display:flex;align-items:center;color:${K.ink};text-decoration:none}
.hub-nav a:hover{color:${K.copper}}
.hub-nav a[aria-current=page]{background:#fff;font-weight:600;color:${K.copper}}
.hub-main{flex:1 1 auto;min-width:0;padding:24px max(28px,env(safe-area-inset-right,0px)) 48px 28px;box-sizing:border-box;display:flex;flex-direction:column;gap:20px}
.hub-cols{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start}
.hub-cols>*{min-width:0}
@media (max-width:760px){
  .hub-body{flex-direction:column}
  .hub-nav{position:static;flex:none;width:100%;flex-direction:row;overflow-x:auto;padding:10px 12px;gap:4px;border-bottom:1px solid ${K.line};background:${K.bg}}
  .hub-nav a{white-space:nowrap;min-height:40px}
  .hub-main{padding:18px 16px 40px}
  .hub-addr{display:none}
}
`;

export default function HubShell({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}><Shell>{children}</Shell></Suspense>;
}

function Shell({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [homes, setHomes] = useState<HomeRef[] | null>(null);
  const [data, setData] = useState<HubData | null>(null);
  const [err, setErr] = useState('');
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id ?? '';
  useEffect(() => {
    if (!userId) { setHomes(null); setData(null); return; }
    myHomes(userId).then(setHomes).catch(e => setErr((e as Error).message));
  }, [userId]);

  // Which home: ?home= when given, else the one picked last time, else the first.
  const home = useMemo(() => {
    if (!homes?.length) return null;
    let saved = ''; try { saved = localStorage.getItem(HOME_KEY) ?? ''; } catch { /* private mode */ }
    const want = params.get('home') || saved;
    return homes.find(h => h.id === want) ?? homes[0];
  }, [homes, params]);

  const reload = useCallback(async () => {
    if (!home || !userId) return;
    try { setErr(''); setData(await loadHome(home, userId)); } catch { setErr('Could not load your home. Try again.'); }
  }, [home, userId]);
  useEffect(() => { setData(null); void reload(); }, [reload]);

  const pick = (id: string) => { try { localStorage.setItem(HOME_KEY, id); } catch { /* ignore */ } router.replace(`${path}?home=${encodeURIComponent(id)}`); };
  const needs = data ? needsOf(data).length : 0;

  if (session === undefined) return <Frame />;
  if (!session) return (
    <Frame>
      <div style={{ maxWidth: 420, margin: '8vh auto 0', padding: '0 16px' }}>
        <div style={{ background: '#fff', borderRadius: 18, padding: 24 }}>
          <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>Ledrix Home</h1>
          <SignIn />
        </div>
        <p style={{ ...small, textAlign: 'center', marginTop: 14 }}>Walking the house and taking photos happen in the Ledrix Home app on your phone.</p>
      </div>
    </Frame>
  );
  if (homes && !homes.length) return (
    <Frame onSignOut>
      <div style={{ maxWidth: 480, margin: '8vh auto 0', padding: '0 16px', ...small, fontSize: 15 }}>
        No home is linked to {session.user.email}. Set up your home in the Ledrix Home app, or ask the owner to add you, then come back here.
      </div>
    </Frame>
  );

  return (
    <Frame onSignOut home={home} homes={homes ?? []} pick={pick}>
      <div className="hub-body">
        <nav className="hub-nav" aria-label="Ledrix Home">
          {NAV.map(n => (
            <Link key={n.href} href={home ? `${n.href}?home=${encodeURIComponent(home.id)}` : n.href} aria-current={path === n.href ? 'page' : undefined}>
              <span style={{ flexGrow: 1 }}>{n.label}</span>
              {n.label === 'Notifications' && needs > 0 && <span style={{ fontSize: 13, color: K.dim, marginLeft: 8 }}>{needs}</span>}
            </Link>
          ))}
        </nav>
        <main className="hub-main">
          {err && <div role="alert" style={{ background: '#fff', borderRadius: 12, padding: 14, fontSize: 14 }}>{err} <button type="button" onClick={() => void reload()} style={link}>Try again</button></div>}
          {data ? <HubCtx.Provider value={{ data, reload, userId }}>
            {data.errors.length > 0 && <div style={{ ...small }}>Some parts didn’t load ({data.errors.join(', ')}). <button type="button" onClick={() => void reload()} style={{ ...link, fontSize: 13 }}>Try again</button></div>}
            {children}
          </HubCtx.Provider> : !err && <div style={small}>Loading your home…</div>}
        </main>
      </div>
    </Frame>
  );
}

function Frame({ children, onSignOut, home, homes, pick }: { children?: ReactNode; onSignOut?: boolean; home?: HomeRef | null; homes?: HomeRef[]; pick?: (id: string) => void }) {
  return (
    <div style={{ minHeight: '100vh', background: K.bg, color: K.ink, fontSize: 15, colorScheme: 'light' }}>
      <style>{CSS}</style>
      <header style={{ minHeight: 64, padding: '0 max(20px, env(safe-area-inset-right, 0px)) 0 max(20px, env(safe-area-inset-left, 0px))', display: 'flex', alignItems: 'center', gap: 14, borderBottom: `1px solid ${K.line}`, background: '#fff' }}>
        <LedrixDelta size={24} />
        <span style={{ fontWeight: 600, fontSize: 17 }}>Ledrix Home</span>
        <span style={{ flexGrow: 1 }} />
        {homes && homes.length > 1 && pick ? (
          <select aria-label="Which home" value={home?.id ?? ''} onChange={e => pick(e.target.value)} style={{ font: 'inherit', fontSize: 14, color: K.dim, border: `1px solid ${K.line}`, borderRadius: 10, padding: '6px 8px', background: '#fff', maxWidth: '40vw' }}>
            {homes.map(h => <option key={h.id} value={h.id}>{h.address ?? 'Your home'}</option>)}
          </select>
        ) : home ? <span className="hub-addr" style={{ fontSize: 14, color: K.dim }}>{home.address ?? 'Your home'}</span> : null}
        {onSignOut && <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })} style={{ ...link, color: K.dim, fontWeight: 500, fontSize: 14 }}>Sign out</button>}
      </header>
      {children}
    </div>
  );
}
