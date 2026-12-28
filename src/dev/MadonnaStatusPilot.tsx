import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import { ResortStatusReport } from '../components/ResortStatusReport';
import { bidiName } from '../utils/format';
import { tr } from '../utils/text';
import { madonnaReportRows } from './madonnaReportRows';
import { MADONNA_LIFTS_URL, MADONNA_PISTES_URL, type MadonnaArea } from './madonnaStatus';
import type { MadonnaStatusPreview } from './useMadonnaStatusPreview';
import type { MadonnaRoutingTrial } from './useMadonnaRoutingTrial';

const AREAS: readonly { id: MadonnaArea; name: string }[] = [
  { id: 'madonna', name: 'Madonna di Campiglio' },
  { id: 'pinzolo', name: 'Pinzolo' },
  { id: 'folgarida-marilleva', name: 'Folgarida-Marilleva' },
];

/** Supplies Madonna's rows and explanations to the shared report. */
export default function MadonnaStatusPilot({ preview, trial }: {
  preview: MadonnaStatusPreview;
  trial?: MadonnaRoutingTrial;
}) {
  const { t, i18n } = useTranslation();
  const { snapshot, error, snapshotBlocked, busy, now, assessment } = preview;
  const formatter = new Intl.DateTimeFormat(i18n.language, {
    timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'medium', hour12: false,
  });
  const clock = (value: string | number) => bidiName(formatter.format(new Date(value)));
  const ready = !snapshotBlocked && assessment.reason === 'ready';
  const retained = error === 'rateLimited' && ready && trial?.enabled && trial.usableReport;
  const notice = snapshot && !ready
    ? t(snapshotBlocked || error ? 'liveStatus.previousReport' : `madonnaPilot.reason.${assessment.reason}`)
    : trial?.enabled
      ? trial.usableReport ? t('liveStatus.reportScope') : tr(t, trial.eligibilityNotice)
      : t('madonnaPilot.displayOnly');
  const warn = !!error || (snapshot !== null && (!ready || (!!trial?.enabled && !trial.usableReport)));

  const info = () => {
    const current = snapshot?.items.filter(row => !row.missing) ?? [];
    const reviewed = trial?.assessment.reviewedItems ?? [];
    const activities = trial?.assessment.heldItems.filter(item => item.reason === 'activity').length ?? 0;
    const covered = (kind: 'lift' | 'piste', sectionsOnly: boolean) =>
      reviewed.filter(item => item.kind === kind && !!item.mappedSectionsOnly === sectionsOnly).length;
    return <>
      {snapshot && <span>
        {t('madonnaPilot.retrievalSummary', { lifts: clock(snapshot.pageFetchedAt.lifts), pistes: clock(snapshot.pageFetchedAt.pistes) })}
      </span>}
      {!trial?.enabled && <span>{t('madonnaPilot.displayOnly')}</span>}
      {trial?.enabled && trial.usableReport && <span>{t('madonnaTrial.active')}</span>}
      <span>{t('madonnaPilot.policy')}</span>
      {snapshot && <>
        <span>{t('madonnaPilot.sourceTimeUnknown')}</span>
        <span>{t('madonnaPilot.age', { count: Math.max(0, Math.floor(
          (now - Math.min(Date.parse(snapshot.pageFetchedAt.lifts), Date.parse(snapshot.pageFetchedAt.pistes))) / 60_000)) })}</span>
        {ready && assessment.refreshRecommended && <span>{t('madonnaPilot.refreshRecommended')}</span>}
        {ready && assessment.validUntil != null && <span>{t('madonnaPilot.expires', { value: clock(assessment.validUntil) })}</span>}
        <span>{t('madonnaPilot.inventory', {
          lifts: current.filter(row => row.kind === 'lift').length, pistes: current.filter(row => row.kind === 'piste').length,
        })}</span>
        <span>{t('madonnaPilot.scope')}</span>
      </>}
      {trial?.enabled && <>
        <span>{t('madonnaTrial.coverage', {
          lifts: covered('lift', false), mappedLifts: covered('lift', true),
          pistes: covered('piste', false), sections: covered('piste', true),
          rows: reviewed.reduce((sum, item) => sum + item.rowIds.length, 0),
          excluded: activities, unreviewed: trial.assessment.unreviewedCount - activities,
          closed: trial.usableReport ? reviewed.filter(item => item.state === 'closed' || item.state === 'partial').length : 0,
        })}</span>
        <span>{t('madonnaTrial.partial')}</span>
      </>}
      <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1.5 }}>
        <Link href={MADONNA_LIFTS_URL} target="_blank" rel="noopener noreferrer">{t('madonnaPilot.liftsSource')}</Link>
        <Link href={MADONNA_PISTES_URL} target="_blank" rel="noopener noreferrer">{t('madonnaPilot.pistesSource')}</Link>
      </Box>
    </>;
  };

  return (
    <ResortStatusReport areas={AREAS} busy={busy} info={info}
      rows={snapshot && madonnaReportRows(snapshot, now, ready, trial, t)}
      placeholder={busy ? t('closed.checkingReport') : error ? undefined : t('statusReport.noReport')}
      warning={warn && <>
        {notice}
        {error && <Box sx={{ mt: 0.5 }}>{t(`statusPilot.error.${error}`)}
          {snapshot && ` ${t(retained ? 'liveStatus.cooldownRetained' : 'statusPilot.previous')}`}
        </Box>}
      </>} />
  );
}