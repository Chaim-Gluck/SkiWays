import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { IconicRouteOverview } from '../data/iconicRoutes';
import type { ResortGraph } from '../types/domain';
import { measureIconicProfile } from '../routing/iconicProfile';
import { IconicDirectionArrow } from './IconicDirectionArrow';
import { PisteColorMix, PisteColors } from './PisteColorMix';
import { PlanFeature, PlanMetrics } from './PlanSurfaces';

export function IconicRouteDetails({ preset, graph, measuredProfile, resortName }: {
  preset: IconicRouteOverview;
  graph: ResortGraph | null;
  measuredProfile?: ReturnType<typeof measureIconicProfile>;
  resortName?: string;
}) {
  const { t, i18n } = useTranslation();
  const profile = useMemo(() => measuredProfile !== undefined ? measuredProfile
    : graph ? measureIconicProfile(graph, preset) : null, [graph, preset, measuredProfile]);
  const locale = i18n.resolvedLanguage;
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const kilometres = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const distance = (meters: number) => meters >= 1000
    ? t('units.km', { value: kilometres.format(meters / 1000) })
    : t('units.m', { value: format.format(meters) });
  const elevation = (meters: number | null) => meters === null
    ? '—' : t('units.m', { value: format.format(meters) });
  const reasonKey = `iconicDetails.reasons.${preset.id}`;
  const directionLabel = t(`app.resort.iconicDirection.${preset.direction}`);
  const title = preset.loop ? (
    <>
      {preset.name && <Box component="span" sx={{ display: 'block' }}><bdi>{preset.name}</bdi></Box>}
      <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <IconicDirectionArrow direction={preset.direction} />
        <span>{directionLabel}</span>
      </Box>
    </>
  ) : preset.name ? <bdi>{preset.name}</bdi> : directionLabel;
  const readings: { label: string; value: ReactNode }[] = profile ? [
    { label: t('iconicDetails.distance'), value: distance(profile.distanceM) },
    { label: t('iconicDetails.descent'), value: elevation(profile.descentM) },
    { label: t('iconicDetails.ascent'), value: elevation(profile.ascentM) },
    { label: t('iconicDetails.startElevation'), value: elevation(profile.startM) },
    { label: t('iconicDetails.finishElevation'), value: elevation(profile.finishM) },
    { label: t('iconicDetails.difficulty', { defaultValue: 'Difficulty' }), value: profile.colors.length
      ? <PisteColors colors={profile.colors} /> : '—' },
  ] : [];

  return (
    <Box component="section" sx={{ display: 'grid', gap: 0.75, my: 1 }}>
      <PlanFeature label={resortName ?? t('iconicDetails.why')} title={title}
        hint={i18n.exists(reasonKey) ? t(reasonKey) : undefined} />
      {profile ? (
        <>
          {[readings.slice(0, 3), readings.slice(3)].map(group => (
            <PlanMetrics key={group[0].label}
              readings={group.map(({ label, value }) => [label, <bdi key={label} dir={i18n.dir(locale)}>{value}</bdi>])} />
          ))}
          {profile.colors.length > 1 && <PisteColorMix colors={profile.colors} distance={distance} />}
          <Typography variant="caption" color="text.secondary">
            {t(profile.liftM ? 'iconicDetails.referenceWithLifts' : 'iconicDetails.reference', { distance: distance(profile.liftM) })}
            {preset.loop && ` ${t('iconicDetails.loopEntry')}`}
          </Typography>
        </>
      ) : (
        <Typography variant="caption" color="text.secondary">
          {t(!graph && preset.routing ? 'iconicDetails.loading' : 'iconicDetails.unavailable')}
        </Typography>
      )}
    </Box>
  );
}
