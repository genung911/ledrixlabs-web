// /c/og — the preview image for a "Ledrix caught this" link (owner 2026-11-28, mockup board 9): a dark navy card,
// Δ Ledrix Home, the headline, the line. Built ONLY from the query params through lib/caught.ts — no database, nothing
// stored. 1200×630, the size iMessage and social previews use.
import { ImageResponse } from 'next/og';
import { caughtCard } from '@/lib/caught';

export const runtime = 'edge';

export function GET(req: Request) {
  const sp: Record<string, string> = {};
  for (const [k, v] of new URL(req.url).searchParams) if (!(k in sp)) sp[k] = v;
  const c = caughtCard(sp);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0E1726', padding: '64px 72px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <svg width="56" height="56" viewBox="0 0 100 100">
            <defs><mask id="g"><rect width="100" height="100" fill="white" /><rect x="29.2" y="74.64" width="20.8" height="12" fill="black" /></mask></defs>
            <path d="M50 15.36 L90 84.64 L10 84.64 Z M47.40 28.86 L20.39 75.64 L74.41 75.64 Z" fill="#FFFFFF" fillRule="evenodd" mask="url(#g)" />
          </svg>
          <div style={{ fontSize: 38, fontWeight: 700, color: '#C9D3E0' }}>Ledrix Home</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 66, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.15, letterSpacing: -1.5 }}>{c.title}</div>
          <div style={{ fontSize: 40, color: '#9FB0C6', marginTop: 26, lineHeight: 1.3 }}>{c.line}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { 'Cache-Control': 'public, max-age=86400, immutable' } },
  );
}
