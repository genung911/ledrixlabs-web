// /home/subscribe/done?home=<homeId> — where Stripe Checkout returns after paying: "You're subscribed." and one button,
// Back to Ledrix Home. Showing this page turns nothing on; the signed billing webhook does.
import SubscribeClient from '../SubscribeClient';

export const dynamic = 'force-dynamic';

export default async function SubscribeDonePage({ searchParams }: { searchParams: Promise<{ home?: string | string[] }> }) {
  const sp = await searchParams;
  const homeId = String(Array.isArray(sp.home) ? sp.home[0] : sp.home ?? '').trim().slice(0, 200);
  return <SubscribeClient mode="done" homeId={homeId} price={null} available />;
}
