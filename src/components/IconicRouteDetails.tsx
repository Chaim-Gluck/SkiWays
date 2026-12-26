import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import type { IconicRouteOverview } from '../data/iconicRoutes';
import type { ResortGraph } from '../types/domain';
import { measureIconicProfile } from '../routing/iconicProfile';
import { COLOR_HEX } from './navChip';

export function IconicRouteDetails({ preset, graph }: { preset: IconicRouteOverview; graph: ResortGraph | null }) {
  const { t, i18n } = useTranslation();
  const profile = useMemo(() => graph ? measureIconicProfile(graph, preset) : null, [graph, preset]);
  const locale = i18n.resolvedLanguage;
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const kilometres = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat(locale, { maximumFractionDigits: 0, signDisplay: 'exceptZero' });
  const distance = (meters: number) => meters >= 1000
    ? t('units.km', { value: kilometres.format(meters / 1000) })
    : t('units.m', { value: format.format(meters) });
  // Isolate the signed number, not the Hebrew unit and its punctuation.
  const elevation = (meters: number | null, net = false) => meters === null
    ? '—' : t('units.m', { value: net ? `\u2066${signed.format(meters)}\u2069` : format.format(meters) });
  const reasonKey = `iconicDetails.reasons.${preset.id}`;
  const readings = profile ? [
    { label: t('iconicDetails.distance'), value: distance(profile.distanceM) },
    { label: t('iconicDetails.descent'), value: elevation(profile.descentM) },
    { label: t('iconicDetails.net'), value: elevation(profile.netM, true) },
    { label: t('iconicDetails.startElevation'), value: elevation(profile.startM), wide: true },
    { label: t('iconicDetails.finishElevation'), value: elevation(profile.finishM), wide: true },
  ] : [];

  return (
    <Paper component="section" variant="outlined" sx={{ p: 1.5, my: 1, borderRadius: 2 }}>
      {i18n.exists(reasonKey) && (
        <>
          <Typography component="h3" variant="subtitle2" color="primary.main">{t('iconicDetails.why')}</Typography>
          <Typography variant="body2" sx={{ mb: 1.25 }}>{t(reasonKey)}</Typography>
        </>
      )}
      {profile ? (
        <>
          <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 1, m: 0, mb: 1 }}>
            {readings.map(({ label, value, wide }) => (
              <Box key={label} sx={{
                gridColumn: wide ? 'span 3' : 'span 2', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                p: 1, bgcolor: 'action.hover', borderRadius: 1.5,
              }}>
                <Typography component="dt" variant="caption" color="text.secondary">{label}</Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  <bdi dir={i18n.dir(locale)}>{value}</bdi>
                </Typography>
              </Box>
            ))}
          </Box>
          {profile.colors.length > 0 && (
            <>
              <Typography component="h4" variant="subtitle2">{t('iconicDetails.colors')}</Typography>
              <Box aria-hidden="true" sx={{ display: 'flex', height: 9, borderRadius: 1, overflow: 'hidden', border: '1px solid', borderColor: 'divider', my: 0.5 }}>
                {profile.colors.map(({ color, distanceM }) => (
                  <Box key={color} sx={{ flexGrow: distanceM, flexBasis: 0, bgcolor: COLOR_HEX[color] }} />
                ))}
              </Box>
              <Box component="ul" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, p: 0, m: 0, listStyle: 'none' }}>
                {profile.colors.map(({ color, distanceM }) => (
                  <Typography component="li" variant="caption" key={color}
                    sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Box component="span" aria-hidden="true" sx={{
                      width: 9, height: 9, flexShrink: 0, borderRadius: '50%', bgcolor: COLOR_HEX[color],
                      border: '1px solid', borderColor: 'divider',
                    }} />
                    {t(`color.${color}`)} <bdi>{distance(distanceM)}</bdi>
                  </Typography>
                ))}
              </Box>
            </>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            {t(profile.liftM ? 'iconicDetails.referenceWithLifts' : 'iconicDetails.reference', { distance: distance(profile.liftM) })}
            {preset.loop && ` ${t('iconicDetails.loopEntry')}`}
          </Typography>
        </>
      ) : (
        <Typography variant="caption" color="text.secondary">
          {t(!graph && preset.routing ? 'iconicDetails.loading' : 'iconicDetails.unavailable')}
        </Typography>
      )}
    </Paper>
  );
}
