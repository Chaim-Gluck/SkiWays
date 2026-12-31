import { Fragment, useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Route, RouteLabel } from '../types/domain';
import { fmtClock, fmtDistance, fmtDuration } from '../utils/format';
import { liftText } from '../utils/liftText';
import { routeOptionLabels } from '../utils/routeLabels';
import { tr } from '../utils/text';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import BlockIcon from '@mui/icons-material/Block';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { GondolaIcon } from './GondolaIcon';
import { PersonalTerrainActions, TerrainActionRow } from './PersonalTerrainActions';
import { PisteDot } from './PisteColorMix';
import { PlanChevron, PlanFeature, PlanMetrics, PlanRow, PlanRows } from './PlanSurfaces';
import { LiftClosingCue, LiftClosingNotice, type ClosingInfo } from './LiftClosing';
import { RouteObjectivePills } from './RouteObjectivePills';
import { RoutePoints } from './RoutePoints';
import { RouteEstimateNotes, RoutePlanningNotices } from './RoutePlanningNotices';

const ROUTE_COLORS = ['#ff9800', '#3949ab', '#00897b'];
const SLOPE_HEX: Record<string, string> = {
  green: '#2e7d32', blue: '#1565c0', red: '#d32f2f', black: '#222', unknown: '#ff9800', none: '#ff9800',
};

interface Props {
  routes: Route[];
  selectedIndex: number;
  onSelect: (i: number) => void;
  selectedRange: [number, number] | null;
  onStepClick: (routeIndex: number, fromLeg: number, toLeg: number) => void;
  onShowStepOnMap?: () => void;
  onMarkClosed: (key: string, label: string) => void;
  personalTerrain?: {
    avoided: readonly string[];
    closed: readonly string[];
    canAvoid: boolean;
    onAvoid: (key: string) => void;
    onToggleClosure: (key: string, label: string) => void;
  };
  onShowOnMap?: () => void;
  detailOnly?: boolean;
  inlineDetail?: boolean;
  endpoints?: string[];
  onNavigate?: () => void;
  closingInfo?: ClosingInfo;
}

function Endpoints({ names }: { names: string[] }) {
  const { i18n } = useTranslation();
  if (!names.length) return null;
  if (names.length === 1) return <bdi>{names[0]}</bdi>;
  return <><bdi>{names[0]}</bdi>{i18n.dir() === 'rtl' ? ' \u2190 ' : ' \u2192 '}<bdi>{names[1]}</bdi></>;
}

export function RouteComparison({ routes, selectedIndex, expandedIndex, onToggleDetails, expandedDetails, onMap, points, onEditPoints, showTitle = true, closingInfo }: {
  routes: Route[];
  selectedIndex: number;
  expandedIndex: number | null;
  onToggleDetails: (index: number) => void;
  expandedDetails: ReactNode;
  onMap: () => void;
  points?: { start: string; finish: string; stops: number };
  onEditPoints?: () => void;
  showTitle?: boolean;
  closingInfo?: ClosingInfo;
}) {
  const { t } = useTranslation();
  const disclosureId = useId();
  const optionLabels = routeOptionLabels(routes);
  return (
    <Box>
      {showTitle && <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 800 }}>{t('app.routes.compare')}</Typography>}
      {points && onEditPoints && <RoutePoints {...points} onEdit={onEditPoints} />}
      <PlanRows>
        {routes.map((route, index) => {
          const labels = optionLabels[index];
          const closing = closingInfo?.of(route);
          const clock = closing ? null : route.stats.timingMode === 'arrive_by' && route.stats.startTime
            ? t('preview.leave', { time: fmtClock(route.stats.startTime) })
            : route.stats.arriveTime && t('preview.eta', { time: fmtClock(route.stats.arriveTime) });
          const expanded = index === expandedIndex;
          const contentId = `${disclosureId}-option-${index}`;
          return (
            <Fragment key={route.id}>
              <PlanRow pressed={index === selectedIndex} onClick={() => onToggleDetails(index)}
                disclosure={{ expanded, controls: contentId }}
                label={labels.length ? <RouteObjectivePills labels={labels} /> : t('preview.option', { index: index + 1, total: routes.length })}
                detail={<Box component="span" sx={{ display: 'block', mt: 0.375 }}>
                  <Box component="strong" sx={{ color: 'text.primary', whiteSpace: 'nowrap' }}>
                    <bdi>{fmtDuration(route.stats.totalDurationS)}</bdi>
                  </Box>
                  {' \u00b7 '}{[fmtDistance(route.stats.totalDistanceM), liftText(t, route.stats), clock]
                    .filter(Boolean).join(' \u00b7 ')}
                  {closing && closingInfo && !expanded && <LiftClosingCue closing={closing} info={closingInfo} />}
                </Box>}
                trailing={<Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0, color: 'text.secondary' }}>
                  {index === selectedIndex && <Typography component="span" variant="caption">{t('app.routes.selected')}</Typography>}
                  {expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                </Box>} />
              <Box id={contentId} hidden={!expanded} sx={expanded ? { p: 1.25, bgcolor: 'background.paper' } : { border: 'none' }}>
                {expanded && expandedDetails}
              </Box>
            </Fragment>
          );
        })}
      </PlanRows>
      <Button variant="contained" fullWidth onClick={onMap} sx={{ mt: 1, borderRadius: '9px' }}>{t('app.routes.selectedOnMap')}</Button>
    </Box>
  );
}

