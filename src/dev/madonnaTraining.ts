import type { TFunction } from 'i18next';
import { trainingNote, type MadonnaRow } from './madonnaStatus';
import { sameDay, wallAt } from './statusClock';

/** Why and when a dated note closes a piste, in words. Null once it is over, or more than a day ahead. */
export function trainingText(row: MadonnaRow, now: number, retrievedAt: string, t: TFunction): { active: boolean; text: string } | null {
  const training = trainingNote(row, retrievedAt);
  if (!training || now >= training.end) return null;
  const time = (at: number) => { const { hour, minute } = wallAt(at); return `${hour}:${String(minute).padStart(2, '0')}`; };
  const reason = t(training.race ? 'closureReason.race' : 'closureReason.training');
  const part = training.part === 'lower' ? 'Lower' : training.part === 'upper' ? 'Upper' : '';
  const active = now >= training.start;
  if (!active && sameDay(wallAt(now), wallAt(training.start))) {
    return { active, text: t(`closureReason.closesAt${part}`, { time: time(training.start), reason }) };
  }
  if (!active && !sameDay(wallAt(now + 24 * 60 * 60_000), wallAt(training.start))) return null;
  const when = active ? training.allDay ? t('closureReason.allDay') : t('closureReason.until', { time: time(training.end) })
    : training.allDay ? t('closureReason.tomorrow') : t('closureReason.tomorrowAt', { start: time(training.start), end: time(training.end) });
  return { active, text: `${t(`closureReason.closed${part}`, { reason })} \u00b7 ${when}` };
}
