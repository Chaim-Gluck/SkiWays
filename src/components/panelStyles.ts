import type { SxProps, Theme } from '@mui/material/styles';

export const mapControlButtonSx = {
  width: 40,
  height: 40,
  minHeight: 40,
  borderRadius: '11px',
  bgcolor: 'background.paper',
  color: 'text.primary',
  border: 1,
  borderColor: 'divider',
  boxShadow: 3,
  '&:hover': { bgcolor: 'background.paper', boxShadow: 4 },
  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -3 },
} satisfies SxProps<Theme>;

/**
 * Keeps a panel's tabs in view while the sheet scrolls under them, on phones. The sheet pads its scroller by
 * 10px, so the strip covers that gap too. Above 1, because a select's label sits at 1 and would show through.
 */
export const stickyPanelTabsSx = {
  '@media (max-width: 820px)': {
    position: 'sticky', top: '-10px', mt: '-10px', pt: '10px', pb: 0.75, mb: 0.75, zIndex: 2, bgcolor: 'background.paper',
    '& .MuiTabs-root': { mb: 0 },
  },
} satisfies SxProps<Theme>;

export const panelTabsSx = {
  minHeight: 40,
  mb: 1.5,
  p: 0.375,
  border: 1,
  borderColor: 'divider',
  borderRadius: 2,
  bgcolor: 'action.hover',
  '& .MuiTabs-list': { gap: 0.375 },
  '& .MuiTabs-indicator': { display: 'none' },
  '& .MuiTab-root': {
    minHeight: 34,
    minWidth: 0,
    px: 1,
    py: 0.5,
    border: 1,
    borderColor: 'transparent',
    borderRadius: 1.5,
    textTransform: 'none',
    fontWeight: 600,
  },
  '& .MuiTab-root.Mui-selected': {
    bgcolor: 'background.paper',
    borderColor: 'divider',
    fontWeight: 700,
  },
  '& .MuiTab-root.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
  '& .MuiTab-icon': { mb: 0 },
  '& .MuiTab-root .MuiSvgIcon-root': { fontSize: 18 },
} satisfies SxProps<Theme>;
