// /c — "Ledrix caught this" (owner 2026-11-28, mockup board 9). A homeowner shares what Ledrix Home caught; iMessage /
// social previews read the Open Graph title + description + image. Built ONLY from the query params (lib/caught.ts) —
// this page reads no database, calls nothing, and stores nothing. It never shows an address, a name or a dollar amount.
import type { Metadata } from 'next';
import Link from 'next/link';
import { caughtCard } from '@/lib/caught';

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const c = caughtCard(await searchParams);
  const image = `/c/og${c.query ? `?${c.query}` : ''}`;
  return {
    title: c.title,
    description: c.line,
    robots: { index: false, follow: true },
    openGraph: { title: c.title, description: c.line, siteName: 'Ledrix Home', type: 'website', images: [{ url: image, width: 1200, height: 630, alt: c.title }] },
    twitter: { card: 'summary_large_image', title: c.title, description: c.line, images: [image] },
  };
}

export default async function CaughtPage({ searchParams }: { searchParams: SP }) {
  const c = caughtCard(await searchParams);
  return (
    <main style={{ minHeight: '100vh', background: '#FFFFFF', color: '#111113', fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Helvetica, Arial, sans-serif', colorScheme: 'light' }}>
      <div style={{ maxWidth: 420, margin: '0 auto', padding: '28px 16px 40px', boxSizing: 'border-box' }}>
        <div style={{ background: '#0E1726', color: '#FFFFFF', borderRadius: 20, padding: '22px 20px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18, fontSize: 15, fontWeight: 600, color: '#C9D3E0' }}>
            <span aria-hidden style={{ fontSize: 18 }}>Δ</span> Ledrix Home
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.25, letterSpacing: -0.4, margin: '0 0 10px' }}>{c.title}</h1>
          <p style={{ fontSize: 16, lineHeight: 1.5, margin: 0, color: '#C9D3E0' }}>{c.line}</p>
        </div>
        <p style={{ fontSize: 17, lineHeight: 1.5, margin: '22px 0 12px', fontWeight: 600 }}>Ledrix Home watches your house and tells you first.</p>
        <Link href="/home" style={{ display: 'block', background: '#000', color: '#fff', borderRadius: 14, padding: 16, fontSize: 16, fontWeight: 600, textAlign: 'center', textDecoration: 'none' }}>See Ledrix Home</Link>
      </div>
    </main>
  );
}
