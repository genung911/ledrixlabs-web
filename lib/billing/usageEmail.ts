// The allowance emails (owner 2026-12-19, mockup DYYyuSuSao7uABqTPGu5hU "Mockup approved"): one at 80%, one at 100%,
// to a paying company's owner, once per billing month (SQL #202 writes the alert; app/api/billing/usage-alerts sends it).
// Pure — no imports — so scripts/verify-usage-alerts.mjs runs it as is. Everything shown comes from the alert row: the
// billing month, the shared count NOW, the seats, the seat price and who did how many (the same count as Plan & billing).

export type UsageAlert = {
  level: 80 | 100;
  company: string;
  periodFrom: string;          // ISO, inclusive
  periodTo: string;            // ISO, exclusive — the next bill's date
  used: number;
  included: number;
  seats: number;
  perSeat: number;             // inspections each seat adds (30 intro, 40 full)
  seatCents: number;           // what one more inspector costs a month
  overageCents: number;        // each inspection past the total
  byInspector: { name: string; n: number }[];
};
export type Email = { subject: string; text: string; html: string };

const esc = (s: string) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const ordinal = (n: number) => { const t = n % 100, o = n % 10; return `${n}${t >= 11 && t <= 13 ? 'th' : o === 1 ? 'st' : o === 2 ? 'nd' : o === 3 ? 'rd' : 'th'}`; };
// back = milliseconds: the period's end is exclusive, so its last moment (1 ms before) names the last day — the evening a
// Stripe month ends on stays that day, and a midnight end shows the day before.
const DAY = (iso: string, backMs = 0) => new Date(Date.parse(iso) - backMs)
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Denver' });

/** "Dec 11 – Jan 10" — the last day shown is the day of the period's last moment (Mountain time). */
export const periodWords = (a: Pick<UsageAlert, 'periodFrom' | 'periodTo'>) => `${DAY(a.periodFrom)} – ${DAY(a.periodTo, 1)}`;
/** "shared by your 3 inspectors" / "for your inspector". */
export const sharedWords = (seats: number) => (seats > 1 ? `shared by your ${seats} inspectors` : 'for your inspector');
/** Past how many extra inspections a month another seat is cheaper: the seat's price over the extra price, rounded up. */
export const breakEven = (seatCents: number, overageCents: number) => Math.ceil(seatCents / overageCents);

export function usageEmail(a: UsageAlert, planUrl: string): Email {
  const over = Math.max(0, a.used - a.included), left = Math.max(0, a.included - a.used);
  const period = periodWords(a), shared = sharedWords(a.seats), billDay = DAY(a.periodTo), lastDay = DAY(a.periodTo, 1);
  const extra = money(a.overageCents), seat = money(a.seatCents);
  const nth = ordinal(a.seats + 1);
  const full = a.level === 100;
  const subject = full ? `${a.company} has used all ${a.included} inspections this month`
    : `${a.company} has used ${a.used} of ${a.included} inspections this month`;
  const head = full ? `All ${a.included} inspections used` : `${a.used} of ${a.included} inspections used`;
  const pct = Math.min(100, Math.round((a.used / Math.max(1, a.included)) * 100));
  const paras: string[] = full
    ? [
      `Keep working as usual. Each inspection from here to ${lastDay} is ${extra}, added to your bill on ${billDay}.`
        + (over ? ` So far that's ${over} past it: ${money(over * a.overageCents)}.` : ''),
      `If this keeps happening, another inspector is cheaper past ${breakEven(a.seatCents, a.overageCents)} extra inspections a month: ${a.perSeat} more for ${seat}.`,
    ]
    : [
      `Your team has ${left} ${left === 1 ? 'inspection' : 'inspections'} left this month. After that, each inspection is ${extra} and goes on your next bill. Inspections never stop.`,
      `Busy month? A ${nth} inspector adds ${a.perSeat} inspections for ${seat}.`,
    ];
  const rows = full ? a.byInspector.filter(r => r.n > 0) : [];
  const foot = full ? '' : 'You get this once a month at 80%, and once more if you go past your allowance.';

  const text = [head, `${period} · ${shared}`, '', ...paras.flatMap(p => [p, '']),
    ...(rows.length ? [...rows.map(r => `${r.name}: ${r.n}`), ''] : []),
    `See Plan & billing: ${planUrl}`, ...(foot ? ['', foot] : [])].join('\n');

  const html = `<div style="font:15px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:#111;max-width:480px">
<h2 style="font-size:19px;margin:0 0 10px">${esc(head)}</h2>
<div style="height:10px;border-radius:999px;background:#e5e7eb;overflow:hidden;margin:4px 0 6px"><div style="height:10px;width:${pct}%;background:${full ? '#b86e00' : '#111'};border-radius:999px"></div></div>
<p style="font-size:13px;color:#5d6672;margin:0 0 12px">${esc(period)} · ${esc(shared)}</p>
${paras.map(p => `<p style="margin:0 0 12px">${esc(p)}</p>`).join('\n')}
${rows.length ? `<table style="width:100%;border-collapse:collapse;margin:4px 0 12px;font-size:14px">${rows.map(r => `<tr><td style="padding:7px 0;border-top:1px solid #e5e7eb">${esc(r.name)}</td><td style="padding:7px 0;border-top:1px solid #e5e7eb;text-align:right">${r.n}</td></tr>`).join('')}</table>` : ''}
<p style="margin:6px 0 14px"><a href="${esc(planUrl)}" style="display:inline-block;background:#111;color:#fff;border-radius:10px;padding:10px 16px;font-weight:600;font-size:14px;text-decoration:none">See Plan &amp; billing</a></p>
${foot ? `<p style="font-size:13px;color:#5d6672;margin:0">${esc(foot)}</p>` : ''}
</div>`;
  return { subject, text, html };
}
