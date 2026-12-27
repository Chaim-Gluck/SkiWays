import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Typography from '@mui/material/Typography';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { PlanDialog, PlanFeature, PlanRow, PlanRows } from '../components/PlanSurfaces';
import { optionBPanelPalette } from '../themeStyles';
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
const STATUS_TONES = {
  dark: { open: ['#173b2c', '#b4efd2'], closed: ['#512a31', '#ffc0bf'], partial: ['#402f19', '#ffdf99'] },
  light: { open: ['#e1f5e8', '#165337'], closed: ['#ffebea', '#9f2429'], partial: ['#fff3da', '#69450d'] },
} as const;
const REPORT_ORDER = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });

export default function MadonnaStatusPilot({ preview, trial, detailDialog = false }: {
  preview: MadonnaStatusPreview;
  trial?: MadonnaRoutingTrial;
  detailDialog?: boolean;
}) {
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
  const reportNotice = snapshot && !ready
    ? t(snapshotBlocked || error ? 'liveStatus.previousReport' : `madonnaPilot.reason.${assessment.reason}`)
    : trial?.enabled
      ? trial.usableReport ? t('liveStatus.reportScope') : tr(t, trial.eligibilityNotice)
      : t('madonnaPilot.displayOnly');
  const warning = !!error || (snapshot !== null && !ready) || (trial?.enabled && !trial.usableReport);
  const initialLoad = busy && !snapshot && !error;
  const showNotice = detailDialog ? !initialLoad && (warning || !trial?.enabled) : true;
  const retrievalSummary = snapshot && (
    <>
      {t('madonnaPilot.retrievalSummary', { lifts: clock(snapshot.pageFetchedAt.lifts), pistes: clock(snapshot.pageFetchedAt.pistes) })}
      {' '}{t('madonnaPilot.itemUpdateTimeUnknown')}
    </>
  );

  return (
    <Box aria-busy={busy}>
      {!detailDialog && <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('madonnaPilot.title')}</Typography>}
      {showNotice && <Alert severity={warning ? 'warning' : 'info'} sx={{
        mb: 1, py: 0.875, px: 1.125, borderRadius: '9px', fontSize: '0.75rem', lineHeight: 1.45,
        '& .MuiAlert-icon': { p: 0, mr: 1, fontSize: 18 },
        '& .MuiAlert-message': { p: 0, minWidth: 0 },
      }}>
        {reportNotice}
        {error && <Box sx={{ mt: 0.5 }}>{t(`statusPilot.error.${error}`)}
          {snapshot && ` ${t(retainedReportApplied ? 'liveStatus.cooldownRetained' : 'statusPilot.previous')}`}
        </Box>}
        {!detailDialog && ready && assessment.refreshRecommended && <Box sx={{ mt: 0.5 }}>{t('madonnaPilot.refreshRecommended')}</Box>}
      </Alert>}
      {!snapshot && !busy && !error && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('statusPilot.empty')}</Typography>
      )}
      {snapshot && (
        <>
          {!detailDialog && <Typography variant="caption" sx={{ display: 'block', mb: 1, lineHeight: 1.45, color: 'text.secondary' }}>
            {retrievalSummary}
          </Typography>}
          {AREAS.map((area, index) => (
            <Box component="details" key={area.id} open={index === 0 || undefined} sx={{ my: 1.125 }}>
              <Box component="summary" sx={{ cursor: 'pointer', minHeight: 24, fontSize: '0.75rem', fontWeight: 750, lineHeight: 1.45 }}>
                <bdi>{area.name}</bdi>
              </Box>
              {(['lift', 'piste'] as const).map(kind => {
                const rows = snapshot.items.filter(row => row.area === area.id && row.kind === kind)
                  .sort((a, b) => Number(a.missing === true) - Number(b.missing === true)
                    || Number(!a.ref) - Number(!b.ref) || REPORT_ORDER.compare(a.ref, b.ref)
                    || REPORT_ORDER.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
                return (
                  <Box key={kind} sx={{ mb: 1 }}>
                    <Typography component="h3" sx={{ fontSize: '0.6875rem', fontWeight: 760, lineHeight: 1.45, color: 'text.secondary' }}>
                      {t(kind === 'lift' ? 'closed.groupLifts' : 'madonnaPilot.pistes')}
                    </Typography>
                    <List dense disablePadding aria-label={`${area.name}: ${t(`madonnaPilot.${kind}Heading`, { count: rows.length })}`}
                      sx={theme => ({ mt: 0.375, bgcolor: optionBPanelPalette[theme.palette.mode].soft, borderRadius: '12px', overflow: 'hidden' })}>
                      {!rows.length && <ListItem sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
                        {t('madonnaPilot.noEntries')}
                      </ListItem>}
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
                        const tone = inferredSkiOut || review?.skiOutNeedsReview ? 'partial' : reading.state;
                        const status = (
                          <Chip label={t(statusKey)}
                            color={STATE_COLOR[tone]} size="small" sx={theme => {
                              const [bgcolor, color] = tone === 'unknown'
                                ? ['background.paper', 'text.secondary'] : STATUS_TONES[theme.palette.mode][tone];
                              return {
                                height: 'auto', maxWidth: '45%', borderRadius: '6px', fontSize: '0.6875rem',
                                fontWeight: 750, lineHeight: 1.45, bgcolor, color, border: 1,
                                borderColor: tone === 'unknown' ? 'divider' : 'transparent',
                                '& .MuiChip-label': { px: 0.75, py: 0.375, whiteSpace: 'normal', textAlign: 'center' },
                              };
                            }} />
                        );
                        const detailContent = (
                          <>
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
                          </>
                        );
                        return (
                          <ListItem key={row.id} disableGutters disablePadding sx={{
                            flexDirection: 'column', alignItems: 'stretch', paddingInlineStart: 1.25, py: 0.25,
                            '& + &': { borderTop: 1, borderColor: 'divider' },
                          }}>
                            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                              <Typography variant="body2" sx={{
                                flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: '0.8125rem', fontWeight: 710, lineHeight: 1.45,
                              }}>
                                {name}
                              </Typography>
                              {status}
                              <IconButton
                                aria-label={t('madonnaPilot.itemDetails', { name })}
                                aria-haspopup={detailDialog ? 'dialog' : undefined}
                                aria-expanded={detailDialog ? undefined : expanded}
                                aria-controls={!detailDialog ? detailsId : undefined}
                                onClick={() => setExpandedRow(current => current === row.id ? null : row.id)}
                                sx={theme => ({ width: 44, height: 44, flexShrink: 0, color: optionBPanelPalette[theme.palette.mode].accent })}
                              >
                                <InfoOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Box>
                            {detailDialog ? expanded && (
                              <PlanDialog open compact id={`${detailsId}-title`} onClose={() => setExpandedRow(null)}
                                title={t('madonnaPilot.terrainDetails', { defaultValue: 'Reported terrain details' })}>
                                <DialogContent sx={{ display: 'grid', gap: 1, px: 1.75, pt: 0.5, overflowWrap: 'anywhere' }}>
                                  <PlanFeature compact label={t('liveStatus.operatorReport')} title={<bdi>{name}</bdi>}
                                    hint={<bdi>{area.name}</bdi>} />
                                  <PlanRows>
                                    <PlanRow label={t('madonnaPilot.reportedStatus')} trailing={status} />
                                    <PlanRow label={t('madonnaPilot.itemUpdateTimeUnknown')} />
                                  </PlanRows>
                                  <Box sx={{ display: 'grid', gap: 0.25 }}>{detailContent}</Box>
                                </DialogContent>
                                <DialogActions sx={{ justifyContent: 'flex-start', px: 1.75 }}>
                                  <Button onClick={() => setExpandedRow(null)}>{t('madonnaPilot.backToReport', { defaultValue: 'Back to report' })}</Button>
                                </DialogActions>
                              </PlanDialog>
                            ) : <Box id={detailsId} hidden={!expanded} sx={{ pb: 1, overflowWrap: 'anywhere' }}>{detailContent}</Box>}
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
      <Box role="status" aria-live="polite">
        {busy && (!detailDialog || !snapshot) && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('statusPilot.loading')}</Typography>}
      </Box>
      <Box component="details" sx={{ mt: 1, fontSize: '0.75rem', color: 'text.secondary' }}>
        <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 690, minHeight: 24 }}>
          {t('madonnaPilot.reportDetails')}
        </Box>
        <Box sx={{ display: 'grid', gap: 0.5 }}>
          {snapshot && !ready && !trial?.enabled && <Typography variant="caption">{t('madonnaPilot.displayOnly')}</Typography>}
          <Typography variant="caption">{t('madonnaPilot.policy')}</Typography>
          {snapshot && <>
            {detailDialog && <Typography variant="caption">{retrievalSummary}</Typography>}
            <Typography variant="caption">{t('madonnaPilot.sourceTimeUnknown')}</Typography>
            <Typography variant="caption">{t('madonnaPilot.age', { count: age })}</Typography>
            {detailDialog && ready && assessment.refreshRecommended && (
              <Typography variant="caption">{t('madonnaPilot.refreshRecommended')}</Typography>
            )}
            {ready && assessment.validUntil != null && (
              <Typography variant="caption">{t('madonnaPilot.expires', { value: clock(assessment.validUntil) })}</Typography>
            )}
            <Typography variant="caption">{t('madonnaPilot.inventory', {
              lifts: currentItems.filter(row => row.kind === 'lift').length,
              pistes: currentItems.filter(row => row.kind === 'piste').length,
            })}</Typography>
            <Typography variant="caption">{t('madonnaPilot.scope')}</Typography>
          </>}
          {trial?.enabled && <>
            {trial.usableReport && <Typography variant="caption">{t('madonnaTrial.active')}</Typography>}
            <Typography variant="caption">{t('madonnaTrial.coverage', {
              lifts: trial.assessment.reviewedItems.filter(item => item.kind === 'lift' && !item.mappedSectionsOnly).length,
              mappedLifts: trial.assessment.reviewedItems.filter(item => item.kind === 'lift' && item.mappedSectionsOnly).length,
              pistes: trial.assessment.reviewedItems.filter(item => item.kind === 'piste' && !item.mappedSectionsOnly).length,
              sections: trial.assessment.reviewedItems.filter(item => item.kind === 'piste' && item.mappedSectionsOnly).length,
              rows: reviewedRows.size, excluded: excludedRows, unreviewed: trial.assessment.unreviewedCount - excludedRows,
              closed: trial.usableReport ? trial.assessment.reviewedItems.filter(item => item.state === 'closed' || item.state === 'partial').length : 0,
            })}</Typography>
            <Typography variant="caption">{t('madonnaTrial.partial')}</Typography>
          </>}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            <Link href={MADONNA_LIFTS_URL} target="_blank" rel="noopener noreferrer">{t('madonnaPilot.liftsSource')}</Link>
            <Link href={MADONNA_PISTES_URL} target="_blank" rel="noopener noreferrer">{t('madonnaPilot.pistesSource')}</Link>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
