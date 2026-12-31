import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import Typography from '@mui/material/Typography';
import ScheduleIcon from '@mui/icons-material/Schedule';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import type { RouteClosing } from '../routing/liftClosing';
import { bidiName, fmtClockIn, fmtMinuteOfDay } from '../utils/format';
import { PlanChevron, PlanDialog } from './PlanSurfaces';

/** What the route screens need to know about today's lift hours. */
export interface ClosingInfo {
  timeZone: string;
  now: number;
  of: (route: Parameters<typeof import('../routing/liftClosing').routeClosing>[0]) => RouteClosing | null;
  known: (edgeId: string) => boolean;
}

const TONES = {
  dark: { soon: ['#3a2e14', '#8a6a1f', '#ffd166'], late: ['#431d22', '#a3434b', '#ffb3b3'] },
  light: { soon: ['#fff4d6', '#dcb04a', '#7a4f00'], late: ['#fdecec', '#e0a0a0', '#a32020'] },
} as const;

function useClosesText() {
  const { t } = useTranslation();
  return ({ stop }: RouteClosing, { timeZone, now }: Pick<ClosingInfo, 'timeZone' | 'now'>) => {
    const past = stop.closesAt <= now;
    const time = fmtClockIn(stop.closesAt, timeZone);
    return stop.name ? t(past ? 'closing.closed' : 'closing.closes', { name: bidiName(stop.name), time })
      : t(past ? 'closing.unnamedClosed' : 'closing.unnamedCloses', { time });
  };
}

/** The lifts that would be missed, in the order the route takes them. */
function MissedLifts({ closing, info }: { closing: RouteClosing; info: ClosingInfo }) {
  const { t } = useTranslation();
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 0.75 }}>
      {closing.missed.map(({ stop, reachesAt }) => {
        const closes = fmtClockIn(stop.closesAt, info.timeZone);
        return (
          <Box component="li" key={stop.leg}>
            <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.35 }}>{stop.name ? <bdi>{stop.name}</bdi> : t('closing.unnamed')}</Typography>
            <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', lineHeight: 1.4 }}>
              {(stop.closesAt <= info.now
                ? [t('closing.aheadClosed', { time: closes }), t('closing.opensAt', { time: fmtMinuteOfDay(stop.openMin) })]
                : [t('closing.closesAt', { time: closes }), t('closing.reachesAt', { time: fmtClockIn(reachesAt, info.timeZone) })]).join(' \u00b7 ')}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}

/** Two lines in both states, so the card keeps one height until the list of missed lifts is opened. */
export function LiftClosingNotice({ closing, info }: { closing: RouteClosing; info: ClosingInfo }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const closesText = useClosesText();
  const late = closing.state === 'late';
  const more = closing.missed.length - 1;
  const Icon = late ? WarningAmberIcon : ScheduleIcon;
  const row = { display: 'flex', alignItems: 'flex-start', gap: 1, px: 1.25, py: 1, width: '100%', textAlign: 'start' } as const;
  const lines = <>
    <Icon aria-hidden className="closing-title" sx={{ fontSize: 18, flexShrink: 0, mt: '1px' }} />
    <Box component="span" sx={{ minWidth: 0, flex: 1 }}>
      <Typography component="span" className="closing-title" variant="body2" sx={{ display: 'block', fontWeight: 800, lineHeight: 1.35 }}>
        {late ? t('closing.tooLate') : t('closing.leaveBy', { time: fmtClockIn(closing.leaveBy, info.timeZone) })}
      </Typography>
      <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.primary', lineHeight: 1.4 }}>
        {more > 0 ? `${closesText(closing, info).replace(/\.$/, '')} \u00b7 ${t('closing.more', { count: more })}` : closesText(closing, info)}
      </Typography>
    </Box>
  </>;
  return (
    <Box role="status" sx={theme => {
      const [bgcolor, borderColor, title] = TONES[theme.palette.mode][closing.state];
      return { border: 1, borderRadius: '9px', overflow: 'hidden', bgcolor, borderColor, '& .closing-title': { color: title } };
    }}>
      {more > 0 ? <>
        <ButtonBase onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={listId}
          sx={{ ...row, '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }}>
          {lines}
          <Box component="span" sx={{ alignSelf: 'center', display: 'inline-flex', '& svg': { fontSize: 20, color: 'text.primary' } }}>
            <PlanChevron direction={open ? 'up' : 'down'} />
          </Box>
        </ButtonBase>
        <Collapse in={open} id={listId}>
          <Box sx={{ mx: 1.25, py: 1, borderTop: 1, borderColor: 'divider', maxHeight: 190, overflowY: 'auto' }}>
            <MissedLifts closing={closing} info={info} />
          </Box>
        </Collapse>
      </> : <Box sx={row}>{lines}</Box>}
    </Box>
  );
}

/** The same warning in a list of options. */
export function LiftClosingCue({ closing, info }: { closing: RouteClosing; info: ClosingInfo }) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={theme => ({ display: 'block', mt: 0.25, fontWeight: 700, color: TONES[theme.palette.mode][closing.state][2] })}>
      {closing.state === 'late' ? t('closing.tooLate') : t('closing.leaveBy', { time: fmtClockIn(closing.leaveBy, info.timeZone) })}
    </Box>
  );
}

/** It is the skier's call: they may know the lift runs late, or only want to look. */
export function LateStartDialog({ closing, info, centerOnMap, onClose, onNavigate }: {
  closing: RouteClosing | null; info: ClosingInfo; centerOnMap: boolean; onClose: () => void; onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const closesText = useClosesText();
  return (
    <PlanDialog open={!!closing} onClose={onClose} id="late-start-title" descriptionId="late-start-text"
      title={t('closing.tooLate')} centerOnMap={centerOnMap}>
      <DialogContent dividers>
        {closing && (closing.missed.length > 1 ? <>
          <Typography id="late-start-text" variant="body2" sx={{ mb: 1.25 }}>{t('closing.misses', { count: closing.missed.length })}</Typography>
          <MissedLifts closing={closing} info={info} />
        </> : <Typography id="late-start-text" variant="body2">
          {closesText(closing, info)}
          {closing.stop.closesAt > info.now && ` ${t('closing.reaches', { time: fmtClockIn(closing.missed[0].reachesAt, info.timeZone) })}`}
        </Typography>)}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="contained" onClick={onNavigate}>{t('closing.navigateAnyway')}</Button>
      </DialogActions>
    </PlanDialog>
  );
}
