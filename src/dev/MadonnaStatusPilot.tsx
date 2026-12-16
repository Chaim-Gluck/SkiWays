import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Typography from '@mui/material/Typography';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { bidiName, fmtDistance } from '../utils/format';
import { tr } from '../utils/text';
import {
  MADONNA_LIFTS_URL, MADONNA_PISTES_URL, madonnaReadingAt, type MadonnaArea,
} from './madonnaStatus';
import type { MadonnaStatusPreview } from './useMadonnaStatusPreview';
import type { MadonnaRoutingTrial } from './useMadonnaRoutingTrial';

const AREAS: readonly { id: MadonnaArea; name: string }[] = [
  { id: 'madonna', name: 'Madonna di Campiglio' },
  { id: 'pinzolo', name: 'Pinzolo' },
  { id: 'folgarida-marilleva', name: 'Folgarida-Marilleva' },
];
const STATE_COLOR = { open: 'success', closed: 'error', partial: 'warning', unknown: 'default' } as const;
const REPORT_ORDER = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });

export default function MadonnaStatusPilot({ preview, trial }: { preview: MadonnaStatusPreview; trial?: MadonnaRoutingTrial }) {
  const { t, i18n } = useTranslation();
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const detailsPrefix = useId();
  const { snapshot, error, snapshotBlocked, busy, now, assessment } = preview;
  const formatter = new Intl.DateTimeFormat(i18n.language, {
    timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'medium', hour12: false,
  });
  const clock = (value: string | number) => bidiName(formatter.format(new Date(value)));
  const currentItems = snapshot?.items.filter(row => !row.missing) ?? [];
  const oldest = snapshot
    ? Math.min(Date.parse(snapshot.pageFetchedAt.lifts), Date.parse(snapshot.pageFetchedAt.pistes))
    : now;
  const age = Math.max(0, Math.floor((now - oldest) / 60_000));
  const ready = !snapshotBlocked && assessment.reason === 'ready';
  const retainedReportApplied = error === 'rateLimited' && ready && trial?.enabled && trial.usableReport;
  const reviewedRows = new Map(trial?.assessment.reviewedItems.flatMap(item => item.rowIds.map(id => [id, item] as const)));
  const heldRows = new Map(trial?.assessment.heldItems.map(item => [item.sourceId, item.reason]));
  const excludedRows = trial?.assessment.heldItems.filter(item => item.reason === 'activity').length ?? 0;

  return (
    <Box className="panel" aria-busy={busy}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('madonnaPilot.title')}</Typography>
      <Alert severity="info" sx={{ mb: 1.5 }}>{t(trial ? 'liveStatus.reportScope' : 'madonnaPilot.displayOnly')}</Alert>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {t('madonnaPilot.policy')}
      </Typography>
      {trial?.enabled && (
        <Alert severity={trial.usableReport ? 'info' : 'warning'} sx={{ mb: 1.5 }}>
          {trial.usableReport ? t('madonnaTrial.active') : tr(t, trial.eligibilityNotice)}
          <Typography variant="body2">
            {t('madonnaTrial.coverage', {
              lifts: trial.assessment.reviewedItems.filter(item => item.kind === 'lift' && !item.mappedSectionsOnly).length,
              mappedLifts: trial.assessment.reviewedItems.filter(item => item.kind === 'lift' && item.mappedSectionsOnly).length,
              pistes: trial.assessment.reviewedItems.filter(item => item.kind === 'piste' && !item.mappedSectionsOnly).length,
              sections: trial.assessment.reviewedItems.filter(item => item.kind === 'piste' && item.mappedSectionsOnly).length,
              rows: reviewedRows.size,
              excluded: excludedRows,
              unreviewed: trial.assessment.unreviewedCount - excludedRows,
              closed: trial.usableReport ? trial.assessment.reviewedItems.filter(item => item.state === 'closed' || item.state === 'partial').length : 0,
            })}
          </Typography>
          <Typography variant="caption">{t('madonnaTrial.partial')}</Typography>
        </Alert>
      )}
      {error && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          {t(`statusPilot.error.${error}`)}
          {snapshot && <Box sx={{ mt: 0.5 }}>{t(retainedReportApplied ? 'liveStatus.cooldownRetained' : 'statusPilot.previous')}</Box>}
        </Alert>
      )}
      {!snapshot && !busy && !error && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>{t('statusPilot.empty')}</Typography>
      )}
      {snapshot && (
        <>
          <Alert severity={ready && !assessment.refreshRecommended ? 'info' : 'warning'} sx={{ mt: 1.5 }}>
            {t(snapshotBlocked || (error && !ready) ? 'liveStatus.previousReport' : `madonnaPilot.reason.${assessment.reason}`)}
            {ready && assessment.refreshRecommended && (
              <Typography variant="body2">{t('madonnaPilot.refreshRecommended')}</Typography>
            )}
            {ready && assessment.validUntil != null && (
              <Typography variant="caption" sx={{ display: 'block' }}>
                {t('madonnaPilot.expires', { value: clock(assessment.validUntil) })}
              </Typography>
            )}
          </Alert>
          <Box sx={{ my: 1.5 }}>
            <Typography variant="body2">{t('madonnaPilot.sourceTimeUnknown')}</Typography>
            <Typography variant="body2" sx={{ mt: 0.75 }}>
              {t('madonnaPilot.liftsFetchedAt', { value: clock(snapshot.pageFetchedAt.lifts) })}
            </Typography>
            <Typography variant="body2">
              {t('madonnaPilot.pistesFetchedAt', { value: clock(snapshot.pageFetchedAt.pistes) })}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('madonnaPilot.age', { count: age })}
            </Typography>
          </Box>
          <Typography variant="body2">
            {t('madonnaPilot.inventory', {
              lifts: currentItems.filter(row => row.kind === 'lift').length,
              pistes: currentItems.filter(row => row.kind === 'piste').length,
            })}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {t('madonnaPilot.scope')}
          </Typography>
          {AREAS.map(area => (
            <Box component="section" key={area.id} aria-label={area.name} sx={{ mt: 2 }}>
              <Divider sx={{ mb: 1.5 }} />
              <Typography variant="h6" sx={{ fontWeight: 700 }}>{bidiName(area.name)}</Typography>
              {(['lift', 'piste'] as const).map(kind => {
                const rows = snapshot.items.filter(row => row.area === area.id && row.kind === kind)
                  .sort((a, b) => Number(a.missing === true) - Number(b.missing === true)
                    || Number(!a.ref) - Number(!b.ref) || REPORT_ORDER.compare(a.ref, b.ref)
                    || REPORT_ORDER.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
                return (
                  <Box key={kind} sx={{ mt: 1.5 }}>
                    <Typography variant="subtitle2">
                      {t(`madonnaPilot.${kind}Heading`, { count: rows.filter(row => !row.missing).length })}
                    </Typography>
                    <List dense disablePadding aria-label={`${area.name}: ${t(`madonnaPilot.${kind}Heading`, { count: rows.length })}`}>
                      {rows.map(row => {
                        const reading = madonnaReadingAt(row, now, snapshot.pageFetchedAt.pistes);
                        const name = bidiName([row.ref, row.name].filter(Boolean).join(' \u00b7 '));
                        const detailsId = `${detailsPrefix}-${encodeURIComponent(row.id)}`;
                        const expanded = expandedRow === row.id;
                        const review = ready && trial?.enabled ? reviewedRows.get(row.id) : undefined;
                        const inferredSkiOut = !!review?.inferredSkiOutEdgeIds?.length;
                        const statusKey = inferredSkiOut ? 'madonnaPilot.inferredSkiOutLabel'
                          : review?.skiOutNeedsReview ? 'madonnaPilot.skiOutUnverified' : !ready && reading.state !== 'unknown'
                          ? `madonnaPilot.previousState.${reading.state}`
                          : reading.state === 'partial' ? 'madonnaPilot.partialOpen' : `statusPilot.state.${reading.state}`;
                        return (
                          <ListItem key={row.id} disableGutters disablePadding sx={{ flexDirection: 'column', alignItems: 'stretch' }}>
                            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                              <Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                                {name}
                              </Typography>
                              <Chip
                                label={t(statusKey)}
                                color={inferredSkiOut || review?.skiOutNeedsReview ? 'warning' : STATE_COLOR[reading.state]}
                                variant="outlined" size="small" sx={{ flexShrink: 0 }}
                              />
                              <IconButton
                                aria-label={t('madonnaPilot.itemDetails', { name })}
                                aria-expanded={expanded}
                                aria-controls={detailsId}
                                onClick={() => setExpandedRow(current => current === row.id ? null : row.id)}
                                color={expanded ? 'primary' : 'default'}
                                sx={{ width: 44, height: 44, flexShrink: 0 }}
                              >
                                <InfoOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Box>
                            <Box id={detailsId} hidden={!expanded} sx={{ pb: 1, overflowWrap: 'anywhere' }}>
                              <Typography component="div" variant="caption" color="text.secondary">
                                {t('madonnaPilot.sourceType', { value: bidiName(row.sourceType) })}
                              </Typography>
                              {reading.issue && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t(`statusPilot.issue.${reading.issue}`, {
                                    code: bidiName(row.rawStatus || row.rawCode || t('statusPilot.state.unknown')),
                                  })}
                                </Typography>
                              )}
                              {row.note && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t('madonnaPilot.operatorNote', { note: bidiName(row.note) })}
                                </Typography>
                              )}
                              {!!review?.mappedPartialOpenEdgeIds?.length && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t('madonnaPilot.reportedRunOut')}
                                </Typography>
                              )}
                              {inferredSkiOut && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t('madonnaPilot.inferredSkiOutDetail')}
                                </Typography>
                              )}
                              {!!review?.inferredPisteAccessEdgeIds?.length && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t('madonnaPilot.inferredPisteAccessDetail')}
                                </Typography>
                              )}
                              {review?.skiOutNeedsReview && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t('madonnaPilot.skiOutUnverifiedDetail')}
                                </Typography>
                              )}
                              {row.kind === 'lift' && !row.missing && (
                                <Typography variant="body2" color="text.secondary">
                                  {row.hours
                                    ? t('madonnaPilot.hours', { value: bidiName(row.hours) })
                                    : t('madonnaPilot.hoursUnknown')}
                                </Typography>
                              )}
                              {row.kind === 'piste' && row.lengthM != null && !row.missing && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t('madonnaPilot.length', { value: fmtDistance(row.lengthM) })}
                                </Typography>
                              )}
                              {row.period && !row.missing && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t('madonnaPilot.period', { value: bidiName(row.period) })}
                                </Typography>
                              )}
                              {trial?.enabled && (
                                <Typography component="div" variant="caption" color="text.secondary">
                                  {t(heldRows.has(row.id)
                                    ? `madonnaTrial.hold.${heldRows.get(row.id)}`
                                    : reviewedRows.get(row.id)?.mappedSectionsOnly ? 'madonnaPilot.mappedSections'
                                      : reviewedRows.has(row.id) ? 'statusTrial.reviewedItem' : 'statusTrial.unreviewedItem')}
                                </Typography>
                              )}
                            </Box>
                          </ListItem>
                        );
                      })}
                    </List>
                  </Box>
                );
              })}
            </Box>
          ))}
        </>
      )}
      <Box role="status" aria-live="polite" sx={{ mt: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {busy ? t('statusPilot.loading') : snapshot && !error ? t('madonnaPilot.loaded') : ''}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 1 }}>
        <Link href={MADONNA_LIFTS_URL} target="_blank" rel="noopener noreferrer">{t('madonnaPilot.liftsSource')}</Link>
        <Link href={MADONNA_PISTES_URL} target="_blank" rel="noopener noreferrer">{t('madonnaPilot.pistesSource')}</Link>
      </Box>
    </Box>
  );
}
