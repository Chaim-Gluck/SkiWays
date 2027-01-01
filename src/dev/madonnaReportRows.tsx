import type { TFunction } from 'i18next';
import type { StatusReportRow } from '../components/ResortStatusReport';
import { bidiName, fmtDistance } from '../utils/format';
import { closedOnItinerary } from './madonnaItineraries';
import { madonnaReadingAt, type MadonnaPreview } from './madonnaStatus';
import { trainingText } from './madonnaTraining';
import type { MadonnaRoutingTrial } from './useMadonnaRoutingTrial';

/** Every reported entry, with its explanation kept in the row's details. */
export function madonnaReportRows(
  snapshot: MadonnaPreview, now: number, ready: boolean, trial: Pick<MadonnaRoutingTrial, 'enabled' | 'usableReport' | 'assessment'> | undefined,
  t: TFunction,
): StatusReportRow[] {
  const reviewedRows = new Map(trial?.assessment.reviewedItems.flatMap(item => item.rowIds.map(id => [id, item] as const)));
  const heldRows = new Map(trial?.assessment.heldItems.map(item => [item.sourceId, item.reason]));
  return snapshot.items.map(row => {
    const reading = madonnaReadingAt(row, now, snapshot.pageFetchedAt.pistes);
    const review = ready && trial?.enabled ? reviewedRows.get(row.id) : undefined;
    const inferredSkiOut = !!review?.inferredSkiOutEdgeIds?.length;
    const partlyClosed = reading.state === 'closed' && !!review?.inferredPisteAccessEdgeIds?.length;
    const training = trainingText(row, now, snapshot.pageFetchedAt.pistes, t);
    const closedOn = closedOnItinerary(row, snapshot, now);
    const restricted = reading.state === 'closed' || reading.state === 'partial';
    const lines = [
      reading.issue && t(`statusPilot.issue.${reading.issue}`, {
        code: bidiName(row.rawStatus || row.rawCode || t('statusPilot.state.unknown')),
      }),
      row.note && t('madonnaPilot.operatorNote', { note: bidiName(row.note) }),
      review?.mappedPartialOpenEdgeIds?.length && t('madonnaPilot.reportedRunOut'),
      inferredSkiOut && t('madonnaPilot.inferredSkiOutDetail'),
      review?.inferredPisteAccessEdgeIds?.length && t('madonnaPilot.inferredPisteAccessDetail'),
      review?.skiOutNeedsReview && t('madonnaPilot.skiOutUnverifiedDetail'),
      row.kind === 'lift' && !row.missing
        && (row.hours ? t('madonnaPilot.hours', { value: bidiName(row.hours) }) : t('madonnaPilot.hoursUnknown')),
      row.kind === 'piste' && row.lengthM != null && !row.missing && t('madonnaPilot.length', { value: fmtDistance(row.lengthM) }),
      row.period && !row.missing && t('madonnaPilot.period', { value: bidiName(row.period) }),
      closedOn && t('statusReport.iconicRouteDetail'),
      closedOn?.length && t('statusReport.closedOnRoute', { pistes: closedOn.map(item => bidiName([item.ref, item.name].filter(Boolean).join(' \u00b7 '))).join(', ') }),
      !closedOn && trial?.enabled && t(heldRows.has(row.id) ? `madonnaTrial.hold.${heldRows.get(row.id)}`
        : reviewedRows.get(row.id)?.mappedSectionsOnly ? 'madonnaPilot.mappedSections'
          : reviewedRows.has(row.id) ? 'statusReport.matched' : 'statusTrial.unreviewedItem'),
    ].filter((line): line is string => typeof line === 'string' && line !== '');
    return {
      id: row.id, area: row.area, kind: row.kind, ref: row.ref || null, name: row.name, missing: row.missing,
      tone: inferredSkiOut || partlyClosed || review?.skiOutNeedsReview ? 'partial' : reading.state,
      status: t(inferredSkiOut ? 'madonnaPilot.inferredSkiOutLabel'
        : review?.skiOutNeedsReview ? 'madonnaPilot.skiOutUnverified'
          : partlyClosed ? 'statusReport.partlyClosed' : !ready && reading.state !== 'unknown' ? `statusReport.previous.${reading.state}`
            : reading.state === 'partial' ? 'madonnaPilot.partialOpen' : `statusPilot.state.${reading.state}`),
      closure: restricted ? 'now' : training && !training.active ? 'later' : undefined,
      reason: training?.text,
      note: closedOn ? t('statusReport.iconicRoute') : undefined,
      notApplied: restricted && ready && !!trial?.enabled && trial.usableReport && !review,
      details: lines.map(line => <span key={line}>{line}</span>),
    };
  });
}