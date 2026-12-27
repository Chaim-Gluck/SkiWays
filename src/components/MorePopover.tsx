import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, IconButton, MenuItem, MenuList, Popover, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import { optionBTypography } from '../themeStyles';
import { PanelBackButton, PlanRowValue, type PanelBackAction } from './PlanSurfaces';

export interface MoreChoice {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  value?: ReactNode;
  choice?: 'checkbox' | 'radio';
  checked?: boolean;
  opens?: 'menu' | 'dialog';
  onClick: () => void;
}

export function MorePopover({ id, page, anchor, title, items, onClose, back }: {
  id: string; page: string; anchor: HTMLElement | null; title: string; items: MoreChoice[];
  onClose: () => void; back?: PanelBackAction;
}) {
  const { t, i18n } = useTranslation();
  const dir = i18n.dir();
  const edge = dir === 'rtl' ? 'left' : 'right';
  const titleId = `${id}-title`;
  return (
    <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={onClose} marginThreshold={8}
      anchorOrigin={{ vertical: 'bottom', horizontal: edge }}
      transformOrigin={{ vertical: 'top', horizontal: edge }}
      slotProps={{ paper: { dir, sx: {
        width: 252, maxWidth: 'calc(100vw - 32px)', p: 1, border: 1, borderColor: 'divider',
        borderRadius: '13px', bgcolor: 'background.paper', color: 'text.primary', boxShadow: 6,
      } } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, ps: back ? 0 : 0.75 }}>
        {back && <PanelBackButton {...back} />}
        <Typography id={titleId} component="h2" variant="subtitle2" sx={{ flex: 1, ...optionBTypography.popoverTitle }}>{title}</Typography>
        <IconButton aria-label={t('common.close')} size="small" onClick={onClose} sx={{ width: 36, height: 36, flexShrink: 0 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>
      <MenuList key={page} id={id} aria-labelledby={titleId} disablePadding autoFocusItem={Boolean(anchor)}
        sx={{
          mt: 0.5, borderRadius: '12px', bgcolor: 'var(--panel2, var(--mui-palette-action-hover))', overflow: 'hidden',
          '& > * + *': { borderTop: 1, borderColor: 'divider' },
        }}>
        {items.map(({ id: key, label, icon, value, choice, checked, opens, onClick }) => (
          <MenuItem key={key} role={choice ? `menuitem${choice}` : 'menuitem'} aria-checked={choice ? checked : undefined}
            aria-haspopup={opens} selected={choice === 'radio' && checked} onClick={onClick}
            sx={{
              minHeight: 44, px: 1.25, py: 0.75, gap: 1, whiteSpace: 'normal',
              '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
            }}>
            {icon && <Box aria-hidden sx={{ display: 'flex', color: 'text.secondary', flexShrink: 0 }}>{icon}</Box>}
            <Typography component="span" variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', ...optionBTypography.rowLabel }}>
              {label}
            </Typography>
            {value != null && <PlanRowValue>{value}</PlanRowValue>}
            {opens && <ChevronRightIcon aria-hidden sx={{ color: 'text.secondary', flexShrink: 0, fontSize: 16,
              transform: dir === 'rtl' ? 'scaleX(-1)' : undefined }} />}
          </MenuItem>
        ))}
      </MenuList>
    </Popover>
  );
}
