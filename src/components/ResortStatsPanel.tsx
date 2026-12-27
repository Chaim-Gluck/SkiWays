import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import ButtonBase from '@mui/material/ButtonBase';
import Paper from '@mui/material/Paper';
import FilterHdrIcon from '@mui/icons-material/FilterHdr';
import HeightIcon from '@mui/icons-material/Height';
import StraightenIcon from '@mui/icons-material/Straighten';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { GondolaIcon } from './GondolaIcon';
import { bidiName, fmtDistance } from '../utils/format';
import { resortStats, type ElevationEndpoint } from '../utils/resortStats';
import type { ResortGraph } from '../types/domain';

/** Kept in step with MapView's SLOPE_COLOR_EXPR. Local on purpose: this is presentation only. */
const SLOPE_HEX: Record<string, string> = {
  green: '#2e7d32', blue: '#1565c0', red: '#d32f2f', black: '#111111', unknown: '#ff9800',
};

interface Props {
  graph: ResortGraph;
  /** Named points (lift stations, run tops/bottoms) the pickers offer. */
  pointCount: number;
  onLocate?: (point: ElevationEndpoint, end: 'highest' | 'lowest') => void;
}

function StatTile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <Box sx={{ p: 0.875, borderRadius: '8px', bgcolor: 'var(--panel2)', minWidth: 0, textAlign: 'center',
      '& .MuiSvgIcon-root': { fontSize: 18, color: 'primary.main' } }}>
      {icon}
      <Typography variant="body2" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>{label}</Typography>
    </Box>
  );
}

