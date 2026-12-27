import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import { mapCenteredSx } from '../utils/mapCentered';

/** Why we are offering Preview — the two situations read very differently to the user. */
export type PreviewReason = 'noFix' | 'far';

interface Props {
  reason: PreviewReason | null;
  /** Resort name, used to make the "you are far away" wording concrete. */
  resortName: string;
  /** Desktop centres the dialog over the map, not the viewport - see `mapCenteredSx`. */
  isMobile: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * Offers Preview mode at the moment it becomes relevant, rather than hiding it behind a setting.
 *
 * A checkbox in preferences would require the user to already know the feature exists; this appears
 * exactly when navigation cannot work — no location fix, or a perfectly good fix a long way from the
 * mountain (planning at home, which is the case worth serving). It is deliberately NOT offered when
 * the user has a real fix inside the resort: a simulated position while someone is actually skiing
 * is a safety hazard, and being off-route is a reroute, never a simulation.
 */
export function PreviewPrompt({ reason, resortName, isMobile, onAccept, onDecline }: Props) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <Dialog
      open={!!reason}
      onClose={onDecline}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-reason ${id}-simulation`}
      maxWidth="xs"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: 3 } } }}
      sx={mapCenteredSx(isMobile, '& .MuiDialog-container')}
    >
      <DialogTitle id={`${id}-title`} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, fontWeight: 800, py: 1 }}>
        {t('preview.promptTitle')}
        <IconButton aria-label={t('common.close')} onClick={onDecline} size="small" sx={{ width: 40, height: 40, flexShrink: 0 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <DialogContentText id={`${id}-reason`} sx={{ color: 'text.primary' }}>
          {reason === 'far'
            ? t('preview.promptFar', { resort: resortName })
            : t('preview.promptNoFix')}
        </DialogContentText>
        <Box sx={{
          display: 'flex', alignItems: 'flex-start', gap: 1, mt: 2, p: 1.25, borderRadius: 2,
          border: '1px solid var(--sim)', bgcolor: 'action.hover',
        }}>
          <ScienceOutlinedIcon fontSize="small" sx={{ flexShrink: 0, color: 'text.secondary' }} />
          <DialogContentText id={`${id}-simulation`} variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
            {t('preview.simulationNotice')}
          </DialogContentText>
        </Box>
        <DialogContentText sx={{ mt: 1 }} variant="body2">{t('preview.promptHint')}</DialogContentText>
      </DialogContent>
      <DialogActions disableSpacing sx={{ flexDirection: 'column', gap: 0.5, px: 3, pb: 2 }}>
        <Button
          onClick={onAccept}
          variant="contained"
          fullWidth
          startIcon={<PlayArrowIcon />}
          sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2, minHeight: 44 }}
        >
          {t('preview.promptAccept')}
        </Button>
        <Button fullWidth onClick={onDecline} color="inherit" sx={{ textTransform: 'none', fontWeight: 700, minHeight: 44 }}>
          {t('preview.promptDecline')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
