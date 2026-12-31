import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import type { Route } from '../types/domain';
import { bidiName } from '../utils/format';
import { tr } from '../utils/text';

function safetyCueKeys(route: Route) {
  const has = (code: Route['warnings'][number]['code']) => route.warnings.some(warning => warning.code === code);
  return [
    has('lift_closed') && 'app.notes.liftClosed',
    has('lift_closing_soon') && 'app.notes.liftClosing',
    has('off_piste') && 'app.notes.offPiste',
    !!route.stats.operatingStatus?.liveOpeningEdgeIds?.length && 'app.notes.reportedOpening',
  ].filter((key): key is string => typeof key === 'string');
}

export function RouteSafetyCue({ route }: { route: Route }) {
  const { t, i18n } = useTranslation();
  const keys = safetyCueKeys(route);
  if (!keys.length) return null;
  return (
    <Box sx={{ display: 'flex', alignItems: 'start', gap: 0.5, mt: 0.75 }}>
      <WarningAmberIcon aria-hidden sx={{ fontSize: 16, flexShrink: 0, color: 'warning.main' }} />
      <Typography variant="caption" sx={{ color: 'text.primary' }}>
        {new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language).format(keys.map(key => t(key)))}
      </Typography>
    </Box>
  );
}

/** `hoursKnown`: lifts whose hours today's report gives, so nobody is sent to look them up. */
export function RoutePlanningNotices({ route, hoursKnown }: { route: Route; hoursKnown?: (edgeId: string) => boolean }) {
  const { t, i18n } = useTranslation();
  const warnings = route.warnings;
  const closed = warnings.filter(warning => warning.code === 'lift_closed');
  const closing = warnings.filter(warning => warning.code === 'lift_closing_soon');
  const offPiste = warnings.filter(warning => warning.code === 'off_piste');
  const markedOpen = warnings.filter(warning => warning.code === 'marked_open');
  const unverifiedConnection = warnings.some(warning => warning.code === 'questionable_edge')
    || route.legs.some(leg => leg.synthetic && !leg.custom);
  const status = route.stats.operatingStatus;
  const usesReportedOpening = !!status?.liveOpeningEdgeIds?.length;

  const someKnown = !!hoursKnown && route.legs.some(leg => leg.kind === 'lift' && hoursKnown(leg.edgeId));
  const unknownHours = (someKnown ? route.legs.flatMap(leg => hoursKnown(leg.edgeId) ? [] : leg.warnings) : warnings)
    .filter(warning => warning.code === 'missing_opening_hours');
  const names = [...new Set(unknownHours.flatMap(({ message }) => typeof message.params?.name === 'string'
    ? [bidiName(message.params.name)] : []))];
  const namedLifts = new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language).format(names);
  const checkHours = unknownHours.length === 0 ? null
    : !namedLifts ? t('app.notes.checkLiftHours')
    : t(unknownHours.some(({ message }) => typeof message.params?.name !== 'string')
      ? 'app.notes.checkNamedAndOtherHours' : 'app.notes.checkNamedHours', { names: namedLifts });
  const messages = [...new Set([
    ...[...closed, ...closing, ...markedOpen, ...offPiste].map(warning => tr(t, warning.message)),
    unverifiedConnection && t('app.notes.verifyConnection'),
    status && (!status.applied || usesReportedOpening) && tr(t, status.notice),
    route.legs.some(leg => leg.kind === 'lift' && leg.isDownload) && t('route.liftDownhill'),
    checkHours,
  ].filter((message): message is string => typeof message === 'string'))];

  if (!messages.length) return null;
  const summaryKeys = safetyCueKeys(route);
  if (markedOpen.length) summaryKeys.push('app.notes.markedOpen');
  if (unverifiedConnection) summaryKeys.push('app.notes.unverifiedConnection');
  const summary = summaryKeys.length
    ? new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language).format(summaryKeys.map(key => t(key)))
    : t('app.notes.title');

  return <RouteWarningDisclosure summary={summary} messages={messages} severe={closed.length > 0} />;
}

export function RouteWarningDisclosure({ summary, messages, severe = false }: {
  summary: string;
  messages: readonly string[];
  severe?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Box component="details" sx={{
      border: 1, borderColor: 'divider', borderRadius: '9px',
      '&[open] > summary .route-warning-chevron': { transform: 'rotate(180deg)' },
      '&:not([open]) > summary .route-warning-less, &[open] > summary .route-warning-more': { display: 'none' },
    }}>
      <Box component="summary" sx={{
        minHeight: 44, px: 1, py: 0.5, display: 'flex', alignItems: 'center', gap: 0.75, cursor: 'pointer',
        listStyle: 'none', '&::-webkit-details-marker': { display: 'none' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2, borderRadius: 'inherit' },
      }}>
        <WarningAmberIcon aria-hidden sx={{ fontSize: 16, flexShrink: 0, color: severe ? 'error.main' : 'warning.main' }} />
        <Typography component="span" variant="caption" sx={{ flex: 1, fontWeight: 650 }}>{summary}</Typography>
        <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
          <span className="route-warning-more">{t('app.notes.seeMore')}</span>
          <span className="route-warning-less">{t('app.notes.seeLess')}</span>
        </Typography>
        <ExpandMoreIcon aria-hidden className="route-warning-chevron" sx={{ fontSize: 16, color: 'text.secondary', flexShrink: 0 }} />
      </Box>
      <Box component="ul" sx={{
        m: 0, pt: 0.5, pb: 1, ps: 3, pe: 1.25, fontSize: '0.8125rem', lineHeight: 1.45,
        color: 'text.secondary', '& > li + li': { mt: 0.5 },
      }}>
        {messages.map(message => <li key={message}>{message}</li>)}
      </Box>
    </Box>
  );
}

export function RouteEstimateNotes({ route }: { route: Route }) {
  const { t } = useTranslation();
  const warnings = route.warnings;
  const messages = [...new Set([
    warnings.some(warning => warning.code === 'using_default_wait') && t('app.notes.defaultWait'),
    warnings.some(warning => warning.code === 'using_default_speed') && t('app.notes.defaultSpeed'),
    route.legs.some(leg => leg.custom) && t('route.usesCustom'),
    ...warnings.filter(warning => warning.code === 'above_preferred_color').map(warning => tr(t, warning.message)),
  ].filter((message): message is string => typeof message === 'string'))];
  return (
    <>{messages.map(message => <Typography key={message} variant="body2" color="text.secondary">{message}</Typography>)}</>
  );
}
