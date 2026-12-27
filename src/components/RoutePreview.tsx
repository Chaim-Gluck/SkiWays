import { useTranslation } from 'react-i18next';
import type { Route } from '../types/domain';
import { fmtClock, fmtDistance, fmtDuration } from '../utils/format';
import { routeLabelKey, routeOptionLabels } from '../utils/routeLabels';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { tr } from '../utils/text';
import { PlanMetrics } from './PlanSurfaces';
import { GondolaIcon } from './GondolaIcon';
import { optionBPanelPalette } from '../themeStyles';
import { MapOptionCard } from './MapOptionCard';

const SLOPE_HEX: Record<string, string> = {
  green: '#2e7d32', blue: '#1565c0', red: '#d32f2f', black: '#222', unknown: '#ff9800', none: '#ff9800',
};

interface Props {
  routes: Route[];
  selectedIndex: number;
  onSelect: (i: number) => void;
  onStart: () => void;
  onDetails: () => void;
  onDismiss: () => void;
  bottom: number | string;
}

/**
 * Waze-style route preview shown over the map after "Find routes": switch between the options and
 * start navigation without digging into the controls sheet/sidebar. Positioned absolutely inside
 * the map area so it centres over the map on both desktop and mobile.
 */
export function RoutePreview({ routes, selectedIndex, onSelect, onStart, onDetails, onDismiss, bottom }: Props) {
  const { t } = useTranslation();
  const n = routes.length;
  const r = routes[selectedIndex];
  if (!r) return null;
  const s = r.stats;
  const colorParts = Object.entries(s.colorBreakdownM).filter(([, m]) => (m ?? 0) > 0);
  const usesLiftDownhill = r.legs.some((l) => l.kind === 'lift' && l.isDownload);
  const cycle = (d: number) => onSelect((selectedIndex + d + n) % n);
  const leaveBy = s.timingMode === 'arrive_by' && !!s.startTime;
  const clock = leaveBy ? s.startTime : s.arriveTime;
  const status = s.operatingStatus;
  const statusWarning = status && (!status.applied || status.liveOpeningEdgeIds?.length) ? status.notice : undefined;
  const labels = routeOptionLabels(routes)[selectedIndex];

  return (
    <MapOptionCard bottom={bottom} index={selectedIndex} total={n} previousLabel={t('preview.prev')} nextLabel={t('preview.next')}
      onPrev={() => cycle(-1)} onNext={() => cycle(1)} onDismiss={onDismiss} onDetails={onDetails}
      primaryLabel={t('app.routes.navigate')} onPrimary={onStart}>
      {labels.length > 0 && (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mb: 0.875 }}>
          {labels.map(label => (
            <Chip key={label} size="small" label={t(routeLabelKey(label))}
              sx={theme => ({
                height: 22, fontSize: '0.6875rem', borderRadius: '6px', fontWeight: 760,
                bgcolor: optionBPanelPalette[theme.palette.mode].tint, color: optionBPanelPalette[theme.palette.mode].accent,
                '& .MuiChip-label': { px: 0.75 },
              })} />
          ))}
        </Box>
      )}
      <PlanMetrics readings={[
        [t('app.routes.travelTime'), fmtDuration(s.totalDurationS)],
        [t('app.routes.distance'), fmtDistance(s.totalDistanceM)],
        ...(clock ? [[t(leaveBy ? 'route.leaveBy' : 'app.routes.eta'), fmtClock(clock)] as const] : []),
      ]} />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.875 }}>
        <GondolaIcon sx={{ fontSize: 16 }} />
        {t('route.lifts', { count: s.liftCount })}
      </Typography>

      {colorParts.length > 0 && (
        <Box sx={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', mt: 0.75 }}>
          {colorParts.map(([c, m]) => (
            <Box key={c} sx={{ flex: m ?? 0, bgcolor: SLOPE_HEX[c] ?? '#ff9800' }} title={`${t(`color.${c}`)}: ${fmtDistance(m ?? 0)}`} />
          ))}
        </Box>
      )}

      {usesLiftDownhill && (
        <Typography variant="caption" color="warning.main" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
          <GondolaIcon sx={{ fontSize: 16 }} />{t('route.liftDownhill')}
        </Typography>
      )}
      {statusWarning && (
        <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 0.5 }}>
          {tr(t, statusWarning)}
        </Typography>
      )}
    </MapOptionCard>
  );
}
