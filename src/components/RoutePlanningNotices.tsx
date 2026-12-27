import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { Route } from '../types/domain';
import { bidiName } from '../utils/format';
import { tr } from '../utils/text';

export function RoutePlanningNotices({ route, compact = false }: { route: Route; compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const warnings = route.warnings;
  const closed = warnings.filter(warning => warning.code === 'lift_closed');
  const closing = warnings.filter(warning => warning.code === 'lift_closing_soon');
  const offPiste = warnings.filter(warning => warning.code === 'off_piste');
  const unverifiedConnection = warnings.some(warning => warning.code === 'questionable_edge')
    || route.legs.some(leg => leg.synthetic && !leg.custom);
  const status = route.stats.operatingStatus;
  const usesReportedOpening = !!status?.liveOpeningEdgeIds?.length;

  if (compact) {
    const key = closed.length ? 'app.notes.liftClosed'
      : closing.length ? 'app.notes.liftClosing'
      : offPiste.length ? 'app.notes.offPiste'
      : unverifiedConnection ? 'app.notes.unverifiedConnection'
      : usesReportedOpening ? 'app.notes.reportedOpening' : null;
    return key && (
      <Typography component="span" variant="caption" sx={{ display: 'block', color: closed.length ? 'error.main' : 'warning.main' }}>
        {t(key)}
      </Typography>
    );
  }

  const unknownHours = warnings.filter(warning => warning.code === 'missing_opening_hours');
  const names = [...new Set(unknownHours.flatMap(({ message }) => typeof message.params?.name === 'string'
    ? [bidiName(message.params.name)] : []))];
  const namedLifts = new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language).format(names);
  const checkHours = unknownHours.length === 0 ? null
    : !namedLifts ? t('app.notes.checkLiftHours')
    : t(unknownHours.some(({ message }) => typeof message.params?.name !== 'string')
      ? 'app.notes.checkNamedAndOtherHours' : 'app.notes.checkNamedHours', { names: namedLifts });
  const messages = [...new Set([
    ...[...closed, ...closing, ...offPiste].map(warning => tr(t, warning.message)),
    unverifiedConnection && t('app.notes.verifyConnection'),
    status && (!status.applied || usesReportedOpening) && tr(t, status.notice),
    route.legs.some(leg => leg.kind === 'lift' && leg.isDownload) && t('route.liftDownhill'),
    checkHours,
  ].filter((message): message is string => typeof message === 'string'))];

  if (!messages.length) return null;
  return (
    <Alert severity={closed.length || closing.length ? 'error' : 'warning'} variant="outlined" sx={{ py: 0.25 }}>
      {messages.length === 1 ? messages[0] : (
        <Box component="ul" sx={{ my: 0, ps: 2, '& > li + li': { mt: 0.25 } }}>
          {messages.map(message => <li key={message}>{message}</li>)}
        </Box>
      )}
    </Alert>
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
