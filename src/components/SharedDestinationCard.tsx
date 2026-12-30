import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import AndroidIcon from '@mui/icons-material/Android';
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import SignalWifiOffIcon from '@mui/icons-material/SignalWifiOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import WatchIcon from '@mui/icons-material/Watch';
import { optionBPanelPalette } from '../themeStyles';

interface Props {
  name: string;
  dir: 'ltr' | 'rtl';
  isMobile: boolean;
  onShowOnMap: () => void;
  onNavigate: () => void;
  onDismiss: () => void;
  /** Google Play, for someone who opened the shared place in an Android browser. */
  androidApp?: { url: string; watch: boolean };
}

/** Why the app is worth installing. Closed at first: someone may be waiting for them. */
function AndroidAppOffer({ url, watch }: { url: string; watch: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const reasons = [['voice', VolumeUpIcon], ['offline', SignalWifiOffIcon], ...(watch ? [['watch', WatchIcon] as const] : [])] as const;
  return (
    <Box sx={theme => ({ mt: 1, borderRadius: '10px', bgcolor: optionBPanelPalette[theme.palette.mode].soft, overflow: 'hidden' })}>
      <ButtonBase onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls={id}
        sx={{ width: '100%', minHeight: 44, px: 1.25, gap: 1, textAlign: 'start' }}>
        <AndroidIcon fontSize="small" aria-hidden />
        <Typography component="span" variant="body2" sx={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{t('app.sharePrompt.androidApp')}</Typography>
        <ExpandMoreIcon fontSize="small" aria-hidden sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </ButtonBase>
      <Collapse id={id} in={open}>
        <Box sx={{ px: 1.25, pb: 1.25 }}>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, mb: 1, display: 'grid', gap: 1 }}>
            {reasons.map(([key, Icon]) => (
              <Box component="li" key={key} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                <Icon aria-hidden sx={theme => ({ fontSize: 18, mt: '1px', flexShrink: 0, color: optionBPanelPalette[theme.palette.mode].accent })} />
                <Typography component="span" sx={{ fontSize: '0.8125rem', lineHeight: 1.4 }}>{t(`app.sharePrompt.androidReasons.${key}`)}</Typography>
              </Box>
            ))}
          </Box>
          <Button variant="outlined" fullWidth href={url} target="_blank" rel="noopener"
            sx={{ minHeight: 40, borderRadius: '9px', fontWeight: 700 }}>
            {t('app.sharePrompt.androidGet')}
          </Button>
        </Box>
      </Collapse>
    </Box>
  );
}

export function SharedDestinationCard({ name, dir, isMobile, onShowOnMap, onNavigate, onDismiss, androidApp }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Paper component="section" aria-labelledby={titleId} dir={dir} variant="outlined" sx={{
      position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 6,
      bottom: isMobile ? 'calc(80px + env(safe-area-inset-bottom, 0px))' : 24,
      width: 'min(380px, calc(100% - 20px))', p: 1.375, borderRadius: '15px', boxShadow: 6,
      bgcolor: 'background.paper', color: 'text.primary',
    }}>
      <Box id={titleId} component="h2" sx={{ m: 0, paddingInlineEnd: 4.5 }}>
        <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600 }}>
          {t('app.sharePrompt.title')}
        </Typography>
        <Typography component="span" variant="subtitle1" sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
          <PlaceOutlinedIcon aria-hidden sx={theme => ({ fontSize: 22, marginInlineStart: '-3px', flexShrink: 0, color: optionBPanelPalette[theme.palette.mode].accent })} />
          <bdi>{name}</bdi>
        </Typography>
      </Box>
      <IconButton size="small" aria-label={t('common.dismiss')} onClick={onDismiss}
        sx={{ position: 'absolute', top: 4, insetInlineEnd: 4, width: 36, height: 36 }}>
        <CloseIcon fontSize="small" />
      </IconButton>
      <Box sx={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.25fr)', gap: 1, mt: 1.5,
        '& .MuiButton-root': { minHeight: 42, borderRadius: '9px', fontWeight: 700, lineHeight: 1.25, px: 1 },
      }}>
        <Button variant="outlined" onClick={onShowOnMap}>{t('common.showOnMap')}</Button>
        <Button variant="contained" onClick={onNavigate}>{t('app.sharePrompt.navigate')}</Button>
      </Box>
      {androidApp && <AndroidAppOffer {...androidApp} />}
    </Paper>
  );
}
