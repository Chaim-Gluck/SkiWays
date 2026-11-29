import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import RefreshIcon from '@mui/icons-material/Refresh';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { bidiName } from '../utils/format';
import type { ResortGraph } from '../types/domain';
import { buildPilotMapCatalog, matchPilotRow } from './cerviniaMatching';
import { PilotMatchDetails } from './PilotMatchDetails';
import type { CerviniaRoutingTrial } from './useCerviniaRoutingTrial';
import {
  CERVINIA_SOURCE_PAGE, groupPilotRows, pilotLiftType, pilotReading, pilotSeason, type PilotState,
} from './cerviniaStatus';

const STATE_COLOR = {
  open: 'success', closed: 'error', expected: 'warning', outOfService: 'error', unknown: 'default',
} as const satisfies Record<PilotState, 'success' | 'error' | 'warning' | 'default'>;

export default function CerviniaStatusPilot({ graph, trial }: { graph: ResortGraph | null; trial: CerviniaRoutingTrial }) {
  const { t, i18n } = useTranslation();
  const { snapshot, error, busy, now, refresh, enabled, setEnabled, assessment, usableReport } = trial;
  const catalog = useMemo(() => buildPilotMapCatalog(graph), [graph]);
  const matches = useMemo(() => new Map(
    snapshot?.items.map(row => [row.id, matchPilotRow(row, catalog)]) ?? [],
  ), [snapshot, catalog]);
  const matchCounts = {
    exact: 0, review: 0, ambiguous: 0, unmatched: 0, notApplicable: 0, unavailable: 0,
  };
  for (const match of matches.values()) matchCounts[match.state]++;

  const timeFormat = new Intl.DateTimeFormat(i18n.language, {
    timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'medium', hour12: false,
  });
  const fetchedTime = snapshot ? timeFormat.format(new Date(snapshot.fetchedAt)) : '';
  const minutesOld = snapshot ? Math.max(0, Math.floor((now - Date.parse(snapshot.fetchedAt)) / 60_000)) : 0;

  return (
    <Box className="panel" aria-busy={busy}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('statusPilot.title')}</Typography>
      <Alert severity="info" sx={{ mb: 1.5 }}>{t('statusPilot.localOnly')}</Alert>
      <FormControlLabel
        control={<Switch checked={enabled} onChange={(_, value) => setEnabled(value)} />}
        label={t('statusTrial.enable')}
      />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        {t('statusTrial.policy')}
      </Typography>
      {enabled && (
        <Alert severity={usableReport && !assessment.refreshRecommended ? 'info' : 'warning'} sx={{ mb: 1.5 }}>
          {t(assessment.reason === 'ready' && !usableReport ? 'statusTrial.noReviewed' : `statusTrial.reason.${assessment.reason}`)}
          {usableReport && assessment.refreshRecommended && (
            <Typography variant="body2">{t('statusTrial.refreshRecommended')}</Typography>
          )}
          <Typography variant="body2">
            {t('statusTrial.coverage', {
              reviewed: assessment.reviewedItems.length,
              unreviewed: assessment.unreviewedCount,
              closed: usableReport ? assessment.reviewedItems.filter(item => item.state === 'closed').length : 0,
            })}
          </Typography>
          {usableReport && assessment.validUntil != null && (
            <Typography variant="caption">
              {t('statusTrial.expires', { value: bidiName(timeFormat.format(new Date(assessment.validUntil))) })}
            </Typography>
          )}
        </Alert>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {t('statusPilot.partial')}
      </Typography>
      <Button variant="outlined" startIcon={<RefreshIcon />} loading={busy} onClick={refresh}>
        {t('statusPilot.refresh')}
      </Button>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
        {t('statusPilot.manual')}
      </Typography>
      {error && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          {t(`statusPilot.error.${error}`)}
          {snapshot && <Box sx={{ mt: 0.5 }}>{t('statusPilot.previous')}</Box>}
        </Alert>
      )}
      {!snapshot && !busy && !error && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>{t('statusPilot.empty')}</Typography>
      )}
      {snapshot && (
        <>
          <Box sx={{ my: 1.5 }}>
            <Typography variant="body2">
              {t('statusPilot.sourceTime', { value: bidiName(snapshot.sourceTime ?? t('statusPilot.noSourceTime')) })}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('statusPilot.timeCaveat')}
            </Typography>
            {assessment.sourceAt != null && assessment.sourceAt <= now && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t('statusTrial.sourceAge', { count: Math.floor((now - assessment.sourceAt) / 60_000) })}
              </Typography>
            )}
            <Typography variant="body2" sx={{ mt: 0.75 }}>
              {t('statusPilot.fetchedAt', { value: bidiName(fetchedTime) })}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {t('statusPilot.age', { count: minutesOld })}
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {t('statusPilot.inventory', snapshot.reportedCounts)}
          </Typography>
          {snapshot.reportedCounts.lifts + snapshot.reportedCounts.pistes === 0 && (
            <Alert severity="warning" sx={{ mt: 1 }}>{t('statusPilot.unreported')}</Alert>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {t('statusPilot.scope')}
          </Typography>
          <Box sx={{ mt: 1.5 }}>
            <Typography variant="subtitle2">{t('statusPilot.matching.title')}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('statusPilot.matching.intro')}
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {catalog.available ? t('statusPilot.matching.summary', matchCounts) : t('statusPilot.matching.unavailable')}
            </Typography>
          </Box>
          {snapshot.timetable.state === 'unavailable' ? (
            <Alert severity="warning" sx={{ mt: 1.5 }}>{t('statusPilot.hours.unavailableNotice')}</Alert>
          ) : (
            <Box sx={{ mt: 1.5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t('statusPilot.hours.fetchedAt', {
                  value: bidiName(timeFormat.format(new Date(snapshot.timetable.fetchedAt!))),
                })}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t('statusPilot.hours.caveat')}
              </Typography>
              {snapshot.timetable.note && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                  {t('statusPilot.hours.note', { note: bidiName(snapshot.timetable.note) })}
                </Typography>
              )}
            </Box>
          )}
          {groupPilotRows(snapshot.items).map(area => (
            <Box component="section" key={area.name} aria-label={area.name} sx={{ mt: 2 }}>
              <Divider sx={{ mb: 1.5 }} />
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>{bidiName(area.name)}</Typography>
              {pilotSeason(snapshot, area.items[0].sector) && (
                <Typography variant="caption" color="text.secondary">
                  {t('statusPilot.hours.season', { value: bidiName(pilotSeason(snapshot, area.items[0].sector)!) })}
                </Typography>
              )}
              {(['lift', 'piste'] as const).map(kind => {
                const rows = area.items.filter(row => row.kind === kind);
                if (!rows.length) return null;
                return (
                  <Box key={kind} sx={{ mt: 1.5 }}>
                    <Typography variant="subtitle2">{t(`statusPilot.${kind}Heading`, { count: rows.length })}</Typography>
                    <List dense disablePadding aria-label={`${area.name}: ${t(`statusPilot.${kind}Heading`, { count: rows.length })}`}>
                      {rows.map(row => {
                        const reading = pilotReading(row);
                        const reviewHold = assessment.heldItems.find(item => item.sourceId === row.id)?.reason;
                        const liftType = pilotLiftType(row);
                        const typeLabel = liftType ? t(`liftType.${liftType}`)
                          : row.kind === 'piste' && row.sourceType !== 'A'
                            ? t('statusPilot.otherActivity', { code: bidiName(row.sourceType) })
                            : row.kind === 'lift' ? t('statusPilot.sourceType', { code: bidiName(row.sourceType) }) : '';
                        return (
                          <ListItem key={row.id} disableGutters sx={{ flexDirection: 'column', alignItems: 'stretch' }}>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                              <ListItemText
                                primary={bidiName(row.name)}
                                secondary={reading.issue
                                  ? `${typeLabel}${typeLabel ? ' · ' : ''}${t(`statusPilot.issue.${reading.issue}`, { code: bidiName(row.rawStates.join(' / ')) })}`
                                  : typeLabel || undefined}
                                slotProps={{
                                  primary: { variant: 'body2', sx: { overflowWrap: 'anywhere' } },
                                  secondary: { variant: 'caption' },
                                }}
                              />
                              <Chip
                                label={t(`statusPilot.state.${reading.state}`)}
                                color={STATE_COLOR[reading.state]} variant="outlined" size="small"
                                sx={{ mt: 0.5, flexShrink: 0 }}
                              />
                            </Box>
                            {row.hours && (
                              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                                {row.hours.state === 'reported'
                                  ? t('statusPilot.hours.label', {
                                    opening: bidiName(row.hours.opening ?? t('statusPilot.hours.unknownTime')),
                                    closing: bidiName(row.hours.closing ?? t('statusPilot.hours.unknownTime')),
                                  })
                                  : t(`statusPilot.hours.${row.hours.state}`)}
                              </Typography>
                            )}
                            {row.notes.map(note => (
                              <Typography key={note} variant="body2" color="text.secondary" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>
                                {t('statusPilot.hours.note', { note: bidiName(note) })}
                              </Typography>
                            ))}
                            <PilotMatchDetails sourceName={row.name} match={matches.get(row.id)!} />
                            {enabled && (
                              <Typography variant="caption" color="text.secondary">
                                {t(assessment.reviewedItems.some(item => item.sourceId === row.id)
                                  ? 'statusTrial.reviewedItem'
                                  : reviewHold ? `statusTrial.hold.${reviewHold}` : 'statusTrial.unreviewedItem')}
                              </Typography>
                            )}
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
          {busy ? t('statusPilot.loading') : snapshot && !error ? t('statusPilot.loaded') : ''}
        </Typography>
      </Box>
      <Link href={CERVINIA_SOURCE_PAGE} target="_blank" rel="noopener noreferrer" sx={{ display: 'inline-block', mt: 1 }}>
        {t('statusPilot.sourceLink')}
      </Link>
    </Box>
  );
}
