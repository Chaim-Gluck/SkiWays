import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, ButtonBase, Chip, IconButton, Paper, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import { terrainMetrics, terrainName, type TerrainSelection } from '../utils/terrainInspection';
import { fmtDistance, fmtDurationWithSeconds, fmtRoughDuration } from '../utils/format';
import { GondolaIcon } from './GondolaIcon';
import { PersonalTerrainActionsDisclosure, type TerrainOpening } from './PersonalTerrainActions';
import { PisteDot } from './PisteColorMix';
import { PlanMetrics, PlanRow, PlanRows } from './PlanSurfaces';
import { operatorStatusColor, operatorStatusTones } from '../themeStyles';

interface Props {
  candidates: TerrainSelection[];
  selected?: TerrainSelection;
  onSelect: (key: string) => void;
  onDismiss: () => void;
  avoided: boolean;
  manualClosed: boolean;
  reported?: 'closed' | 'preparation' | 'open' | 'partial' | 'unknown' | 'shared';
  part?: { closed: boolean; lengthM: number; onToggle: () => void };
  opening?: TerrainOpening;
  /** Why and when the operator closes it, where it says so. */
  reason?: string;
  retrievedAt?: string;
  timeZone?: string;
  onAvoid: () => void;
  onCloseToday: () => void;
  onReport: () => void;
  mobile: boolean;
  dir: 'ltr' | 'rtl';
}

