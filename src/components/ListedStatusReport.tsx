import { useTranslation } from 'react-i18next';
import Link from '@mui/material/Link';
import type { ListedResort } from '../dev/listedAssessment';
import { listedReportLife } from '../dev/listedStatus';
import type { ListedStatusTrial } from '../dev/useListedStatus';
import { mergeAlike } from './mergeAlike';
import { ResortStatusReport, type StatusReportRow } from './ResortStatusReport';

/** An operator's stand-in for a name says nothing to a skier; what kind of lift it is does. */
const NAMELESS = /^(no name|n\d+)$/i;

/** Supplies an operator's published list to the shared report. */
export function ListedStatusReport({ resort, trial }: {
  resort: ListedResort;
  trial: { preview: Omit<ListedStatusTrial['preview'], 'available' | 'setNow' | 'refresh' | 'refreshIfOlder'> } & Pick<ListedStatusTrial, 'usableReport' | 'assessment'>;
}) {
  const { t, i18n } = useTranslation();
  const { snapshot: visible, busy, error, now } = trial.preview;
  const life = visible && listedReportLife(visible, resort.timeZone);
  const previous = !!visible && (!life || now >= life.validUntil);
  const overdue = !!life && !previous && now >= life.freshUntil;
  const retained = overdue || (!!life && !previous && !!error);
  const reviewed = new Set(trial.assessment.reviewedItems.map(item => item.sourceId));
  const shared = new Set(previous ? [] : trial.assessment.reviewedItems.flatMap(item => item.inferredPisteAccessEdgeIds?.length ? [item.sourceId] : []));
  const disagreeing = new Set(trial.assessment.heldItems.flatMap(item => item.reason === 'peers-disagree' ? [item.sourceId] : []));
  const format = new Intl.DateTimeFormat(i18n.language, { timeZone: resort.timeZone ?? 'Europe/Rome', dateStyle: 'short', timeStyle: 'short' });
  const clock = (iso: string) => format.format(new Date(iso));

  const rows = visible && mergeAlike(visible.rows.map((row): StatusReportRow => ({
    id: row.id, area: row.area, kind: row.kind, ref: null,
    name: row.category && NAMELESS.test(row.name) ? t(`liftType.${row.category.replace(/-/g, '_')}`, { defaultValue: row.name }) : row.name,
    tone: row.status === 'preparation' || shared.has(row.id) ? 'partial' : row.status,
    status: t(row.night && !previous ? 'statusReport.night' : shared.has(row.id) ? 'statusReport.partlyClosed' : (previous || overdue) && row.status !== 'unknown' ? `statusReport.previous.${row.status}`
      : row.status === 'preparation' ? 'statusReport.preparation' : `statusPilot.state.${row.status}`),
    closure: row.status === 'closed' ? 'now' : row.status === 'preparation' && !previous && !overdue ? 'preparing' : undefined,
    notApplied: (row.status === 'closed' || (row.status === 'preparation' && !overdue)) && !previous && !reviewed.has(row.id),
    details: <>
      {row.category && <span>{row.category}</span>}
      {row.reserved && <span>{t('listedStatus.reserved')}</span>}
      {row.hours && <span>{t('madonnaPilot.hours', { value: row.hours })}</span>}
      {row.status === 'preparation' && !previous && !overdue && <span>{t('listedStatus.preparation')}</span>}
      <span>{t(previous ? 'sellaStatus.previousNotice' : !trial.usableReport ? 'listedStatus.displayOnly'
        : shared.has(row.id) ? 'madonnaPilot.inferredPisteAccessDetail' : reviewed.has(row.id) ? 'statusReport.matched'
          : disagreeing.has(row.id) ? 'sellaStatus.disagreeingClosure' : 'sellaStatus.unmatchedClosure')}</span>
    </>,
  })));

  const info = (area: string | null) => {
    const coverage = (kind: 'lift' | 'piste') => {
      const listed = visible?.rows.filter(row => row.area === area && row.kind === kind) ?? [];
      return { mapped: listed.filter(row => reviewed.has(row.id)).length, total: listed.length };
    };
    const lifts = coverage('lift');
    const runs = coverage('piste');
    return <>
      {visible?.sourceUpdatedAt && <span>{t('listedStatus.updated', { value: clock(visible.sourceUpdatedAt) })}</span>}
      {visible && <span>{t('sellaStatus.retrieved', { value: clock(visible.retrievedAt) })}</span>}
      <span>{t(trial.usableReport ? 'listedStatus.scope' : 'listedStatus.displayOnly')}</span>
      {visible?.rows.some(row => row.status === 'preparation') && <span>{t('listedStatus.preparation')}</span>}
      {visible && !previous && <>
        {area && <span>{t('sellaStatus.areaCoverage', { lifts: lifts.mapped, liftTotal: lifts.total, runs: runs.mapped, runTotal: runs.total })}</span>}
        <span>{t('sellaStatus.coverage', { mapped: reviewed.size, total: visible.rows.length })}</span>
      </>}
    </>;
  };

  return (
    <ResortStatusReport key={resort.resortId} areas={resort.areas} rows={rows} busy={busy} info={info}
      updated={visible?.sourceUpdatedAt ? t('listedStatus.updated', { value: clock(visible.sourceUpdatedAt) }) : undefined}
      credit={<Link href={resort.sourcePage} target="_blank" rel="noopener noreferrer">
        {t('listedStatus.credit', { name: resort.credit })}
      </Link>}
      placeholder={busy ? t('closed.checkingReport') : error ? undefined : t('statusReport.noReport')}
      warning={(error || previous || retained) && <>
        {error && <span>{t(`statusPilot.error.${error}`)} </span>}
        {retained && visible && <span>{t('liveStatus.retained', { value: clock(visible.retrievedAt) })}</span>}
        {previous && <span>{t('sellaStatus.previousNotice')}</span>}
      </>} />
  );
}
