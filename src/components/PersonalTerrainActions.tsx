import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import UndoIcon from '@mui/icons-material/Undo';
import { ClosureSign } from './ClosureSign';
import { PlanChevron, PlanRow, PlanRows, PlanRowValue } from './PlanSurfaces';

interface Props {
  avoided: boolean;
  closed: boolean;
  canAvoid?: boolean;
  onAvoid: () => void;
  onToggleClosure: () => void;
  /** The tapped stretch, where closing only that makes sense. */
  part?: { closed: boolean; length: string; onToggle: () => void };
  /** Present when the resort reports some of this piste closed. */
  opening?: TerrainOpening;
}

export interface TerrainOpening {
  tappedShut: boolean;
  tappedOpen: boolean;
  wholeOpen: boolean;
  /** Undefined when the tapped part is all there is to open. */
  partOpen?: boolean;
  onToggle: (which: 'part' | 'whole') => void;
}

export function TerrainActionRow({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return (
    <Box sx={{
      display: 'flex', flexWrap: compact ? 'nowrap' : 'wrap', gap: 0.75,
      '& > button': {
        minHeight: 40, maxWidth: '100%', px: 1, lineHeight: 1.3, borderRadius: '9px', borderColor: 'divider',
        ...(compact && { minWidth: 44, overflowWrap: 'anywhere' }),
      },
    }}>
      {children}
    </Box>
  );
}

/** The short pair of buttons beside a route step. */
export function PersonalTerrainActions({ avoided, closed, canAvoid = true, onAvoid, onToggleClosure }: Omit<Props, 'part' | 'opening'> & { compact: true }) {
  const { t } = useTranslation();
  return (
    <>
      <Button type="button" size="small" variant="outlined" color="inherit" onClick={onToggleClosure}
        title={t(closed ? 'terrain.clearClosure' : 'terrain.closeToday')}>
        {t(closed ? 'terrain.clearClosureShort' : 'terrain.closeTodayShort')}
      </Button>
      <Button type="button" size="small" variant="outlined" color="inherit" disabled={!canAvoid} onClick={onAvoid}
        title={avoided ? undefined : t('terrain.avoid')}>
        {t(avoided ? 'terrain.removeAvoid' : 'terrain.avoidShort')}
      </Button>
    </>
  );
}

function TerrainActionList({ avoided, closed, canAvoid = true, onAvoid, onToggleClosure, part, opening }: Props) {
  const { t } = useTranslation();
  const mineClosed = closed || !!part?.closed;
  const open = mineClosed ? undefined : opening;
  // Already shut by the resort, or marked open: there is nothing for the skier to close here.
  const canClose = mineClosed || !open?.tappedShut;
  const undo = <UndoIcon aria-hidden sx={{ fontSize: 18, color: 'text.secondary' }} />;
  const row = (label: string, leading: ReactNode, onClick: () => void, length?: string, disabled?: boolean) => (
    <PlanRow compact key={label} label={t(label)} leading={leading} onClick={onClick} disabled={disabled}
      trailing={length ? <PlanRowValue><bdi>{length}</bdi></PlanRowValue> : false} />
  );
  return (
    <PlanRows>
      {open && !open.wholeOpen && open.partOpen !== undefined && row(open.partOpen ? 'terrain.clearOpen' : 'terrain.openPart',
        open.partOpen ? undo : <ClosureSign opened />, () => open.onToggle('part'), open.partOpen ? undefined : part?.length)}
      {open && row(open.wholeOpen ? 'terrain.clearOpen' : open.partOpen === undefined && open.tappedShut ? 'terrain.openToday' : 'terrain.openWhole',
        open.wholeOpen ? undo : <ClosureSign opened />, () => open.onToggle('whole'))}
      {part && canClose && row(closed ? 'terrain.onlyPart' : part.closed ? 'terrain.clearPart' : 'terrain.closePart',
        part.closed && !closed ? undo : <ClosureSign />, part.onToggle, part.length)}
      {canClose && row(closed ? 'terrain.clearClosure' : part ? 'terrain.closeWhole' : 'terrain.closeToday',
        closed ? undo : <ClosureSign />, onToggleClosure)}
      {row(avoided ? 'terrain.removeAvoid' : 'terrain.avoid', avoided ? undo : <AltRouteIcon aria-hidden sx={{ fontSize: 18, color: 'text.secondary' }} />,
        onAvoid, undefined, !canAvoid)}
    </PlanRows>
  );
}

export function PersonalTerrainActionsDisclosure(props: Props) {
  const { t } = useTranslation();
  return (
    <Box component="details" sx={{
      borderTop: 1, borderColor: 'divider',
      '&[open] > summary .personal-terrain-chevron': { transform: 'rotate(180deg)' },
    }}>
      <Box component="summary" sx={{
        minHeight: 40, py: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 1, cursor: 'pointer', listStyle: 'none', color: 'text.secondary', borderRadius: '6px',
        '&::-webkit-details-marker': { display: 'none' },
        '&:hover': { color: 'text.primary' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
      }}>
        <Typography component="span" variant="caption" sx={{ fontWeight: 600 }}>{t('terrain.actions')}</Typography>
        <PlanChevron className="personal-terrain-chevron" />
      </Box>
      <Box sx={{ pb: 0.75 }}>
        <TerrainActionList {...props} />
        {props.opening && !props.opening.wholeOpen && !props.closed && !props.part?.closed && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>{t('terrain.openHint')}</Typography>
        )}
      </Box>
    </Box>
  );
}
