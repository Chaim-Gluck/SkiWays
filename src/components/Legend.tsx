import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../i18n/language-context';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import LegendToggleIcon from '@mui/icons-material/LegendToggle';
import { CLOSURE_BADGE, MAP_INK, PISTE_INK } from './mapInk';
import { mapControlButtonSx } from './panelStyles';

const DIFFICULTIES = ['green', 'blue', 'red', 'black'] as const;
const LINE_STYLES = [
  ['piste-unrated', { color: PISTE_INK.unknown }],
  ['piste-offpiste', MAP_INK.offPiste],
  ['connector', MAP_INK.connector],
  ['synthetic', MAP_INK.synthetic],
  ['custom', MAP_INK.custom],
] as const;

function LineSample({ color, dash, route, closed }: { color: string; dash?: number[]; route?: boolean; closed?: boolean }) {
  const dashArray = dash?.map(value => value * 2.6).join(' ');
  const { size, radius, ringWidth, crossWidth, fill } = CLOSURE_BADGE;
  const center = size / 2;
  const lo = center - radius / 2;
  const hi = center + radius / 2;
  return (
    <Box aria-hidden="true" sx={{ width: 32, height: 16, flex: '0 0 32px', display: 'grid', placeItems: 'center' }}>
      <svg width="32" height="16" viewBox="0 0 32 16">
        {color === PISTE_INK.black && !dash && <path d="M2 8h28" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".8" />}
        <path d="M2 8h28" stroke={color} strokeWidth={route ? 9 : 3}
          strokeDasharray={dashArray} strokeLinecap={dash ? 'butt' : 'round'} opacity={route ? 0.72 : 1} />
        {route && <path d="M2 8h28" stroke={PISTE_INK.blue} strokeWidth="3" strokeLinecap="round" />}
        {closed && (
          <svg x="8" y="0" width="16" height="16" viewBox={`0 0 ${size} ${size}`} stroke={MAP_INK.closed.color}>
            <circle cx={center} cy={center} r={radius} fill={fill} strokeWidth={ringWidth} />
            <path d={`M${lo} ${lo}L${hi} ${hi} M${hi} ${lo}L${lo} ${hi}`}
              fill="none" strokeWidth={crossWidth} strokeLinecap="round" />
          </svg>
        )}
      </svg>
    </Box>
  );
}

export function Legend() {
  const { t } = useTranslation();
  // The map shell is pinned LTR; this panel is prose, so it asks for the reading direction back.
  const { rtl } = useLanguage();
  const dir = rtl ? 'rtl' : 'ltr';
  const [open, setOpen] = useState(false);
  const sectionSx = { bgcolor: 'action.hover', borderRadius: 1.5, p: 0.75, mb: 0.75 };
  const rowSx = { display: 'flex', alignItems: 'center', gap: 0.75, minHeight: 23 };
  if (!open) return (
    <IconButton size="small" sx={mapControlButtonSx} onClick={() => setOpen(true)}
      aria-expanded={false} aria-label={t('legend.show')} title={t('legend.title')}>
      <LegendToggleIcon fontSize="small" />
    </IconButton>
  );
  return (
    <Paper
      elevation={3}
      dir={dir}
      sx={{
        p: 0.75, borderRadius: 2, border: 1, borderColor: 'divider',
        width: 284, maxWidth: '100%', bgcolor: 'var(--glass)', backdropFilter: 'blur(3px)',
      }}
    >
          {/* Header pinned LTR: the close X sits on the panel's top-left corner, where the collapsed
              icon was, so opening and closing is one thumb position in every language. */}
          <Box dir="ltr" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
            <IconButton size="small" onClick={() => setOpen(false)} aria-label={t('legend.collapse')} sx={{ p: 0.25 }}>
              <CloseIcon fontSize="small" />
            </IconButton>
            <Typography dir={dir} variant="caption" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <LegendToggleIcon fontSize="small" /> {t('legend.title')}
            </Typography>
          </Box>
          <Box sx={{ mt: 0.75 }}>
            <Box component="section" aria-label={t('legend.groups.pistesAndLifts')} sx={sectionSx}>
              <Typography component="h3" variant="caption" sx={{ fontWeight: 800 }}>{t('legend.groups.pistesAndLifts')}</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                {DIFFICULTIES.map(color => (
                  <Box key={color} sx={rowSx}>
                    <LineSample color={PISTE_INK[color]} /><Typography variant="caption">{t(`color.${color}`)}</Typography>
                  </Box>
                ))}
              </Box>
              <Box sx={rowSx}><LineSample {...MAP_INK.lift} /><Typography variant="caption">{t('legend.rows.lift')}</Typography></Box>
            </Box>
            <Box component="section" aria-label={t('legend.groups.lineStyles')} sx={sectionSx}>
              <Typography component="h3" variant="caption" sx={{ fontWeight: 800 }}>{t('legend.groups.lineStyles')}</Typography>
              {LINE_STYLES.map(([row, ink]) => (
                <Box key={row} sx={rowSx}>
                  <LineSample {...ink} /><Typography variant="caption">{t(`legend.rows.${row}`)}</Typography>
                </Box>
              ))}
            </Box>
            <Box component="section" aria-label={t('legend.groups.routeStatus')} sx={{ ...sectionSx, mb: 0 }}>
              <Typography component="h3" variant="caption" sx={{ fontWeight: 800 }}>{t('legend.groups.routeStatus')}</Typography>
              <Box sx={rowSx}><LineSample color={MAP_INK.route} route /><Typography variant="caption">{t('legend.rows.route')}</Typography></Box>
              <Box sx={rowSx}><LineSample {...MAP_INK.closed} closed /><Typography variant="caption">{t('legend.rows.closed')}</Typography></Box>
            </Box>
          </Box>
    </Paper>
  );
}
