import type { TFunction } from 'i18next';
import type { RouteStats } from '../types/domain';

/** "1 lift", or "1 lift · 3 sections" when one ride runs through several named sections. */
export function liftText(t: TFunction, { liftCount, liftSections = liftCount }: Pick<RouteStats, 'liftCount' | 'liftSections'>): string {
  const lifts = t('route.lifts', { count: liftCount });
  return liftSections > liftCount ? `${lifts} \u00b7 ${t('route.liftSections', { count: liftSections })}` : lifts;
}
