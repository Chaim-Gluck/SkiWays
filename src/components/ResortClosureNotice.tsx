import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

interface Props {
  dir: 'ltr' | 'rtl';
  officialUrl?: string;
  onDismiss: () => void;
  onOpenClosed?: () => void;
}

export function ResortClosureNotice({ dir, officialUrl, onDismiss, onOpenClosed }: Props) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" dir={dir} sx={{
      width: 'min(380px, calc(100vw - 24px))', bgcolor: 'background.paper', borderRadius: 3,
      px: 1.25, py: 0.75, boxShadow: 4, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto',
      alignItems: 'start', columnGap: 0.75,
    }}>
      <WarningAmberIcon aria-hidden fontSize="small" sx={{ color: 'warning.main', mt: 0.5 }} />
      <Box role="status" sx={{ py: 0.25 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 750 }}>{t('app.statusNotice.title')}</Typography>
        <Typography variant="body2" color="text.secondary">{t('app.statusNotice.text')}</Typography>
      </Box>
      <IconButton aria-label={t('common.dismiss')} onClick={onDismiss} size="small" sx={{ width: 36, height: 36 }}>
        <CloseIcon fontSize="small" />
      </IconButton>
      <Box sx={{ gridColumn: '2 / -1', display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.25 }}>
        {officialUrl && (
          <Button size="small" component="a" href={officialUrl} target="_blank" rel="noopener noreferrer"
            onClick={() => window.setTimeout(onDismiss, 0)}>
            {t('app.statusNotice.hrefLabel')}
          </Button>
        )}
        {onOpenClosed && <Button size="small" variant="outlined" onClick={onOpenClosed}>{t('app.routes.checkClosures')}</Button>}
      </Box>
    </Paper>
  );
}
