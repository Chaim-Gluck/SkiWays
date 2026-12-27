import { useTranslation } from 'react-i18next';
import { bidiName, fmtDistance } from '../utils/format';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { PISTE_COLOR_ORDER, type GraphEdge, type PisteColor, type RouteStats } from '../types/domain';
import { tr } from '../utils/text';
import { PisteColorMix } from './PisteColorMix';
import { PlanFeature, PlanMetrics } from './PlanSurfaces';
import { optionBPanelPalette } from '../themeStyles';

const primarySx = {
  minHeight: 38, px: 1.25, py: 0.875, borderRadius: '9px', fontSize: '0.75rem', fontWeight: 730,
} as const;

const chevronSx = {
  width: 44, height: 44, color: 'text.secondary',
  '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: -2 },
};

export interface LongestRunView {
  distanceM: number;
  descentM: number;
  startName: string;
  endName: string;
  edges?: readonly Pick<GraphEdge, 'kind' | 'color' | 'lengthM'>[];
  /** True when the run crosses a pipeline-inferred gap-fill, which may not be truly skiable. */
  usesInferred?: boolean;
  operatingStatus?: RouteStats['operatingStatus'];
}

interface Props {
  runs: LongestRunView[] | null;
  index: number;
  /** "Allow a bit of poling" — whether a shallow named piste still counts as skiing. */
  allowPoling: boolean;
  onAllowPolingChange: (value: boolean) => void;
  mapUnavailable?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onShowOnMap: () => void;
}

export function LongestRunPanel({
  runs,
  index,
  allowPoling,
  onAllowPolingChange,
  mapUnavailable,
  onPrev,
  onNext,
  onShowOnMap,
}: Props) {
  const { t, i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';
  const run = runs && runs.length ? runs[index] : null;
  const total = runs?.length ?? 0;
  const whole = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const byColor = new Map<PisteColor, number>();
  for (const { kind, color, lengthM } of run?.edges ?? []) {
    if (kind !== 'lift' && color) byColor.set(color, (byColor.get(color) ?? 0) + lengthM);
  }
  const colors = [...PISTE_COLOR_ORDER, 'unknown' as const]
    .map(color => ({ color, distanceM: byColor.get(color) ?? 0 }))
    .filter(({ distanceM }) => distanceM > 0);

  const poling = (
    <Box sx={{ bgcolor: theme => optionBPanelPalette[theme.palette.mode].soft, borderRadius: '12px', overflow: 'hidden' }}>
      <FormControlLabel labelPlacement="start"
        sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, m: 0, px: 1.25, py: 0.5, minHeight: 44,
          '& .MuiFormControlLabel-label': { flex: 1 } }}
        control={<Switch size="small" checked={allowPoling} onChange={(e) => onAllowPolingChange(e.target.checked)}
          sx={{ '& .MuiSwitch-switchBase.Mui-checked': { color: theme => optionBPanelPalette[theme.palette.mode].accent } }}
          slotProps={{ input: { role: 'switch' } }} />}
        label={
          <Box component="span" sx={{ display: 'block' }}>
            <Typography component="span" variant="body2" sx={{ display: 'block', fontSize: '0.8125rem', fontWeight: 710, lineHeight: 1.45 }}>{t('longest.allowPoling')}</Typography>
            <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.6875rem', lineHeight: 1.45 }}>{t('longest.allowPolingHint')}</Typography>
          </Box>
        }
      />
    </Box>
  );

  if (!run) return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <PlanFeature compact label={t('longest.findLabel')}
      title={t('longest.findDescent')} hint={t('longest.intro')} />
      {poling}
      {runs === null && !mapUnavailable ? (
      <Typography role="status" variant="body2" color="text.secondary">{t('longest.searching')}</Typography>
      ) : (
      <Alert severity="warning" variant="outlined">
        {t(mapUnavailable ? 'app.status.loadFailedTitle' : 'longest.noResults')}
      </Alert>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Box aria-live="polite" aria-atomic="true">
        <PlanFeature compact label={t('longest.position', { index: index + 1, total })}
          title={t('longest.endpoints', { start: bidiName(run.startName), finish: bidiName(run.endName) })}
          hint={t('longest.resultIntro')}
          labelActions={total > 1 && <Box sx={{ display: 'flex', flexShrink: 0, my: -0.625, marginInlineEnd: -0.625 }}>
            <IconButton aria-label={t('longest.prev')} title={t('longest.prev')} onClick={onPrev} sx={chevronSx}>
              {rtl ? <ChevronRightIcon sx={{ fontSize: 18 }} /> : <ChevronLeftIcon sx={{ fontSize: 18 }} />}
            </IconButton>
            <IconButton aria-label={t('longest.next')} title={t('longest.next')} onClick={onNext} sx={chevronSx}>
              {rtl ? <ChevronLeftIcon sx={{ fontSize: 18 }} /> : <ChevronRightIcon sx={{ fontSize: 18 }} />}
            </IconButton>
          </Box>} />
      </Box>
      {poling}
      <PlanMetrics compact readings={[
        [t('iconicDetails.distance'), <bdi key="distance">{fmtDistance(run.distanceM)}</bdi>],
        [t('iconicDetails.descent'), <bdi key="descent">{t('units.m', { value: whole.format(run.descentM) })}</bdi>],
        [t('closed.groupLifts'), whole.format(0)],
      ]} />
      <PisteColorMix colors={colors} distance={fmtDistance} />
      {run.usesInferred && <Alert severity="warning" sx={{ py: 0 }}>{t('longest.inferredWarning')}</Alert>}
      {run.operatingStatus && (
        <Alert severity={run.operatingStatus.applied ? 'info' : 'warning'} sx={{ py: 0 }}>
          {tr(t, run.operatingStatus.notice)}
        </Alert>
      )}
      <Button fullWidth variant="contained" onClick={onShowOnMap} sx={primarySx}>{t('common.showOnMap')}</Button>
    </Box>
  );
}
