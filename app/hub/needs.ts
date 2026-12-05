// One line per thing that needs the homeowner — shared by Home's "Needs you" and the Notifications list.
// Colours are the Ledrix Home rule: red only for a sensor alert, orange for upkeep due, slate for repairs, grey for guesses.
import { K } from './ui';
import { ago, dueLabel, shortDate, type Need } from '@/lib/hub/data';

export function needLine(n: Need): { title: string; line: string; tag: string; color: string } {
  switch (n.kind) {
    case 'sens': return { title: n.alert.title, line: [n.alert.room, ago(n.alert.happenedAt)].filter(Boolean).join(' · '), tag: n.alert.level === 'urgent' ? '! Needs a look' : 'Sensor', color: K.red };
    case 'care': { const d = dueLabel(n.reminder); return { title: n.reminder.title, line: n.reminder.lastDone ? `Last done ${shortDate(n.reminder.lastDone)}` : (n.reminder.system ?? 'Upkeep'), tag: d.text, color: K.due }; }
    case 'rep': return { title: n.finding.title, line: ['From your inspection', n.finding.system].filter(Boolean).join(' · '), tag: n.finding.status === 'scheduled' ? 'Scheduled' : n.finding.severity === 'safety' ? 'Safety repair' : 'Repair', color: K.slate };
    case 'guess': return { title: `Look over ${n.items.length} thing${n.items.length === 1 ? '' : 's'} Ledrix guessed`, line: 'Keep what your home has, remove what it doesn’t', tag: '', color: K.faint };
  }
}
