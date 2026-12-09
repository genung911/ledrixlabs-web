// ─── /api/places ─────────────────────────────────────────────────────────────
// Server-side proxy for the Google Places / Geocoding APIs used by the Ledrix
// app (PlacesService, address autocomplete, reinspection geo-verify). The app
// ships NO Google key — this route holds it server-side. Needs GOOGLE_PLACES_KEY
// (or the existing GOOGLE_PLACES_API_KEY, also used by /api/pros) in the Vercel
// env. Returns Google's JSON unchanged so client parsing stays identical.
//
// Kinds:
//   ?kind=textsearch   &query=<text>                       → Place Text Search
//   ?kind=details      &place_id=<id>&fields=<whitelist>   → Place Details
//   ?kind=autocomplete &input=<text>                       → Place Autocomplete (US addresses)
//   ?kind=geocode      &address=<text>                     → Geocoding API
//   ?kind=route        &points=lat,lng|lat,lng|…  (2–10)   → Directions API, summed: { status, seconds, meters }
import { NextRequest, NextResponse } from 'next/server';

const KEY = process.env.GOOGLE_PLACES_KEY ?? process.env.GOOGLE_PLACES_API_KEY ?? '';
const GOOGLE = 'https://maps.googleapis.com/maps/api';

// Only the detail fields the app actually consumes may pass through.
const DETAIL_FIELDS = new Set(['formatted_phone_number', 'website', 'address_component']);

function bad(error: string) {
  return NextResponse.json({ status: 'INVALID_REQUEST', error }, { status: 400 });
}

export async function GET(req: NextRequest) {
  if (!KEY) {
    return NextResponse.json(
      { status: 'REQUEST_DENIED', error: 'places key not configured on server' },
      { status: 503 },
    );
  }

  const p = req.nextUrl.searchParams;
  const kind = p.get('kind') ?? 'textsearch';
  let url: string;

  switch (kind) {
    case 'textsearch': {
      const query = (p.get('query') ?? '').trim().slice(0, 120);
      if (!query) return bad('missing query');
      url = `${GOOGLE}/place/textsearch/json?query=${encodeURIComponent(query)}&key=${KEY}`;
      break;
    }
    case 'details': {
      const placeId = (p.get('place_id') ?? '').trim();
      if (!placeId || placeId.length > 256 || !/^[\w-]+$/.test(placeId)) {
        return bad('missing or invalid place_id');
      }
      const fields = (p.get('fields') ?? '')
        .split(',')
        .map(f => f.trim())
        .filter(f => DETAIL_FIELDS.has(f));
      if (fields.length === 0) return bad('missing or unsupported fields');
      url = `${GOOGLE}/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=${fields.join(',')}&key=${KEY}`;
      break;
    }
    case 'autocomplete': {
      const input = (p.get('input') ?? '').trim().slice(0, 120);
      if (input.length < 3) return bad('input too short');
      url = `${GOOGLE}/place/autocomplete/json?input=${encodeURIComponent(input)}&types=address&components=country:us&key=${KEY}`;
      // Bias toward the inspector's actual device location, not this server's own (owner
      // report 2026-07-18: an inspector in ID was getting VA suggestions — with no location
      // signal at all, Google falls back to the REQUESTING SERVER's IP, and Vercel functions
      // commonly run from a Virginia region). locationbias is a soft preference, not a hard
      // filter, so a legitimately farther-out address still surfaces if it's a strong match.
      const lat = p.get('lat'), lng = p.get('lng');
      if (lat && lng && /^-?\d+(\.\d+)?$/.test(lat) && /^-?\d+(\.\d+)?$/.test(lng)) {
        url += `&locationbias=circle:50000@${lat},${lng}`;
        // ORIGIN gives each prediction its distance_meters, so the app can put the nearest first (owner 2026-12-08:
        // "150 W 1st St, I should be seeing the ones in Meridian and Boise before Virginia and Florida").
        url += `&origin=${lat},${lng}`;
      }
      break;
    }
    case 'geocode': {
      const address = (p.get('address') ?? '').trim().slice(0, 200);
      if (!address) return bad('missing address');
      url = `${GOOGLE}/geocode/json?address=${encodeURIComponent(address)}&key=${KEY}`;
      break;
    }
    case 'route': {
      // THE DAY'S DRIVE (owner 2026-12-08: Inspections' "Map This Day · 1 job · 18 min drive"): here → each job in order.
      // Coordinates only (no addresses leave the phone), 2–10 points, summed over the legs, traffic-aware when Google has it.
      const pts = (p.get('points') ?? '').split('|').map(x => x.trim()).filter(Boolean);
      if (pts.length < 2 || pts.length > 10 || !pts.every(x => /^-?\d{1,3}(\.\d+)?,-?\d{1,3}(\.\d+)?$/.test(x))) return bad('points: 2–10 lat,lng');
      const mid = pts.slice(1, -1);
      const dir = `${GOOGLE}/directions/json?origin=${pts[0]}&destination=${pts[pts.length - 1]}`
        + (mid.length ? `&waypoints=${encodeURIComponent(mid.join('|'))}` : '') + `&departure_time=now&key=${KEY}`;
      try {
        const r = await fetch(dir, { cache: 'no-store' });
        const d = await r.json();
        if (d?.status !== 'OK' || !d.routes?.[0]) return NextResponse.json({ status: d?.status ?? 'UPSTREAM_ERROR' });
        const legs: Array<{ duration?: { value: number }; duration_in_traffic?: { value: number }; distance?: { value: number } }> = d.routes[0].legs ?? [];
        const seconds = legs.reduce((t, l) => t + (l.duration_in_traffic?.value ?? l.duration?.value ?? 0), 0);
        const meters = legs.reduce((t, l) => t + (l.distance?.value ?? 0), 0);
        return NextResponse.json({ status: 'OK', seconds, meters });
      } catch { return NextResponse.json({ status: 'UPSTREAM_ERROR' }, { status: 502 }); }
    }
    default:
      return bad('unknown kind');
  }

  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      return NextResponse.json({ status: 'UPSTREAM_ERROR' }, { status: 502 });
    }
    const data = await res.json();
    // Nearest first here too, so a phone on an older build gets the order without an update (same order the app applies).
    if (kind === 'autocomplete' && Array.isArray(data?.predictions)) {
      data.predictions.sort((a: { distance_meters?: number }, b: { distance_meters?: number }) =>
        (a.distance_meters ?? Number.MAX_SAFE_INTEGER) - (b.distance_meters ?? Number.MAX_SAFE_INTEGER));
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ status: 'UPSTREAM_ERROR' }, { status: 502 });
  }
}
