'use client';

// ─── Units found ≠ booked — the office approves (#183, owner 2026-12-14, A4 board 17) ───────────────────────────────
// Shows only on a multi-unit job whose units found on site differ from the units booked. Someone with "Approve unit
// changes" gets Approve, bill N / Approve, keep the price; everyone else sees that it waits. The report cannot be sealed
// until this count is approved (the 'unit_count' gate — on the phone and in Seal & send here).
import { useCallback, useEffect, useState } from 'react';
import { approveUnitChange, loadUnitChange, type UnitChange } from '@/lib/units/unitChange';
import { formatWhen } from '@/components/workspace/ui';

export function UnitChangeCard({ inspectionId, onSettled }: { inspectionId: string; onSettled?: () => void }) {
  const [c, setC] = useState<UnitChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { setC(await loadUnitChange(inspectionId).catch(() => null)); }, [inspectionId]);
  useEffect(() => { load(); }, [load]);

  if (!c || c.found == null || c.booked == null || c.found === c.booked) return null;
  const approved = c.approved === c.found;
  const act = async (bill: boolean) => {
    setBusy(true); setErr(null);
    const r = await approveUnitChange(inspectionId, bill);
    setBusy(false);
    if (typeof r === 'string') { setErr(r); return; }
    setC(r); onSettled?.();
  };
  return (
    <section aria-label="Units found on site" className={`mb-5 rounded-xl border bg-surface ${approved ? 'border-hairline' : 'border-amber-500/60'}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline px-4 py-3">
        <h2 className="text-sm font-semibold text-ink">{c.found} units found · {c.booked} booked</h2>
        <span className="text-xs text-muted">{approved ? `Approved${c.approvedAt ? ` ${formatWhen(c.approvedAt)}` : ''}${c.billed ? ' · billed' : ' · price kept'}` : `Reported ${c.reportedAt ? formatWhen(c.reportedAt) : ''}`}</span>
      </header>
      <div className="flex flex-col gap-3 px-4 py-3">
        {c.note ? <p className="text-sm text-body">Lead’s note: “{c.note}”</p> : null}
        {approved ? (
          <p className="text-sm text-body">The report can be sent.</p>
        ) : c.mayApprove ? (<>
          <p className="text-sm text-body">The report can’t be sent until this is approved. Billing {c.found} units also sets the job’s booked units to {c.found}, so the invoice is redone from it.</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => act(true)} disabled={busy} className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">{busy ? 'Saving…' : `Approve, bill ${c.found} units`}</button>
            <button onClick={() => act(false)} disabled={busy} className="rounded-full border border-hairline px-3 py-1.5 text-xs font-semibold text-ink hover:bg-ink/5 disabled:opacity-50">Approve, keep the price</button>
          </div>
        </>) : (
          <p className="text-sm text-body">Waiting for the office. Someone with “Approve unit changes” approves it before the report can be sent.</p>
        )}
        {err && <p role="alert" className="text-xs text-safety">{err}</p>}
      </div>
    </section>
  );
}
