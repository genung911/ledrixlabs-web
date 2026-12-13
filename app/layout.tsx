import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  // No tagline (owner 2026-12-12: "I don't think it should say the ai backup for inspectors" → "Logo only, no line").
  title: 'Ledrix',
  description: 'Ledrix is AI home inspection software. Draft a structured finding the instant you capture a photo (you confirm, adjust, or reject), catch the defect a long day overlooks, and deliver a legal PDF report and a client home portal before you leave the driveway.',
  keywords: ['home inspection software', 'AI home inspection software', 'home inspection app', 'home inspector software', 'AI home inspection assistant', 'inspection report software', 'home inspection report app', 'AI for home inspectors'],
  metadataBase: new URL('https://ledrixlabs.com'),
  openGraph: {
    title: 'Ledrix',
    description: 'AI home inspection software with inspector-verified findings, instant PDF reports, and a client home portal. Inspect the home, not the template — deliver before you leave the driveway.',
    url: 'https://ledrixlabs.com',
    siteName: 'Ledrix Labs',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the workspace's theme boot script (lib/workspace/theme THEME_BOOT_SCRIPT, run from
    // app/app/layout.tsx before hydration) sets data-ws-theme on <html> so a dark preference never flashes light.
    // That attribute is intentionally client-only; this silences the mismatch on THIS element only (not its children).
    <html lang="en" suppressHydrationWarning>
      <body className="bg-ground font-sans text-body antialiased">{children}</body>
    </html>
  );
}
