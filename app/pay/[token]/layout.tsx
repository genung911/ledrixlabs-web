import type { Metadata } from 'next';

// A CLIENT'S LINK READS AS THEIR INVOICE (owner 2026-12-12, on an invoice text whose preview said "The AI Backup for Home
// Inspectors": "I don't think it should say the ai backup for inspectors" → client wording). The preview names the
// invoice and the business, read through the same public lookup the page uses (get_invoice_for_payment: only what the
// client may see). The card is the site's logo-only card. Never indexed.
const SUPA_URL  = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SUPA_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  let number = '', business = '';
  try {
    if (SUPA_URL && SUPA_ANON && /^[0-9a-f]{16,128}$/i.test(String(token))) {
      const res = await fetch(`${SUPA_URL}/rest/v1/rpc/get_invoice_for_payment`, {
        method: 'POST', cache: 'no-store',
        headers: { apikey: SUPA_ANON, Authorization: `Bearer ${SUPA_ANON}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_token: token }),
      });
      const inv = res.ok ? await res.json().catch(() => null) : null;
      number = String(inv?.number ?? '').trim();
      business = String(inv?.business ?? '').trim();
    }
  } catch { /* the plain wording below */ }
  const title = `${number ? `Invoice ${number}` : 'Invoice'} · View and pay`;
  const description = business ? `From ${business}` : 'View and pay your home inspection invoice.';
  return {
    title, description,
    openGraph: { title, description, siteName: 'Ledrix', type: 'website' },
    robots: { index: false, follow: false },
  };
}

export default function PayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
