// ─── /api/house-shell — the House sketch's starting shape, by address (owner 2026-12-13) ──────────────────────────
//
// Owner, 2026-12-13: "Let's build that second inspect page that only … I can see" — the House sketch (mockup
// NB4Yuq7eza4Snv8jtvnRZr boards 1–3), shown only on the owner's account. This route draws its starting shape:
//   1. Geocoding (the address → a rooftop point)                         ~$0.005
//   2. Solar buildingInsights (roof planes, pitch, direction)            ~$0.01
//   3. Solar dataLayers + its mask GeoTIFF (the roof outline, traced)    ~$0.075 (1,000 a month free)
//   4. Roads nearestRoads (which side faces the street — a guess the inspector confirms with one tap)  ~$0.01
// About 10¢ a house, so it is LEDRIX ADMINS ONLY (ledrix_admins) — never public (feedback: no paid calls without a cap).
// The key is the existing GOOGLE_PLACES_API_KEY. Returns Ledrix Home's own outline words (houseShape runs, feet).
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { readTiff, shellFromMask, roofOf, lowRoofsOf } from '@/lib/houseSketch/shell';

export const runtime = 'nodejs';
export const maxDuration = 30;

const KEY = process.env.GOOGLE_PLACES_KEY ?? process.env.GOOGLE_PLACES_API_KEY ?? '';
const SUPA_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const PIXEL_M = 0.25;

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

async function getJson(url: string): Promise<any> {
  const r = await fetch(url, { cache: 'no-store' });
  try { return await r.json(); } catch { return {}; }
}

export async function GET(req: NextRequest) {
  if (!KEY) return fail('Maps key not configured.', 503);
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !SUPA_URL || !SERVICE) return fail('Sign in first.', 401);
  const admin = createClient(SUPA_URL, SERVICE);
  const { data: { user }, error } = await admin.auth.getUser(token);
  if (error || !user) return fail('Sign in first.', 401);
  const isAdmin = await admin.from('ledrix_admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!isAdmin.data) return fail('Not available on this account.', 403);

  const address = (req.nextUrl.searchParams.get('address') ?? '').trim().slice(0, 200);
  if (address.length < 6) return fail('Missing address.', 400);

  // 1 · the address → a rooftop point
  const g = await getJson(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${KEY}`);
  const hit = g?.results?.[0];
  const loc = hit?.geometry?.location;
  if (!loc) return NextResponse.json({ ok: false, error: 'Address not found.', step: 'geocode', status: g?.status ?? null });

  // 2 · the roof
  const ins = await getJson(`https://solar.googleapis.com/v1/buildingInsights:findClosest?location.latitude=${loc.lat}&location.longitude=${loc.lng}&requiredQuality=LOW&key=${KEY}`);
  if (ins?.error || !ins?.center) {
    return NextResponse.json({ ok: false, error: 'No roof data for this address.', step: 'solar', formatted: hit.formatted_address ?? null });
  }
  const c = ins.center;

  // 4 · the street side (in parallel with the mask)
  const roadP = getJson(`https://roads.googleapis.com/v1/nearestRoads?points=${c.latitude},${c.longitude}&key=${KEY}`).catch(() => null);

  // 3 · the outline, traced from the roof mask
  let shell: ReturnType<typeof shellFromMask> = null;
  let maskNote: string | null = null;
  let frontBearing: number | null = null;
  try {
    const road = await roadP;
    const sp = road?.snappedPoints?.[0]?.location;
    if (sp) {
      const dx = (sp.longitude - c.longitude) * 111320 * Math.cos(c.latitude * Math.PI / 180), dy = (sp.latitude - c.latitude) * 110540;
      if (Math.hypot(dx, dy) < 80) frontBearing = ((Math.atan2(dx, dy) * 180 / Math.PI) + 360) % 360;
    }
    const dl = await getJson(`https://solar.googleapis.com/v1/dataLayers:get?location.latitude=${c.latitude}&location.longitude=${c.longitude}&radiusMeters=25&view=IMAGERY_LAYERS&requiredQuality=LOW&pixelSizeMeters=${PIXEL_M}&key=${KEY}`);
    if (dl?.maskUrl) {
      const r = await fetch(`${dl.maskUrl}&key=${KEY}`, { cache: 'no-store' });
      if (r.ok) shell = shellFromMask(readTiff(new Uint8Array(await r.arrayBuffer())), PIXEL_M, frontBearing);
      else maskNote = `mask ${r.status}`;
    } else maskNote = dl?.error?.message?.slice(0, 120) ?? 'no mask';
  } catch (e: any) { maskNote = String(e?.message ?? e).slice(0, 120); }

  const roof = roofOf(ins);
  return NextResponse.json({
    ok: !!shell,
    ...(shell ? {} : { error: 'Could not trace the outline.', note: maskNote }),
    formatted: hit.formatted_address ?? null,
    source: 'google-solar',
    imagery: { date: ins.imageryDate ?? null, quality: ins.imageryQuality ?? null },
    shape: shell ? { runs: shell.runs, parts: [] } : null,
    sqft: shell?.sqft ?? null,
    eaveFt: 1.5,
    // Low roofs (a covered patio or porch) in the phone's frame: the size check points at one instead of asking blind.
    lowRoofs: shell ? lowRoofsOf(ins, shell.toHouse, shell.W, shell.D) : [],
    frontHeading: shell?.frontHeading ?? null,
    frontGuessed: frontBearing == null,
    roof,
    fetchedAt: Date.now(),
  });
}
