// /home/subscribe?home=<homeId> — Ledrix Home Intelligence checkout (owner 2026-11-28). The price is read from the
// Stripe Price named by LEDRIX_HOME_PRICE_ID on the server, so no price is written in this code; with no price (or no
// billing) the page says "Not available yet" instead of failing. Everything else happens in SubscribeClient.
import { homePriceForPage } from '@/lib/billing/home';
import SubscribeClient from './SubscribeClient';

export const dynamic = 'force-dynamic';

export default async function SubscribePage({ searchParams }: { searchParams: Promise<{ home?: string | string[] }> }) {
  const sp = await searchParams;
  const homeId = String(Array.isArray(sp.home) ? sp.home[0] : sp.home ?? '').trim().slice(0, 200);
  const price = await homePriceForPage();
  return <SubscribeClient mode="subscribe" homeId={homeId} price={price} available={!!price} />;
}
