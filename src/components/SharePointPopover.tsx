import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import ListItemButton from '@mui/material/ListItemButton';
import Popover from '@mui/material/Popover';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';

interface Props {
  id: string;
  open: boolean;
  anchorEl: () => HTMLElement | null;
  dir: 'ltr' | 'rtl';
  destination: string | null;
  onClose: () => void;
  onShareLocation: () => void;
  onShareDestination?: () => void;
}

function ShareRow({ icon, label, detail, onClick }: {
  icon: ReactNode;
  label: string;
  detail?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <ListItemButton component="button" type="button" onClick={onClick} disabled={!onClick}
      sx={{ width: '100%', gap: 1, px: 1.25, py: 1, minHeight: 48, textAlign: 'start' }}>
      <Box aria-hidden sx={{ display: 'flex', flexShrink: 0, color: 'text.secondary' }}>{icon}</Box>
      <Box component="span" sx={{ minWidth: 0 }}>
        <Typography component="span" sx={{ display: 'block', fontSize: '0.875rem', fontWeight: 750, lineHeight: 1.3 }}>
          {label}
        </Typography>
        {detail && <Typography component="span" color="text.secondary" sx={{ display: 'block', fontSize: '0.75rem', overflowWrap: 'anywhere' }}>
          {detail}
        </Typography>}
      </Box>
    </ListItemButton>
  );
}

export function SharePointPopover({ id, open, anchorEl, dir, destination, onClose, onShareLocation, onShareDestination }: Props) {
  const { t } = useTranslation();
  return (
    <Popover open={open} anchorEl={anchorEl} onClose={onClose} marginThreshold={8}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{ paper: {
        id, dir, role: 'dialog', 'aria-modal': true, 'aria-labelledby': `${id}-title`,
        sx: { width: 235, maxWidth: 'calc(100vw - 56px)', p: 1, border: 1, borderColor: 'divider',
          borderRadius: '13px', bgcolor: 'background.paper', color: 'text.primary', boxShadow: 6 },
      } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5,
        paddingInlineStart: 1.5, paddingInlineEnd: 0.75, pb: 0.75, borderBottom: 1, borderColor: 'divider' }}>
        <Typography id={`${id}-title`} component="h2" variant="subtitle2" sx={{ fontWeight: 800 }}>{t('app.share.menuTitle')}</Typography>
        <IconButton aria-label={t('common.dismiss')} onClick={onClose} size="small" autoFocus sx={{ width: 40, height: 40 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>
      <Box sx={{
        my: 0.875, borderRadius: '12px', bgcolor: 'var(--panel2)', overflow: 'hidden',
        '& > button + button': { borderTop: 1, borderColor: 'divider' },
        '& > button.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
      }}>
        <ShareRow icon={<MyLocationIcon fontSize="small" />} label={t('picker.myLocation')}
          detail={t('app.share.singlePoint')} onClick={onShareLocation} />
        <ShareRow icon={<PlaceOutlinedIcon fontSize="small" />} label={t('app.plan.destination')}
          detail={destination && <bdi>{destination}</bdi>} onClick={onShareDestination} />
      </Box>
    </Popover>
  );
}
