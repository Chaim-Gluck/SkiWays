import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import type { TextRef } from '../types/domain';
import { tr } from '../utils/text';

interface Props {
  notice: TextRef;
  severity: 'info' | 'warning';
  visible: boolean;
  navigating: boolean;
  preview: boolean;
  dir: 'ltr' | 'rtl';
  busy: boolean;
  onRefresh: () => void;
}

/** Keyed by the notice, not by the current screen, so dismissing survives entering navigation. */
export function LiveStatusNotice({ notice, severity, visible, navigating, preview, dir, busy, onRefresh }: Props) {
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState(false);
  if (!visible || dismissed) return null;

  return (
    <Alert variant="filled" severity={severity} dir={dir} role={severity === 'warning' ? 'alert' : 'status'}
      data-testid="live-status-notice"
      sx={{
        position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 6,
        top: navigating ? `calc(var(--nav-banner-h, 0px) + ${preview ? 34 : 12}px)` : 12,
        width: 'min(420px, calc(100% - 112px))', boxShadow: 4, borderRadius: 2, py: 0,
        '& .MuiAlert-message': { minWidth: 0 },
      }}
      action={<IconButton size="small" color="inherit" aria-label={t('common.dismiss')} onClick={() => setDismissed(true)}>
        <CloseIcon fontSize="small" />
      </IconButton>}>
      {tr(t, notice)}
      <Box>
        <Button size="small" color="inherit" loading={busy} onClick={onRefresh} sx={{ px: 0, mt: 0.25 }}>
          {t('statusPilot.refresh')}
        </Button>
      </Box>
    </Alert>
  );
}