function Breakdown({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Accordion disableGutters elevation={0} sx={{ bgcolor: 'transparent', borderBottom: 1, borderColor: 'divider',
      '&:before': { display: 'none' }, '& .MuiAccordionSummary-root.Mui-expanded': { color: 'primary.main' } }}>
      <AccordionSummary id={`${id}-heading`} aria-controls={`${id}-body`} expandIcon={<ExpandMoreIcon fontSize="small" />} sx={{ minHeight: 38, px: 0 }}>
        <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>{title}</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0.25, pt: 0 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

function StatsTable({ columns, rows }: { columns: string[]; rows: { id: string; cells: ReactNode[] }[] }) {
  return (
    <Box component="table" sx={{
      width: '100%', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums', fontSize: '0.8125rem',
      '& th, & td': { py: 0.5, px: 0.375, textAlign: 'start' },
      '& th:not(:first-of-type), & td': { textAlign: 'end', whiteSpace: 'nowrap' },
      '& thead th': { color: 'text.secondary', fontSize: '0.75rem' },
      '& tbody th': { fontWeight: 500, overflowWrap: 'anywhere' },
    }}>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{rows.map(({ id, cells }) => (
        <tr key={id}><th scope="row">{cells[0]}</th>{cells.slice(1).map((cell, index) => <td key={columns[index + 1]}>{cell}</td>)}</tr>
      ))}</tbody>
    </Box>
  );
}

export function ResortStatsPanel({ graph, pointCount, onLocate }: Props) {
  const { t, i18n } = useTranslation();
  const s = useMemo(() => resortStats(graph), [graph]);
  const format = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const elevation = (value: number) => t('units.m', { value: format.format(value) });
  const endpoint = (point: ElevationEndpoint, end: 'highest' | 'lowest') => {
    const label = t(`app.resort.${end}`);
    const place = point.name && (point.kind
      ? t(`app.resort.endpoint.${point.kind}`, { name: bidiName(point.name) }) : bidiName(point.name));
    const content = <>
      <Box component="span" aria-hidden sx={{ width: 8, height: 8, mt: 0.5, borderRadius: '50%', bgcolor: 'primary.main' }} />
      <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
        <Typography component="strong" variant="body2" sx={{ display: 'block', fontWeight: 800 }}><bdi>{elevation(point.meters)}</bdi></Typography>
        {(place || onLocate) && <Typography component="span" variant="caption" sx={{
          display: 'block', lineHeight: 1.3, ...(onLocate && { color: 'primary.main', textDecoration: 'underline', textUnderlineOffset: '2px' }),
        }}>
          {place || t('common.showOnMap')}{onLocate && <PlaceOutlinedIcon sx={{ fontSize: 12, verticalAlign: 'text-bottom', marginInlineStart: 0.25 }} />}
        </Typography>}
        {point.offPiste && <Typography component="span" variant="caption" color="warning.main" sx={{ display: 'block' }}>{t('app.resort.offPiste')}</Typography>}
      </Box>
    </>;
    const sx = {
      position: 'relative',
      display: 'grid', gridTemplateColumns: '10px minmax(0, 1fr)', alignItems: 'start', gap: 0.5, width: '100%',
      minHeight: 44, border: 1, borderColor: 'divider', borderRadius: '7px', p: 0.625, bgcolor: 'var(--panel2)', textAlign: 'start',
    } as const;
    return onLocate
      ? <ButtonBase onClick={() => onLocate(point, end)} aria-label={t('app.resort.locateElevation', { endpoint: label })}
        sx={{ ...sx, '&:hover': { bgcolor: 'background.paper' }, '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' } }}>
        {content}
      </ButtonBase>
      : <Box sx={sx}>{content}</Box>;
  };

  return (
    <Box className="panel">
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0.75, mb: 1 }}>
        <StatTile icon={<StraightenIcon />} label={t('app.resort.mappedPistes')} value={fmtDistance(s.pisteM)} />
        <StatTile icon={<FilterHdrIcon />} label={t('app.resort.mappedRuns')} value={format.format(s.runCount)} />
        <StatTile icon={<GondolaIcon />} label={t('app.resort.mappedLifts')} value={format.format(s.liftCount)} />
      </Box>
      <Paper sx={{ p: 1.25, mb: 0.875, borderRadius: '9px', bgcolor: 'var(--panel2)' }}>
        <Typography component="h4" variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 0.625, fontWeight: 750 }}>
          <HeightIcon sx={{ fontSize: 17, color: 'primary.main' }} />{t('app.resort.elevationHeading')}
        </Typography>
        {s.lowest && s.highest ? (
          <>
            <Box sx={{ position: 'relative', isolation: 'isolate', overflow: 'hidden', display: 'grid', my: 1,
              gridTemplateColumns: 'minmax(68px, .8fr) minmax(0, 1.3fr)', alignItems: 'center', gap: 0.75,
              borderRadius: '9px', bgcolor: 'background.paper' }}>
              <Box component="svg" aria-hidden viewBox="0 0 300 130" preserveAspectRatio="none"
                sx={{ position: 'absolute', inset: 0, zIndex: -1, width: '100%', height: '100%', color: 'primary.main',
                  transform: theme => theme.direction === 'rtl' ? 'scaleX(-1)' : undefined }}>
                <path d="M0 96 63 23 104 77 166 11 226 76 255 48 300 93V130H0Z" fill="currentColor" opacity=".10" />
                <path d="M0 114 63 62 105 92 166 51 214 102 253 79 300 113V130H0Z" fill="currentColor" opacity=".09" />
              </Box>
              <Box sx={{ minWidth: 0, display: 'grid', justifyItems: 'center', gap: 0.25, px: 0.5, textAlign: 'center' }}>
                <HeightIcon sx={{ fontSize: 23, color: 'primary.main' }} />
                <Typography component="strong" sx={{ fontSize: 'clamp(1rem, 4vw, 1.4rem)', lineHeight: 1.1, fontWeight: 850 }}>
                  <bdi>{elevation(s.highEle - s.lowEle)}</bdi>
                </Typography>
                <Typography variant="caption" color="text.secondary">{t('app.resort.verticalRange')}</Typography>
              </Box>
              <Box sx={{ position: 'relative', display: 'grid', gap: 0.875, my: 0.875, marginInlineEnd: 0.75,
                '&::before': { content: '""', position: 'absolute', insetBlock: 14, insetInlineStart: 9,
                  borderInlineStart: '2px dashed', borderColor: 'divider' } }}>
                {endpoint(s.highest, 'highest')}
                {endpoint(s.lowest, 'lowest')}
              </Box>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{t('app.resort.elevationScope')}</Typography>
          </>
        ) : <Typography variant="body2" color="text.secondary">{t('app.resort.noElevation')}</Typography>}
      </Paper>
      <Breakdown id="stats-piste" title={t('app.resort.pisteBreakdown')}>
        <StatsTable columns={[t('iconicDetails.difficulty'), t('closed.groupRuns'), t('iconicDetails.distance')]}
          rows={s.pisteByColor.map(({ color, meters, runs }) => ({
            id: color, cells: [
              <Box key="color" component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box component="span" aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', flexShrink: 0,
                  bgcolor: SLOPE_HEX[color] ?? SLOPE_HEX.unknown, border: '1px solid', borderColor: 'text.secondary' }} />
                {t(`color.${color}`)}
              </Box>,
              format.format(runs),
              <bdi key="distance">{fmtDistance(meters)}</bdi>,
            ],
          }))} />
      </Breakdown>
      <Breakdown id="stats-lift" title={t('app.resort.liftBreakdown')}>
        <StatsTable columns={[
          t('app.resort.statsLiftType', { defaultValue: 'Lift type' }),
          t('app.resort.statsCount', { defaultValue: 'Count' }),
        ]} rows={s.liftsByType.map(({ type, count }) => ({
          id: type, cells: [t(`liftType.${type}`), format.format(count)],
        }))} />
      </Breakdown>
      <Breakdown id="stats-data" title={t('app.resort.mapData')}>
        {s.offPisteM > 0 && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 0.75 }}>
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('app.resort.offPiste')}</Typography>
              <Typography variant="caption" color="text.secondary">
                {t('app.resort.statsOffPisteExcluded', { defaultValue: 'Not included in the piste total' })}
              </Typography>
            </Box>
            <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>{fmtDistance(s.offPisteM)}</Typography>
          </Box>
        )}
        <Typography variant="body2" color="text.secondary">
          {t('app.graphStats', { nodes: s.nodeCount, edges: s.edgeCount, points: pointCount })}
        </Typography>
      </Breakdown>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{t('app.resort.statsSource')}</Typography>
    </Box>
  );
}
