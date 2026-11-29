import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';

interface Props {
  open: boolean;
  dir: 'ltr' | 'rtl';
  useLiveStatus: boolean;
  supported: readonly { id: string; name: string }[];
  unsupported: readonly { id: string; name: string }[];
  onClose: () => void;
  onSave: (useLiveStatus: boolean) => void;
}

export function LiveStatusSettingsDialog({ open, dir, useLiveStatus, supported, unsupported, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<boolean | null>(null);
  const enabled = draft ?? useLiveStatus;
  const cancel = () => {
    setDraft(null);
    onClose();
  };
  const save = () => {
    onSave(enabled);
    cancel();
  };

  return (
    <Dialog open={open} onClose={cancel} aria-labelledby="live-status-settings-title" maxWidth="xs" fullWidth
      slotProps={{ paper: { dir } }}>
      <DialogTitle id="live-status-settings-title">{t('liveStatus.title')}</DialogTitle>
      <DialogContent>
        <FormControlLabel
          control={<Switch checked={enabled} onChange={(event) => setDraft(event.target.checked)}
            slotProps={{ input: { role: 'switch', 'aria-describedby': 'live-status-settings-detail' } }} />}
          label={<Typography variant="body2">{t('liveStatus.setting')}</Typography>}
        />
        <Typography id="live-status-settings-detail" variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t('liveStatus.detail')}
        </Typography>
        <Typography variant="subtitle2">{t('liveStatus.supported')}</Typography>
        <Box component="ul" sx={{ mt: 0.5, mb: 1.5, paddingInlineStart: 2.5 }}>
          {supported.map(resort => <li key={resort.id}><bdi>{resort.name}</bdi></li>)}
        </Box>
        {unsupported.length > 0 && (
          <>
            <Typography variant="subtitle2">{t('liveStatus.notSupported')}</Typography>
            <Box component="ul" sx={{ mt: 0.5, mb: 0, paddingInlineStart: 2.5 }}>
              {unsupported.map(resort => <li key={resort.id}><bdi>{resort.name}</bdi></li>)}
            </Box>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={cancel}>{t('common.cancel')}</Button>
        <Button variant="contained" disabled={enabled === useLiveStatus} onClick={save}>{t('common.save')}</Button>
      </DialogActions>
    </Dialog>
  );
}
