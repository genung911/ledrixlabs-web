// The monthly standards check (vercel.json crons → GET, owner 2026-12-10, #178). Only the scheduler may run it: Vercel sends
// `Authorization: Bearer <CRON_SECRET>`; anything else is refused. It records what it found and emails the Ledrix admin —
// it never changes the library or a template (lib/standards/watch).
import { NextRequest, NextResponse } from 'next/server';
import { runStandardsCheck } from '@/lib/standards/watch';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  try {
    const results = await runStandardsCheck();
    return NextResponse.json({ ok: true, results: results.map(r => ({ standard: r.standard, changed: r.changed, changes: r.changes.length, error: r.error ?? null })) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String((e as Error).message ?? e) }, { status: 500 });
  }
}
