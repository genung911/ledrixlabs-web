// ─── unitChange — a multi-unit job's units found ≠ booked, and the office's answer (#183, owner 2026-12-14, A4 board 17) ─
// The same calls as the phone (ledrix-app src/core/services/unitCount.ts). The server decides who may approve:
// someone in the job's company with "Approve unit changes" (approve_booking_changes; the owner's by default).
import { workspace } from '@/lib/workspace/client';

export type UnitChange = {
  booked: number | null; found: number | null; approved: number | null; waiting: boolean; mayApprove: boolean;
  note: string | null; billed: boolean | null; reportedAt: string | null; approvedAt: string | null;
};
export type WaitingUnitChange = { inspectionId: string; booked: number | null; found: number; note: string | null; reportedAt: string };

const num = (v: unknown) => (typeof v === 'number' ? v : null);
const parse = (v: any): UnitChange | null => (v && typeof v === 'object' ? {
  booked: num(v.booked), found: num(v.found), approved: num(v.approved), waiting: v.waiting === true, mayApprove: v.may_approve === true,
  note: typeof v.note === 'string' ? v.note : null, billed: typeof v.billed === 'boolean' ? v.billed : null,
  reportedAt: typeof v.reported_at === 'string' ? v.reported_at : null, approvedAt: typeof v.approved_at === 'string' ? v.approved_at : null,
} : null);

export async function loadUnitChange(inspectionId: string): Promise<UnitChange | null> {
  const { data, error } = await workspace.rpc('unit_change', { p_inspection: inspectionId });
  return error ? null : parse(data);
}

/** Approve the count found; bill = also make it the job's booked units (redo the invoice from it). */
export async function approveUnitChange(inspectionId: string, bill: boolean): Promise<UnitChange | string> {
  const { data, error } = await workspace.rpc('approve_unit_change', { p_inspection: inspectionId, p_bill: bill });
  if (error) return /not_allowed/.test(error.message ?? '') ? 'You don’t have “Approve unit changes”. The owner can give it in Team → Permissions.' : 'Not approved. Try again.';
  return parse(data) ?? 'Not approved. Try again.';
}

/** The jobs in your company waiting for an answer (empty without the permission). */
export async function loadWaitingUnitChanges(): Promise<WaitingUnitChange[]> {
  const { data, error } = await workspace.rpc('unit_changes_waiting');
  if (error || !Array.isArray(data)) return [];
  return (data as any[]).map(r => ({ inspectionId: String(r.inspection_id), booked: num(r.booked), found: Number(r.found), note: r.note ?? null, reportedAt: String(r.reported_at ?? '') }));
}
