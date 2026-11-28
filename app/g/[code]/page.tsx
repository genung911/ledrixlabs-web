// /g/<code> — someone's personal Ledrix Home gift link (owner 2026-11-28, "Give 3 months free", mockup board 11,
// "approved"). Read on the server with the service role: the link's giver first name and whether they have a gift left
// this calendar year — nothing else about the giver reaches the page. The price after the 3 months is the Stripe Price
// a new subscriber gets now (homeOfferForPage, like /home/subscribe); unknown → "Then the founders' price".
// The redeeming happens in GiftClient → POST /api/home/gifts/redeem.
import { homeOfferForPage } from '@/lib/billing/home';
import { giftLinkByCode, giftsConfigured, giftsLeftFor } from '@/lib/billing/gifts';
import { cleanGiftCode } from '@/lib/billing/giftModel';
import GiftClient from './GiftClient';

export const dynamic = 'force-dynamic';

const per = (cadence: string) => ({ Monthly: 'a month', Yearly: 'a year', Weekly: 'a week', Daily: 'a day' } as Record<string, string>)[cadence] ?? cadence.toLowerCase();

export default async function GiftPage({ params }: { params: Promise<{ code: string }> }) {
  const code = cleanGiftCode((await params).code);
  let state: 'ok' | 'unknown' | 'used_up' = 'unknown', giver = 'Someone';
  if (code && giftsConfigured()) {
    try {
      const link = await giftLinkByCode(code);
      if (link) { giver = link.giver_name || 'Someone'; state = (await giftsLeftFor(link.giver)) > 0 ? 'ok' : 'used_up'; }
    } catch (e) { console.error('gift page', e instanceof Error ? e.message : e); }
  }
  const offer = state === 'ok' ? await homeOfferForPage() : null;
  const then = offer
    ? `Then ${offer.amount} ${per(offer.cadence)}${offer.founder ? ' — the founders’ price —' : ''} if you want to keep it.`
    : 'Then the founders’ price, if you want to keep it.';
  return <GiftClient code={code ?? ''} state={state} giver={giver} then={then} />;
}
