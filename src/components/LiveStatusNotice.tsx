import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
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
  const { t, i18n } = useTranslation();
  const [dismissed, setDismissed] = useState(false);
  if (!visible || dismissed) return null;
  const Glyph = severity === 'warning' ? WarningAmberIcon : InfoOutlinedIcon;
  const outage = notice.key === 'liveStatus.mapUnavailable';
  const splitOutage = outage && i18n.exists('liveStatus.outageHeading') && i18n.exists('liveStatus.outageManualOnly');

  return (
    <Paper variant="outlined" dir={dir}
      data-testid="live-status-notice"
      sx={{
        position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 6,
        top: navigating ? `calc(var(--nav-banner-h, 0px) + ${preview ? 34 : 12}px)` : 12,
        width: 'min(320px, calc(100% - 100px))', bgcolor: 'background.paper', borderRadius: '15px', boxShadow: 4,
        px: 1, py: 0.5, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', columnGap: 0.5,
        alignItems: 'start',
      }}>
      <Glyph fontSize="small" aria-hidden sx={{ mt: 0.5, color: `${severity}.main` }} />
      <Box role={severity === 'warning' ? 'alert' : 'status'} sx={{ pt: 0.5, minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography component={outage ? 'h3' : 'p'} variant={outage ? 'subtitle2' : 'body2'} sx={{ fontWeight: outage ? 800 : undefined }}>
          {splitOutage ? t('liveStatus.outageHeading') : tr(t, notice)}
        </Typography>
        {splitOutage && <Typography variant="caption" color="text.secondary">{t('liveStatus.outageManualOnly')}</Typography>}
      </Box>
      <IconButton size="small" aria-label={t('common.dismiss')} onClick={() => setDismissed(true)} sx={{ width: 36, height: 36 }}>
        <CloseIcon fontSize="small" />
      </IconButton>
      <Box sx={{ gridColumn: '2 / -1' }}>
        <Button size="small" loading={busy} onClick={onRefresh} sx={{ px: 0.5 }}>
          {t('statusPilot.refresh')}
        </Button>
      </Box>
    </Paper>
  );
}
