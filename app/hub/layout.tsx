import type { Metadata, Viewport } from 'next';
import { Geist } from 'next/font/google';
import HubShell from './HubShell';

// /hub — Ledrix Home on the web: the homeowner's hub at a desk (owner 2026-12-04, mockup UiMdQaEo3pEZVJE2rHMdxB,
// "Mockup approved"). The walk and photos stay on the phone; this is for checking in, notifications and the work list.
const geist = Geist({ subsets: ['latin'], weight: ['300', '400', '500', '600'], display: 'swap' });

export const metadata: Metadata = { title: 'Ledrix Home', robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: '#FFFFFF' };

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return <div className={geist.className}><HubShell>{children}</HubShell></div>;
}
