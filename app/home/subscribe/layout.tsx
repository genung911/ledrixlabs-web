import type { Metadata, Viewport } from 'next';

// /home/subscribe — a light page, phone width (approved mockup, owner 2026-11-28). Safari's bars follow it.
export const metadata: Metadata = { title: 'Ledrix Home Intelligence', robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: '#FFFFFF' };

export default function SubscribeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
