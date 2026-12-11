// Tell company owners a standard changed (owner 2026-12-10: "then I approve a notification for all owners"; #178). Only a
// Ledrix admin can send it, and only after approving the version: every company whose template standards include it gets one
// email per owner. The templates themselves pick up the new version by themselves when their owner opens them
// (lib/templates/operateAuto). Recorded on the check (owners_notified_at) when one is named.
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
const SUPA_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://ledrixlabs.com').replace(/\/+$/, '');
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  if (!SUPA_URL || !SERVICE) return fail(500, 'Not configured.');
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return fail(401, 'Sign in first.');
  const admin = createClient(SUPA_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return fail(401, 'Sign in first.');
  const isAdmin = await admin.from('ledrix_admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!isAdmin.data) return fail(403, 'Only a Ledrix admin can send this.');

  let body: { standard?: unknown; checkId?: unknown; summary?: unknown };
  try { body = await req.json(); } catch { return fail(400, 'Bad request.'); }
  const standard = typeof body.standard === 'string' ? body.standard : '';
  const summary = typeof body.summary === 'string' ? body.summary.slice(0, 2000) : '';
  const ver = await admin.from('operate_library_versions').select('label, version').eq('standard', standard).eq('status', 'published').maybeSingle();
  if (!ver.data) return fail(400, 'That standard has no published version.');

  const ctx = await admin.from('company_template_context').select('company_id, standards').contains('standards', [standard]);
  const companyIds = (ctx.data ?? []).map(r => (r as { company_id: string }).company_id);
  if (!companyIds.length) return NextResponse.json({ ok: true, sent: 0, companies: 0 });
  const owners = await admin.from('company_members').select('email, full_name, company_id').in('company_id', companyIds).eq('role', 'owner');
  const to = [...new Set((owners.data ?? []).map(o => String((o as { email: string | null }).email ?? '').trim()).filter(e => /.+@.+/.test(e)))];

  const key = process.env.RESEND_API_KEY, from = process.env.DEMO_FROM_EMAIL;
  if (!key || !from) return fail(500, 'Email is not configured.');
  const v = ver.data as { label: string; version: string };
  let sent = 0;
  for (const email of to) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: email, subject: `${v.label}'s Standard of Practice was updated`,
        text: `${v.label}'s Standard of Practice (${v.version}) is now in Ledrix. Ledrix updated what your templates require inspectors to operate.\n\n${summary ? `${summary}\n\n` : ''}It is applied to your templates the next time you open them in the Template Builder, and goes live when you publish. Jobs already started keep their rules. Your own settings — proof photos, checklists, reasons — don't change.\n\nSee what changed: ${SITE}/app/templates` }),
    }).catch(() => null);
    if (r?.ok) sent++;
  }
  if (typeof body.checkId === 'string') await admin.from('standard_checks').update({ owners_notified_at: new Date().toISOString() }).eq('id', body.checkId);
  return NextResponse.json({ ok: true, sent, companies: companyIds.length });
}
