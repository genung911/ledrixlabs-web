// /api/billing/usage-alerts — the daily job that sends the allowance emails (owner 2026-12-19, mockup
// DYYyuSuSao7uABqTPGu5hU "Mockup approved"). Vercel Cron calls it (vercel.json) with `Authorization: Bearer $CRON_SECRET`;
// anything else is refused. SQL #202 writes one alert per paying company, billing month and level (80 / 100) the moment
// an inspection crosses the line; this sends what is due to the company owner and marks each one sent, so an alert is
// never sent twice. A send that fails stays unsent and is tried again the next day. Trials, comp companies and companies no longer paying are never in the list.
import { NextResponse } from 'next/server';
import { admin, SITE } from '@/lib/billing/server';
import { FULL_CENTS, INTRO_CENTS, OVERAGE_CENTS, PRICE_KEY } from '@/lib/billing/model';
import { usageEmail, type UsageAlert } from '@/lib/billing/usageEmail';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Due = {
  id: number; level: number; company: string | null; email: string | null; period_from: string; period_to: string;
  used: number; included: number | null; per_seat: number | null; seats: number; seat_price_key: string | null; kind: string | null;
  by_inspector: { name: string; n: number }[];
};

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const key = process.env.RESEND_API_KEY ?? '';
  const from = process.env.BILLING_FROM_EMAIL || 'Ledrix <billing@ledrixlabs.com>';
  if (!key) return NextResponse.json({ error: 'email_not_configured' }, { status: 503 });

  const db = admin();
  const { data, error } = await db.rpc('usage_alerts_due');
  if (error) return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  const due = (data ?? []) as Due[];
  const planUrl = `${SITE}/app/company/plan`;
  let sent = 0, failed = 0;
  for (const d of due) {
    if (!d.email || !d.included || !d.per_seat) { await db.rpc('mark_usage_alert', { p_id: d.id, p_error: 'no owner email or no allowance' }); failed++; continue; }
    // The seat price this company pays: the price it is on, else the one it will start on (launch and early: the intro).
    const intro = d.seat_price_key ? d.seat_price_key === PRICE_KEY.intro : d.kind === 'launch' || d.kind === 'early';
    const alert: UsageAlert = {
      level: d.level === 100 ? 100 : 80, company: d.company || 'Your company', periodFrom: d.period_from, periodTo: d.period_to,
      used: Number(d.used) || 0, included: d.included, seats: Math.max(1, Number(d.seats) || 1), perSeat: d.per_seat,
      seatCents: intro ? INTRO_CENTS : FULL_CENTS, overageCents: OVERAGE_CENTS, byInspector: d.by_inspector ?? [],
    };
    const mail = usageEmail(alert, planUrl);
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: d.email, reply_to: 'kelly@ledrixlabs.com', subject: mail.subject, text: mail.text, html: mail.html }),
    }).catch(() => null);
    if (r?.ok) { await db.rpc('mark_usage_alert', { p_id: d.id, p_error: null }); sent++; }
    else failed++;                                   // left unsent: tomorrow's run tries again
  }
  return NextResponse.json({ due: due.length, sent, failed });
}
