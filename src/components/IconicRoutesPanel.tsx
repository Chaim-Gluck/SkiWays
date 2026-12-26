import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import DownhillSkiingIcon from '@mui/icons-material/DownhillSkiing';
import MapIcon from '@mui/icons-material/Map';
import type { IconicRouteOverview, IconicRoutesOverview } from '../data/iconicRoutes';
import { loadIconicRoutes } from '../data/resortData';
import type { ResortGraph } from '../types/domain';
import { IconicRouteDetails } from './IconicRouteDetails';

type OverviewState =
  | { kind: 'loading' | 'missing' | 'error' }
  | { kind: 'ready'; overview: IconicRoutesOverview };

interface Props {
  resortId: string;
  graph: ResortGraph | null;
  selectedId?: string;
  onSelect: (name: string, route: IconicRouteOverview, revealMap: boolean) => void;
  onSki: (route: IconicRouteOverview) => void;
  onClear: () => void;
}

export function IconicRoutesPanel({ resortId, graph, selectedId, onSelect, onSki, onClear }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<OverviewState>({ kind: 'loading' });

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
  const selected = overview?.routes.find(route => route.id === selectedId) ?? overview?.routes[0];
  return (
    <Box className="panel">
      <Typography variant="subtitle2">{t('app.resort.iconicHeading')}</Typography>
      {state.kind === 'loading' && (
        <Typography role="status" variant="body2" color="text.secondary">{t('app.resort.iconicLoading')}</Typography>
      )}
      {state.kind === 'missing' && (
        <>
          <Chip label={t('app.resort.iconicSoon')} size="small" color="primary" variant="outlined" sx={{ my: 1 }} />
          <Typography variant="body2" color="text.secondary">{t('app.resort.iconicBlurb')}</Typography>
        </>
      )}
      {state.kind === 'error' && <Alert severity="warning" sx={{ mt: 1 }}>{t('app.resort.iconicError')}</Alert>}
      {overview && selected && (
        <>
          <Typography variant="h6"><bdi>{overview.name}</bdi></Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, my: 1 }}>
            {overview.routes.map(route => (
              <Chip key={route.id} size="small" onClick={() => onSelect(overview.name, route, false)} aria-pressed={route.id === selected.id}
                color={route.direction === 'clockwise' ? 'warning' : 'success'}
                variant={route.id === selected.id ? 'filled' : 'outlined'}
                label={route.name ? <bdi>{route.name}</bdi> : t(`app.resort.iconicDirection.${route.direction}`)} />
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary">
            {t(selected.loop ? 'app.resort.iconicOverview' : 'app.resort.iconicDescentOverview')}
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
            <Button size="small" variant="outlined" startIcon={<MapIcon />}
              onClick={() => onSelect(overview.name, selected, true)}>{t('common.showOnMap')}</Button>
            <Button size="small" variant="contained" startIcon={<DownhillSkiingIcon />}
              disabled={!selected.routing} onClick={() => onSki(selected)}>
              {t('longest.skiThisRun')}
            </Button>
            {selectedId && <Button size="small" onClick={onClear}>{t('common.clear')}</Button>}
          </Box>
          {!selected.routing && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {t('app.resort.iconicNavigationUnavailable')}
          </Typography>}
          <IconicRouteDetails preset={selected} graph={graph?.resortId === resortId ? graph : null} />
          <Box component="ol" sx={{ paddingInlineStart: 3, my: 1 }}>
            {selected.waypoints.map((waypoint, index) => (
              <Typography component="li" key={`${waypoint.nodeId}:${index}`} variant="body2"><bdi>{waypoint.name}</bdi></Typography>
            ))}
          </Box>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <Link href={selected.source} target="_blank" rel="noopener noreferrer" variant="body2">
              {t('app.resort.iconicGuide')}
            </Link>
            <Link href={overview.winterMap} target="_blank" rel="noopener noreferrer" variant="body2">
              {t('app.resort.iconicMap')}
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
        </>
      )}
    </Box>
  );
}
