import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';

interface Props {
  name: string;
  dir: 'ltr' | 'rtl';
  isMobile: boolean;
  onShowOnMap: () => void;
  onNavigate: () => void;
  onDismiss: () => void;
}

export function SharedDestinationCard({ name, dir, isMobile, onShowOnMap, onNavigate, onDismiss }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Paper component="section" aria-labelledby={titleId} dir={dir} variant="outlined" sx={{
      position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 6,
      bottom: isMobile ? 'calc(80px + env(safe-area-inset-bottom, 0px))' : 24,
      width: 'min(380px, calc(100% - 20px))', p: 1.375, borderRadius: '15px', boxShadow: 6,
      bgcolor: 'background.paper', color: 'text.primary',
    }}>
      <Typography id={titleId} component="h2" variant="subtitle1" sx={{ fontWeight: 800, paddingInlineEnd: 4 }}>
        {t('app.sharePrompt.title')}
      </Typography>
      <IconButton size="small" aria-label={t('common.dismiss')} onClick={onDismiss}
        sx={{ position: 'absolute', top: 4, insetInlineEnd: 4, width: 36, height: 36 }}>
        <CloseIcon fontSize="small" />
      </IconButton>
      <Button size="small" startIcon={<PlaceOutlinedIcon />} onClick={onShowOnMap} sx={{
        mt: 0.25, px: 0.5, minHeight: 36, maxWidth: '100%', justifyContent: 'flex-start', textAlign: 'start',
      }}>
        <Box component="span" sx={{ minWidth: 0 }}>
          <Typography component="span" variant="body2" sx={{ display: 'block', overflowWrap: 'anywhere', textDecoration: 'underline' }}>
            <bdi>{name}</bdi>
          </Typography>
          <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {t('common.showOnMap')}
          </Typography>
        </Box>
      </Button>
      <Button variant="contained" fullWidth onClick={onNavigate} sx={{
        mt: 1.5, minHeight: 38, borderRadius: '9px', fontWeight: 750,
      }}>
        {t('app.sharePrompt.navigate')}
      </Button>
    </Paper>
  );
}
