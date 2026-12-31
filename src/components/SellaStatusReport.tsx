import { useTranslation } from 'react-i18next';
import Link from '@mui/material/Link';
import type { SellaRoutingAssessment } from '../dev/sellaRestrictions';
import { SELLA_SECTORS, SELLA_SOURCE_PAGE, sellaReportLife } from '../dev/sellaStatus';
import type { SellaStatusPreview } from '../dev/useSellaStatusPreview';
import { ResortStatusReport, type StatusReportRow } from './ResortStatusReport';

/** Supplies Sella Ronda's rows and explanations to the shared report. */
export function SellaStatusReport({ preview, routingAvailable = false, reviewedItems = [], heldItems = [] }: {
  preview: SellaStatusPreview;
  routingAvailable?: boolean;
  reviewedItems?: SellaRoutingAssessment['reviewedItems'];
  heldItems?: SellaRoutingAssessment['heldItems'];
}) {
  const { t, i18n } = useTranslation();
  const { snapshot: visible, busy, error, now } = preview;
  const life = visible && sellaReportLife(visible);
  const previous = !!visible && (!life || now >= life.validUntil);
  const retained = !!life && !previous && (!!error || now >= life.freshUntil);
  const reviewed = new Set(reviewedItems.map(item => item.sourceId));
  const shared = new Set(reviewedItems.flatMap(item => item.inferredPisteAccessEdgeIds?.length ? [item.sourceId] : []));
  const disagreeing = new Set(heldItems.flatMap(item => item.reason === 'peers-disagree' ? [item.sourceId] : []));
  const retrieved = visible && new Intl.DateTimeFormat(i18n.language, {
    timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(visible.retrievedAt));

  const rows = visible && visible.rows.map((row): StatusReportRow => ({
    id: row.id, area: row.sector, kind: row.kind === 'lift' ? 'lift' : 'piste', ref: row.ref, name: row.name,
    tone: shared.has(row.id) && !previous ? 'partial' : row.status,
    status: t(shared.has(row.id) && !previous ? 'statusReport.partlyClosed' : previous && row.status !== 'unknown' ? `statusReport.previous.${row.status}` : `statusPilot.state.${row.status}`),
    closure: row.status === 'closed' ? 'now' : undefined,
    notApplied: row.status === 'closed' && !previous && !reviewed.has(row.id),
    details: <span>{t(previous ? 'sellaStatus.previousNotice' : !routingAvailable ? 'sellaStatus.displayOnly'
      : shared.has(row.id) ? 'madonnaPilot.inferredPisteAccessDetail' : reviewed.has(row.id) ? 'statusReport.matched'
        : disagreeing.has(row.id) ? 'sellaStatus.disagreeingClosure' : 'sellaStatus.unmatchedClosure')}
      {row.hours && !previous && <><br />{t('madonnaPilot.hours', { value: row.hours })}</>}</span>,
  }));

  const info = (area: string | null) => {
    const coverage = (kind: 'lift' | 'slope') => {
      const reported = visible?.rows.filter(row => row.sector === area && row.kind === kind) ?? [];
      return { mapped: reported.filter(row => reviewed.has(row.id)).length, total: reported.length };
    };
    const lifts = coverage('lift');
    const runs = coverage('slope');
    return <>
      {retrieved && <span>{t('sellaStatus.retrieved', { value: retrieved })}</span>}
      <span>{t(routingAvailable ? 'sellaStatus.scope' : 'sellaStatus.displayOnly')}</span>
      {visible && !previous && <>
        {area && <span>{t('sellaStatus.areaCoverage', { lifts: lifts.mapped, liftTotal: lifts.total, runs: runs.mapped, runTotal: runs.total })}</span>}
        <span>{t('sellaStatus.coverage', { mapped: reviewed.size, total: visible.rows.length })}</span>
      </>}
      <Link href={SELLA_SOURCE_PAGE} target="_blank" rel="noopener noreferrer">{t('sellaStatus.source')}</Link>
    </>;
  };

  return (
    <ResortStatusReport areas={SELLA_SECTORS} rows={rows} busy={busy} info={info}
      placeholder={busy ? t('closed.checkingReport') : error ? undefined : t('statusReport.noReport')}
      warning={(error || previous || retained) && <>
        {error && <span>{t(`statusPilot.error.${error}`)} </span>}
        {retained && <span>{t('liveStatus.retained', { value: retrieved })}</span>}
        {previous && <span>{t('sellaStatus.previousNotice')}</span>}
      </>} />
  );
}