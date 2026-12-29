import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Button, ButtonBase, Checkbox, Collapse, Switch, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { PisteColor } from '../types/domain';

const SLOPE_HEX: Record<PisteColor, string> = {
  green: '#2e7d32', blue: '#1565c0', red: '#d32f2f', black: '#222', unknown: '#ff9800',
};

export function FilterColorDot({ color, size = 9 }: { color: PisteColor; size?: number }) {
  return <Box component="span" aria-hidden sx={{
    width: size, height: size, borderRadius: '50%', bgcolor: SLOPE_HEX[color], border: '1px solid',
    borderColor: 'text.secondary', flexShrink: 0,
  }} />;
}

export function FilterValue({ children }: { children: ReactNode }) {
  return <Typography component="span" variant="caption" color="text.secondary"
    sx={{ maxWidth: '45%', textAlign: 'end', fontWeight: 700, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>
    {children}
  </Typography>;
}

export function FilterDisclosure({ label, open, onToggle, id, children, compact }: {
  label: string; open: boolean; onToggle: () => void; id: string; children: ReactNode; compact?: boolean;
}) {
  const { i18n } = useTranslation();
  return (
    <Box>
      {compact ? (
        <ButtonBase disableRipple type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}
          sx={{ minHeight: 24, gap: 0.5, fontSize: '0.75rem', fontWeight: 690, lineHeight: 1.45, color: 'text.secondary',
            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}>
          <Box component="span" aria-hidden sx={{ fontSize: '0.625rem' }}>
            {open ? '\u25bc' : i18n.dir() === 'rtl' ? '\u25c0' : '\u25b6'}
          </Box>
          {label}
        </ButtonBase>
      ) : <Button variant="text" color="inherit" size="small" aria-expanded={open} aria-controls={id} onClick={onToggle}
        endIcon={<ExpandMoreIcon sx={{ transform: open ? 'rotate(180deg)' : undefined }} />}
        sx={{ minHeight: 40, px: 0.5, fontWeight: 700, justifyContent: 'flex-start', textAlign: 'start' }}>
        {label}
      </Button>}
      <Collapse id={id} in={open}>{children}</Collapse>
    </Box>
  );
}

export function FilterToggleRow({ label, leading, checked, onChange, toggle = false }: {
  label: string; leading?: ReactNode; checked: boolean; onChange: (checked: boolean) => void; toggle?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Box component="label" sx={{
      display: 'flex', alignItems: 'center', gap: 1, minHeight: 44, px: 1.25, cursor: 'pointer',
      '&:hover': { bgcolor: 'action.hover' },
      '&:has(:focus-visible)': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
    }}>
      {leading}
      <Typography component="span" variant="body2" sx={{ flex: 1, minWidth: 0, py: 0.75, fontWeight: 700, overflowWrap: 'anywhere' }}>
        {label}
      </Typography>
      {toggle && <Box aria-hidden sx={{ typography: 'caption', color: 'text.secondary' }}>{t(checked ? 'common.on' : 'common.off', {
        defaultValue: checked ? 'On' : 'Off',
      })}</Box>}
      {toggle ? <Switch size="small" checked={checked} slotProps={{ input: { role: 'switch' } }} onChange={(_, value) => onChange(value)} />
        : <Checkbox size="small" checked={checked} onChange={(_, value) => onChange(value)} />}
    </Box>
  );
}
