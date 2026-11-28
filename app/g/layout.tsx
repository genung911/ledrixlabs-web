import type { Metadata, Viewport } from 'next';

// /g/<code> — a Ledrix Home gift link (owner 2026-11-28, mockup board 11): light, phone width, never indexed.
export const metadata: Metadata = {
  title: 'A gift of Ledrix Home Intelligence',
  description: '3 months of Ledrix Home Intelligence, free. No card.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#FFFFFF' };

export default function GiftLayout({ children }: { children: React.ReactNode }) {
  return children;
}
