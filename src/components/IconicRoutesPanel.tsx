import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Collapse from '@mui/material/Collapse';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import DownhillSkiingIcon from '@mui/icons-material/DownhillSkiing';
import MapIcon from '@mui/icons-material/Map';
import type { IconicRouteOverview, IconicRoutesOverview } from '../data/iconicRoutes';
import { loadIconicRoutes } from '../data/resortData';
import { closedOnIconicRoute, measureIconicProfile } from '../routing/iconicProfile';
import { bidiName } from '../utils/format';
import { operatorStatusTones, optionBPanelPalette } from '../themeStyles';
import type { ResortGraph } from '../types/domain';
import { IconicDirectionArrow } from './IconicDirectionArrow';
import { IconicRouteDetails } from './IconicRouteDetails';
import { PisteColors } from './PisteColorMix';
import { PlanFeature, PlanRow, PlanRows } from './PlanSurfaces';
import { MapPreviewActions } from './MapOptionCard';

type OverviewState =
  | { kind: 'loading' | 'missing' | 'error' }
  | { kind: 'ready'; overview: IconicRoutesOverview };

type Props = {
  resortId: string;
  /** Everything shut now, by the resort or by the skier. */
  closedKeys?: readonly string[];
} & ({
  graph?: ResortGraph | null;
  featured: { preferredId?: string; onView: (route: IconicRouteOverview) => void };
} | {
  featured?: undefined;
  graph: ResortGraph | null;
  selectedId?: string;
  initialRouteId?: string;
  onSelect: (name: string, route: IconicRouteOverview, revealMap: boolean) => void;
  onSki: (route: IconicRouteOverview) => void;
  onClear: () => void;
  onBackToResort?: () => void;
  onScreenChange?: (screen: 'catalog' | 'detail' | 'empty') => void;
});

export function IconicLandmarksPreview({ route, catalogName, dir, onDetails, onSki, onDismiss }: {
  route: IconicRouteOverview;
  catalogName: string;
  dir: 'ltr' | 'rtl';
  onDetails: () => void;
  onSki: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" dir={dir} style={{ left: '50%', transform: 'translateX(-50%)' }} sx={{
      position: 'absolute', zIndex: 6, bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))',
      width: 'min(380px, calc(100% - 20px))', p: 1.25, borderRadius: '15px', boxShadow: 4,
    }}>
      <Box sx={{ display: 'flex', alignItems: 'start', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 800 }}>
            {t('app.resort.iconicLandmarks')}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
            {route.name ? <bdi>{route.name}</bdi>
              : <><bdi>{catalogName}</bdi> · {t(`app.resort.iconicDirection.${route.direction}`)}</>}
          </Typography>
          {!route.loop && route.waypoints.length > 1 && (
            <Typography variant="caption" color="text.secondary">
              {t('app.resort.iconicMarkedEndpoints', { defaultValue: 'Marked start and finish' })}
            </Typography>
          )}
        </Box>
        <IconButton size="small" onClick={onDismiss} aria-label={t('common.dismiss')}><CloseIcon fontSize="small" /></IconButton>
      </Box>
      <MapPreviewActions onDetails={onDetails}
        primary={route.routing ? { label: t('longest.skiThisRun'), onClick: onSki, icon: <DownhillSkiingIcon /> } : undefined} />
    </Paper>
  );
}