export function RouteOptions({ routes, selectedIndex, onSelect, selectedRange, onStepClick, onShowStepOnMap, onMarkClosed, personalTerrain,
  onShowOnMap, detailOnly, inlineDetail, endpoints = [], onNavigate, closingInfo }: Props) {
  const optionLabels = routeOptionLabels(routes);
  return (
    <Box>
      {routes.map((r, i) => (!detailOnly || i === selectedIndex) && (
        <RouteCard
          key={r.id}
          route={r}
          labels={optionLabels[i]}
          index={i}
          total={routes.length}
          color={ROUTE_COLORS[i % ROUTE_COLORS.length]}
          selected={i === selectedIndex}
          selectedRange={i === selectedIndex ? selectedRange : null}
          onSelect={() => onSelect(i)}
          onStepClick={onStepClick}
          onShowStepOnMap={i === selectedIndex ? onShowStepOnMap : undefined}
          onMarkClosed={onMarkClosed}
          personalTerrain={personalTerrain}
          onShowOnMap={i === selectedIndex ? onShowOnMap : undefined}
          endpoints={endpoints}
          onNavigate={onNavigate}
          detailOnly={detailOnly}
          inlineDetail={inlineDetail}
          closingInfo={closingInfo}
        />
      ))}
    </Box>
  );
}