export function TerrainInspector({ candidates, selected, onSelect, onDismiss, avoided, manualClosed, reported, part, opening, reason, retrievedAt, timeZone,
  onAvoid, onCloseToday, onReport, mobile, dir }: Props) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const elevation = (n: number) => t('units.m', { value: new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 }).format(n) });
  const name = (item: TerrainSelection) => terrainName(item.edge) ?? t(item.edge.kind === 'lift' ? 'terrain.unnamedLift' : 'terrain.unnamedPiste');
  const type = (item: TerrainSelection) => item.edge.kind === 'lift'
    ? t(`liftType.${item.edge.liftType ?? 'unknown'}`) : item.edge.offPiste ? t('app.resort.offPiste') : t(`color.${item.edge.color ?? 'unknown'}`);
  const glyph = (item: TerrainSelection) => item.edge.kind === 'lift' ? <GondolaIcon fontSize="small" />
    : <PisteDot color={item.edge.color === 'unknown' ? undefined : item.edge.color} />;
  const metrics = selected && terrainMetrics(selected);
  const lift = selected?.edge.kind === 'lift';
  const vertical = metrics && metrics.start != null && metrics.finish != null
    ? lift ? metrics.finish - metrics.start : metrics.start - metrics.finish : null;
  const hours = lift && selected && new Set(selected.edges.map(edge => edge.openingHours)).size === 1
    ? selected.edge.openingHours : undefined;
  const reportedTime = retrievedAt && new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeZone, timeStyle: 'short' }).format(new Date(retrievedAt));
  const operatorState = reported === 'unknown' ? undefined : reported;
  const operatorTone = operatorState === 'preparation' || operatorState === 'shared' ? 'partial' : operatorState;
  return (
    <Paper component="section" dir={dir} aria-labelledby={titleId} variant="outlined" sx={{
      position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 8, width: 'min(380px, calc(100% - 20px))',
      bottom: mobile ? 'calc(66px + env(safe-area-inset-bottom, 0px))' : 16,
      maxHeight: '66%', display: 'flex', flexDirection: 'column', borderRadius: '15px', boxShadow: 4,
    }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 1, px: 1.25, pt: 1.25, pb: 0.75, flexShrink: 0 }}>
          <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <Typography id={titleId} component="h2" variant="subtitle1" sx={{ fontWeight: 750 }}>
              {selected ? <bdi>{name(selected)}</bdi> : t('terrain.choose')}
            </Typography>
            {selected && metrics && <Typography component="div" variant="caption" sx={{
              display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, color: 'text.secondary',
            }}>
              {lift || selected.edge.offPiste || metrics.colors.length < 2 ? <>{glyph(selected)}{type(selected)}</>
                : metrics.colors.map((color, i) => (
                  <Box key={i} component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                    <PisteDot color={color} />{i < metrics.colors.length - 1
                      ? t('terrain.colorThen', { color: t(`color.${color}`) }) : t(`color.${color}`)}
                  </Box>
                ))}
              {metrics.branches && <span>{`\u00b7 ${t('terrain.otherBranches')}`}</span>}
            </Typography>}
          </Box>
          <IconButton aria-label={t('common.close')} size="small" onClick={onDismiss}><CloseIcon fontSize="small" /></IconButton>
        </Box>
      {/* The scrolling part has no background of its own. With the solid card as the scroller, the
          browser could skip painting a patch of the map beside it and left it black. */}
      <Stack spacing={0.75} sx={{ px: 1.25, pb: 1.25, minHeight: 0, overflowY: 'auto', '& > *': { flexShrink: 0 } }}>
        {!selected ? (
          <PlanRows>{candidates.map(item => (
            <PlanRow compact key={item.key} label={<bdi>{name(item)}</bdi>} detail={type(item)} leading={glyph(item)}
              onClick={() => onSelect(item.key)} />
          ))}</PlanRows>
        ) : metrics && <>
          <PlanMetrics compact wideFirst={lift} readings={[
            ...(metrics.ride ? [[t('terrain.rideTime'), <bdi key="time">{metrics.ride.estimated
              ? fmtRoughDuration(metrics.ride.seconds) : fmtDurationWithSeconds(metrics.ride.seconds)}</bdi>] as const] : []),
            [t('app.routes.distance'), <bdi key="distance">{fmtDistance(metrics.lengthM)}</bdi>],
            ...(vertical !== null && vertical >= 0 ? [[t(lift ? 'terrain.rise' : 'iconicDetails.descent'), <bdi key="vertical">{elevation(vertical)}</bdi>] as const] : []),
          ]} />
          {metrics.start != null && metrics.finish != null && (
            <Typography variant="caption" color="text.secondary">
              {t(lift ? 'terrain.stations' : 'terrain.endpoints', { start: elevation(metrics.start), end: elevation(metrics.finish) })}
            </Typography>
          )}
          {(manualClosed || part?.closed || opening?.tappedOpen || avoided || operatorState) && (
            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
              {manualClosed && <Chip size="small" label={t('terrain.closedByYou')} color="error" variant="outlined" />}
              {part?.closed && !manualClosed && <Chip size="small" label={t('terrain.partClosedByYou')} color="error" variant="outlined" />}
              {opening?.tappedOpen && <Chip size="small" label={t('terrain.openedByYou')} color="success" variant="outlined" />}
              {avoided && !manualClosed && reported !== 'closed' && reported !== 'preparation' && <Chip size="small" label={t('terrain.avoidedByYou')} />}
              {operatorTone && <Chip size="small" label={t(`terrain.reported.${operatorState}`)}
                color={operatorStatusColor[operatorTone]} variant="outlined" sx={theme => {
                  const [, color] = operatorStatusTones[theme.palette.mode][operatorTone];
                  return { color, borderColor: 'currentColor' };
                }} />}
            </Box>
          )}
          {!operatorState && (
            <Typography variant="caption" color="text.secondary">
              {t(selected.edge.replacementOnly ? 'terrain.replacementOnly' : 'terrain.reported.unknown')}
            </Typography>
          )}
          {reason && <Typography variant="body2" sx={{ fontWeight: 600 }}>{reason}</Typography>}
          {operatorState && reportedTime && (
            <Typography variant="caption" color="text.secondary">{t('terrain.retrievedAt', { time: reportedTime })}</Typography>
          )}
          {hours && <Typography variant="caption" color="text.secondary">{t('terrain.publishedHours', { hours })}</Typography>}
          <PersonalTerrainActionsDisclosure key={selected.key} avoided={avoided} closed={manualClosed}
            onAvoid={onAvoid} onToggleClosure={onCloseToday} opening={opening}
            part={part && { closed: part.closed, length: fmtDistance(part.lengthM), onToggle: part.onToggle }} />
          <ButtonBase onClick={onReport} aria-haspopup="dialog" sx={{
            '&&': { mt: 0 }, minHeight: 40, justifyContent: 'flex-start', gap: 0.75, borderTop: 1, borderColor: 'divider', color: 'text.secondary',
            '&:hover': { color: 'text.primary' }, '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
          }}>
            <OutlinedFlagIcon aria-hidden sx={{ fontSize: 16 }} />
            <Typography component="span" variant="caption" sx={{ fontWeight: 600 }}>{t('report.fromCard')}</Typography>
          </ButtonBase>
        </>}
      </Stack>
    </Paper>
  );
}
