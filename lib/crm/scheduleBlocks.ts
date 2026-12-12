// Training days and days off on the office calendar (owner 2026-12-11, mockup 1eveFGCdQLDR8PdGXJwrp5: "Website too? — Yes").
// Reads the same `schedule_blocks` table the app writes (SQL #180). The server decides who may read and write; this only
// draws them. Before #180 runs the table is missing and the calendar simply shows no blocks.
import { workspace } from '@/lib/workspace/client';

export type BlockKind = 'training' | 'off';
export type ScheduleBlock = {
  id: string; kind: BlockKind; member_user_id: string | null; starts_on: string; ends_on: string;
  all_day: boolean; start_time: string | null; end_time: string | null; note: string | null;
};
export const KIND_LABEL: Record<BlockKind, string> = { training: 'Training', off: 'Day off' };
export const BLOCK_CLASS: Record<BlockKind, string> = {
  training: 'bg-[#24425F] text-[#BFD6F0]',
  off: 'bg-[repeating-linear-gradient(135deg,#2A2F36_0_4px,#22262C_4px_8px)] text-[#A3ADB8]',
};

export async function loadScheduleBlocks(from: string, to: string): Promise<ScheduleBlock[]> {
  try {
    const { data, error } = await workspace.from('schedule_blocks')
      .select('id, kind, member_user_id, starts_on, ends_on, all_day, start_time, end_time, note')
      .is('deleted_at', null).lte('starts_on', to).gte('ends_on', from).order('starts_on');
    return error || !data ? [] : (data as ScheduleBlock[]);
  } catch { return []; }
}
export const blocksOn = (blocks: readonly ScheduleBlock[], day: string) => blocks.filter(b => b.starts_on <= day && day <= b.ends_on);
export const blockWho = (b: ScheduleBlock, names: ReadonlyMap<string, string>) =>
  b.member_user_id === null ? 'Whole team' : (names.get(b.member_user_id) ?? 'Team member');
export const blockWhen = (b: ScheduleBlock) => (b.all_day ? 'all day' : `${(b.start_time ?? '').slice(0, 5)}–${(b.end_time ?? '').slice(0, 5)}`);