function RouteCard({
  route, labels, index, total, color, selected, selectedRange, onSelect, onStepClick, onShowStepOnMap, onMarkClosed,
  onShowOnMap, detailOnly, inlineDetail, endpoints, onNavigate, personalTerrain, closingInfo,
}: {
  route: Route;
  labels: readonly RouteLabel[];
  index: number;
  total: number;
  color: string;
  selected: boolean;
  selectedRange: [number, number] | null;
  onSelect: () => void;
  onStepClick: (routeIndex: number, fromLeg: number, toLeg: number) => void;
  onShowStepOnMap?: () => void;
  onMarkClosed: (key: string, label: string) => void;
  personalTerrain?: Props['personalTerrain'];
  onShowOnMap?: () => void;
  detailOnly?: boolean;
  inlineDetail?: boolean;
  endpoints: string[];
  onNavigate?: () => void;
  closingInfo?: ClosingInfo;
}) {
  const { t } = useTranslation();
  const [stepsOpen, setStepsOpen] = useState<boolean | null>(null);
  const showSteps = stepsOpen ?? selected;
  const stepsId = useId();
  const s = route.stats;
  const colorParts = Object.entries(s.colorBreakdownM).filter(([, m]) => (m ?? 0) > 0);
  const optionLabel = t('preview.option', { index: index + 1, total });
  const duration = fmtDuration(s.totalDurationS);
  const leaveBy = s.timingMode === 'arrive_by' && !!s.startTime;
  const clock = leaveBy ? s.startTime : s.arriveTime;
  const closing = closingInfo?.of(route);

  return (
    <Box sx={{ display: 'grid', gap: 0.875, mb: 1 }}>
      {inlineDetail ? null : detailOnly
        ? <PlanFeature label={t('app.routes.selectedRoute')} title={<bdi>{duration}</bdi>}
          hint={endpoints.length > 0 ? <Endpoints names={endpoints} /> : undefined} />
        : <PlanRows>
          <PlanRow label={<bdi>{duration}</bdi>} detail={optionLabel} pressed={selected} onClick={onSelect}
            leading={<Box aria-hidden sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: color }} />} />
        </PlanRows>}
      {!inlineDetail && <RouteObjectivePills labels={labels} />}
      {!inlineDetail && <PlanMetrics readings={[
        [t('app.routes.distance'), fmtDistance(s.totalDistanceM)],
        [t('app.routes.liftUse'), liftText(t, s)],
        ...(clock ? [[t(leaveBy ? 'route.leaveBy' : 'app.routes.eta'), fmtClock(clock)] as const] : []),
      ]} />}

      {colorParts.length > 0 && (
        <Box sx={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden' }}>
          {colorParts.map(([c, m]) => (
            <Box key={c} sx={{ flex: m ?? 0, bgcolor: SLOPE_HEX[c] ?? '#ff9800' }} title={`${t(`color.${c}`)}: ${fmtDistance(m ?? 0)}`} />
          ))}
        </Box>
      )}

      {closing && closingInfo && <LiftClosingNotice closing={closing} info={closingInfo} />}
      <RoutePlanningNotices route={route} hoursKnown={closingInfo?.known} />

      {!detailOnly && (
        <Button size="small" aria-expanded={showSteps} aria-controls={showSteps ? stepsId : undefined}
          endIcon={showSteps ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          onClick={() => setStepsOpen(!showSteps)}>
          {showSteps ? t('route.hideSteps') : t('route.showSteps', { count: route.steps.length })}
        </Button>
      )}

      {showSteps && (
        <Box id={stepsId}>
        <PlanRows>
          {route.steps.map((step, i) => {
            const active = !!selectedRange && selectedRange[0] === step.fromLeg && selectedRange[1] === step.toLeg;
            const closure = step.closureKey && step.closureLabel ? { key: step.closureKey, name: tr(t, step.closureLabel) } : null;
            const actionsId = `${stepsId}-actions-${i}`;
            const disclosure = (closure && personalTerrain) || onShowStepOnMap ? { expanded: active, controls: actionsId } : undefined;
            const unverifiedConnection = step.synthetic && route.legs.slice(step.fromLeg, step.toLeg + 1)
              .some(leg => leg.synthetic && !leg.custom);
            const icon = (
              <Box component="span" aria-hidden sx={{ minWidth: 20, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                {step.kind === 'piste' ? <PisteDot color={step.color === 'unknown' ? undefined : step.color} />
                  : step.kind === 'lift' ? <><GondolaIcon fontSize="small" />{step.isDownload && <ArrowDownwardIcon sx={{ fontSize: 14 }} />}</>
                  : <SwapHorizIcon fontSize="small" />}
              </Box>
            );
            return (
              <Box key={i}>
                <PlanRow leading={icon} label={<>
                    {tr(t, step.label)}
                    {unverifiedConnection && <WarningAmberIcon titleAccess={t('app.notes.unverifiedConnection')}
                      sx={{ fontSize: 14, color: 'warning.main', verticalAlign: 'text-bottom', marginInlineStart: 0.5 }} />}
                  </>} pressed={active} disclosure={disclosure}
                  trailing={<PlanChevron direction={disclosure ? active ? 'up' : 'down' : 'forward'} />}
                  onClick={() => onStepClick(index, step.fromLeg, step.toLeg)}
                  detail={[
                    fmtDistance(step.distanceM), fmtDuration(step.durationS),
                    ...(step.custom ? [t('app.notes.customConnection')] : []),
                  ].join(' \u00b7 ')}
                  tools={
                    closure && !personalTerrain ? (
                      <IconButton size="small" aria-label={t('route.markClosed', { name: closure.name })}
                        title={t('route.markClosed', { name: closure.name })} sx={{ mx: 0.5, flexShrink: 0 }}
                        onClick={() => onMarkClosed(closure.key, closure.name)}>
                        <BlockIcon fontSize="small" />
                      </IconButton>
                    ) : undefined
                  }
                />
                {disclosure && (
                  <Box id={actionsId} hidden={!active} sx={{ mx: 1.25, py: 0.75 }}>
                    {active && <TerrainActionRow compact>
                      {closure && personalTerrain && <PersonalTerrainActions compact
                        avoided={personalTerrain.avoided.includes(closure.key)}
                        closed={personalTerrain.closed.includes(closure.key)}
                        canAvoid={personalTerrain.canAvoid}
                        onAvoid={() => personalTerrain.onAvoid(closure.key)}
                        onToggleClosure={() => personalTerrain.onToggleClosure(closure.key, closure.name)}
                      />}
                      {onShowStepOnMap && <Button type="button" size="small" variant="outlined" color="inherit" onClick={onShowStepOnMap}>
                        {t('route.showStepOnMap')}
                      </Button>}
                    </TerrainActionRow>}
                  </Box>
                )}
              </Box>
            );
          })}
        </PlanRows>
        </Box>
      )}
      {onNavigate && <Button variant="contained" fullWidth onClick={onNavigate} sx={{ borderRadius: '9px' }}>{t('app.routes.navigate')}</Button>}
      {onShowOnMap && <Box><Button size="small" onClick={onShowOnMap}>{t('common.showOnMap')}</Button></Box>}
      <Box component="details" sx={{ px: 1, py: 0.75, border: 1, borderColor: 'divider', borderRadius: '10px' }}>
        <Typography component="summary" variant="body2" sx={{ cursor: 'pointer', fontWeight: 750 }}>{t('app.routes.moreMetrics')}</Typography>
        <Typography variant="body2">{t('route.descent', { distance: fmtDistance(s.descentM) })}</Typography>
        <Typography variant="body2">{t('route.longestRun', { distance: fmtDistance(s.longestDownhillStreakM) })}</Typography>
        {s.startTime && <Typography variant="body2">{t('route.departAt')} {fmtClock(s.startTime)}</Typography>}
        {s.arriveTime && <Typography variant="body2">{t('route.arriveAt')} {fmtClock(s.arriveTime)}</Typography>}
        <RouteEstimateNotes route={route} />
      </Box>
    </Box>
  );
}
