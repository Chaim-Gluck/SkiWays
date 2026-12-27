import type { ReactNode } from 'react';
import { List, ListItem, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

export function SettingsRows({ children }: { children: ReactNode }) {
  return (
    <List disablePadding sx={{
      border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden',
      '& > li:not(:last-child)': { borderBottom: 1, borderColor: 'divider' },
    }}>
      {children}
    </List>
  );
}

export function SettingsRow({
  label, detail, icon, end, onClick, disabled, opensDialog, selected, autoFocus,
}: {
  label: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  end?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  opensDialog?: boolean;
  selected?: boolean;
  autoFocus?: boolean;
}) {
  const contents = (
    <>
      {icon && <ListItemIcon sx={{ minWidth: 32, color: 'primary.main' }}>{icon}</ListItemIcon>}
      <ListItemText primary={label} secondary={detail}
        slotProps={{ primary: { variant: 'body2', sx: { fontWeight: 700, overflowWrap: 'anywhere' } },
          secondary: { variant: 'caption', sx: { overflowWrap: 'anywhere' } } }} />
      {end ?? (onClick && selected === undefined && <ChevronRightIcon fontSize="small" aria-hidden sx={{
        flexShrink: 0, color: 'text.secondary', transform: theme => theme.direction === 'rtl' ? 'scaleX(-1)' : undefined,
      }} />)}
    </>
  );
  return onClick ? (
    <ListItem disablePadding>
      <ListItemButton component="button" type="button" selected={selected} aria-pressed={selected}
        aria-haspopup={opensDialog ? 'dialog' : undefined} disabled={disabled} autoFocus={autoFocus}
        onClick={onClick} sx={{ width: '100%', px: 1.25, gap: 0.5, textAlign: 'start', minHeight: 44 }}>
        {contents}
      </ListItemButton>
    </ListItem>
  ) : (
    <ListItem sx={{ px: 1.25, gap: 0.5, minHeight: 44 }}>{contents}</ListItem>
  );
}
