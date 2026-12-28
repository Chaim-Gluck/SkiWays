import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PlanChevron } from './PlanSurfaces';

interface Props {
  avoided: boolean;
  closed: boolean;
  canAvoid?: boolean;
  onAvoid: () => void;
  onToggleClosure: () => void;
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

export function PersonalTerrainActions({ avoided, closed, canAvoid = true, onAvoid, onToggleClosure, compact }: Props & { compact?: boolean }) {
  const { t } = useTranslation();
  const closureLabel = t(closed ? 'terrain.clearClosure' : 'terrain.closeToday');
  const avoidLabel = t(avoided ? 'terrain.removeAvoid' : 'terrain.avoid');
  return (
    <>
      <Button type="button" size="small" variant="outlined" color="inherit" onClick={onToggleClosure}
        title={compact ? closureLabel : undefined}>
        {compact ? t(closed ? 'terrain.clearClosureShort' : 'terrain.closeTodayShort') : closureLabel}
      </Button>
      <Button type="button" size="small" variant="outlined" color="inherit" disabled={!canAvoid} onClick={onAvoid}
        title={compact && !avoided ? avoidLabel : undefined}>
        {compact && !avoided ? t('terrain.avoidShort') : avoidLabel}
      </Button>
    </>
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
        <TerrainActionRow><PersonalTerrainActions {...props} /></TerrainActionRow>
      </Box>
    </Box>
  );
}