export function IconicRoutesPanel(props: Props) {
  const { resortId, featured } = props;
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<OverviewState>({ kind: 'loading' });
  const [detailId, setDetailId] = useState<string | null>();
  const [sourceRouteId, setSourceRouteId] = useState<string | null>(null);
  const sourcesId = useId();

  useEffect(() => {
    const request = new AbortController();
    void loadIconicRoutes(resortId, request.signal).then(overview => {
      if (!request.signal.aborted) setState(overview ? { kind: 'ready', overview } : { kind: 'missing' });
    }).catch((error: unknown) => {
      if (request.signal.aborted) return;
      console.warn('Could not load iconic routes', error);
      setState({ kind: 'error' });
    });
    return () => request.abort();
  }, [resortId]);

  const overview = state.kind === 'ready' ? state.overview : undefined;
  const selected = !featured ? overview?.routes.find(route =>
    route.id === (detailId === undefined ? props.selectedId ?? props.initialRouteId : detailId)) : undefined;
  const empty = state.kind === 'missing' || (overview !== undefined && overview.routes.length === 0);
  const onScreenChange = !featured ? props.onScreenChange : undefined;
  const screen = selected ? 'detail' : empty ? 'empty' : 'catalog';
  useEffect(() => { onScreenChange?.(screen); }, [screen, onScreenChange]);
  const graph = props.graph?.resortId === resortId ? props.graph : null;
  const preferredId = featured?.preferredId;
  const featuredRoute = overview?.routes.find(item => item.id === preferredId) ?? overview?.routes[0];
  const isFeatured = !!featured;
  const profiles = useMemo(() => {
    const routes = isFeatured ? (featuredRoute ? [featuredRoute] : []) : overview?.routes;
    return new Map(graph && routes ? routes.map(route => [route.id, measureIconicProfile(graph, route)]) : []);
  }, [graph, isFeatured, overview, featuredRoute]);
  // The list is rebuilt with every clock tick; only its content matters.
  const closedSignature = JSON.stringify(props.closedKeys ?? []);
  const closures = useMemo(() => {
    const keys: string[] = JSON.parse(closedSignature);
    const routes = isFeatured ? (featuredRoute ? [featuredRoute] : []) : overview?.routes;
    return new Map(graph && routes && keys.length ? routes.map(route => [route.id, closedOnIconicRoute(graph, route, keys)]) : []);
  }, [graph, isFeatured, overview, featuredRoute, closedSignature]);
  const closedText = (route: IconicRouteOverview, most = Infinity) => {
    const names = closures.get(route.id);
    if (!names?.length) return null;
    const more = names.length - most;
    return t('iconicDetails.closedNow', { names: [...names.slice(0, most).map(item => bidiName(item)),
      ...(more > 0 ? [t('closing.more', { count: more })] : [])].join(', ') });
  };
  const closedLine = (route: IconicRouteOverview) => {
    const text = closedText(route, 2);
    return text && <Box component="span" sx={theme => ({ display: 'block', fontWeight: 700, color: operatorStatusTones[theme.palette.mode].closed[1] })}>{text}</Box>;
  };
  const name = (route: IconicRouteOverview) => route.name
    ? <bdi>{route.name}</bdi> : t(`app.resort.iconicDirection.${route.direction}`);
  const whole = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const km = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 2 });
  const meters = (value: number) => t('units.m', { value: whole.format(value) });
  const distance = (value: number) => value >= 1000 ? t('units.km', { value: km.format(value / 1000) }) : meters(value);
  const readings = (profile: NonNullable<ReturnType<typeof measureIconicProfile>>, showDescent: boolean) => (
    <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5 }}>
      {profile.colors.length > 0 && <><PisteColors colors={profile.colors} /><span aria-hidden>·</span></>}
      <bdi>{distance(profile.distanceM)}</bdi>
      {showDescent && profile.descentM !== null && (
        <><span aria-hidden>·</span><bdi>{t('longest.descent', { distance: meters(profile.descentM) })}</bdi></>
      )}
    </Box>
  );
  if (featured) {
    const route = featuredRoute;
    if (!route) return null;
    const profile = profiles.get(route.id);
    const reasonKey = `iconicDetails.reasons.${route.id}`;
    return (
      <Box sx={{ mb: 1 }}>
        <PlanFeature label={t('app.resort.featuredIconic')} title={name(route)}
          hint={t(reasonKey, { defaultValue: t('app.resort.iconicBlurb') })} />
        {profile && <Typography component="div" variant="caption" color="text.secondary" sx={{ mt: 0.75 }}>{readings(profile, true)}{closedLine(route)}</Typography>}
        <Button size="small" onClick={() => featured.onView(route)}>{t('app.resort.viewIconic')}</Button>
      </Box>
    );
  }

  const { selectedId, onSelect, onSki, onClear, onBackToResort } = props;
  const backToCatalog = () => {
    setDetailId(null);
    if (selectedId) onClear();
  };
  return (
    <Box className="panel">
      {state.kind === 'loading' && (
        <Typography role="status" variant="body2" color="text.secondary">{t('app.resort.iconicLoading')}</Typography>
      )}
      {empty && (
        <Box>
          <PlanFeature compact label={t('app.resort.iconicHeading')} title={t('app.resort.iconicEmpty')}
            hint={t('app.resort.iconicEmptyHint')} />
          {onBackToResort && <Button size="small" sx={{ mt: 0.5 }} onClick={onBackToResort}>
            {t('app.resort.backToResort', { defaultValue: 'Back to resort' })}
          </Button>}
        </Box>
      )}
      {state.kind === 'error' && <Alert severity="warning" sx={{ mt: 1 }}>{t('app.resort.iconicError')}</Alert>}
      {overview && !selected && overview.routes.length > 0 && (
        <PlanRows>
          {overview.routes.map(route => {
            const profile = profiles.get(route.id);
            return (
              <PlanRow key={route.id} onClick={() => setDetailId(route.id)}
                label={route.loop ? (
                  <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 8px' }}>
                    <span><bdi>{overview.name}</bdi>{route.name && <> · {name(route)}</>}</span>
                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                      <Box component="span" sx={theme => ({
                        bgcolor: optionBPanelPalette[theme.palette.mode].neutralBadge, color: 'text.primary',
                        px: 1, py: 0.25, borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, lineHeight: 1.3,
                      })}>{t('app.resort.iconicLoopBadge')}</Box>
                      <IconicDirectionArrow direction={route.direction}
                        titleAccess={t(`app.resort.iconicDirection.${route.direction}`)} />
                    </Box>
                  </Box>
                ) : name(route)}
                detail={<>
                  {profile && readings(profile, false)}
                  {!profile && !route.loop && t('app.resort.iconicDirection.descent')}
                  {closedLine(route)}
                </>} />
            );
          })}
        </PlanRows>
      )}
      {overview && selected && (
        <>
          <Button size="small" onClick={() => { backToCatalog(); setSourceRouteId(null); }}>{t('app.resort.iconicBackToCatalog')}</Button>
          <IconicRouteDetails preset={selected} graph={graph} measuredProfile={profiles.get(selected.id)} resortName={overview.name} />
          {selected.loop && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {t('app.resort.iconicHoursNote')}
          </Typography>}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
            <Button size="small" startIcon={<MapIcon />}
              onClick={() => onSelect(overview.name, selected, true)}>{t('common.showOnMap')}</Button>
            <Button size="small" aria-expanded={sourceRouteId === selected.id} aria-controls={sourcesId}
              onClick={() => setSourceRouteId(sourceRouteId === selected.id ? null : selected.id)}>
              {t('iconicDetails.sources', { defaultValue: 'Winter map and source' })}
            </Button>
            {selectedId && <Button size="small" onClick={onClear}>{t('common.clear')}</Button>}
          </Box>
          {closedText(selected) && <Alert severity="warning" sx={{ mt: 1, py: 0.25 }}>{closedText(selected)}</Alert>}
          <Button fullWidth variant="contained" startIcon={<DownhillSkiingIcon />} sx={{ mt: 1 }}
            disabled={!selected.routing} onClick={() => onSki(selected)}>
            {t('longest.skiThisRun')}
          </Button>
          {!selected.routing && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {t('app.resort.iconicNavigationUnavailable')}
          </Typography>}
          <Collapse id={sourcesId} in={sourceRouteId === selected.id}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', pt: 1 }}>
            <Link href={overview.winterMap} target="_blank" rel="noopener noreferrer" variant="body2">
              {t('app.resort.iconicMap')}
            </Link>
            <Link href={selected.source} target="_blank" rel="noopener noreferrer" variant="body2">
              {t('app.resort.iconicGuide')}
            </Link>
            {selected.osmRelationId !== undefined && (
              <Link href={`https://www.openstreetmap.org/relation/${selected.osmRelationId}`}
                target="_blank" rel="noopener noreferrer" variant="body2">
                {t('app.resort.iconicOsmRoute')}
              </Link>
            )}
            <Link href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" variant="body2">
              © OpenStreetMap
            </Link>
          </Box>
          </Collapse>
          <Box component="details" sx={{ mt: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Typography component="summary" variant="body2" sx={{ py: 1, cursor: 'pointer', fontWeight: 750 }}>
              {t('iconicDetails.landmarks', { defaultValue: 'Route landmarks' })}
            </Typography>
            <Box component="ol" sx={{ paddingInlineStart: 3, my: 1 }}>
            {selected.waypoints.map((waypoint, index) => (
              <Typography component="li" key={`${waypoint.nodeId}:${index}`} variant="body2"><bdi>{waypoint.name}</bdi></Typography>
            ))}
            </Box>
          </Box>
        </>
      )}
    </Box>
  );
}
