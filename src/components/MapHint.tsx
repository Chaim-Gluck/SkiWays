import { useTranslation } from 'react-i18next';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';

/** A short dismissible line at the top of the map, between the two control columns. */
export function MapHint({ text, dir, testId, onDismiss }: { text: string; dir: 'ltr' | 'rtl'; testId: string; onDismiss: () => void }) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" dir={dir} data-testid={testId} sx={{
      position: 'absolute', top: 12, insetInline: 0, mx: 'auto', zIndex: 4,
      width: 'fit-content', maxWidth: 'min(360px, calc(100% - 112px))', py: 0.5,
      paddingInlineStart: 1.25, paddingInlineEnd: 0.5, borderRadius: 2, boxShadow: 3,
      display: 'flex', alignItems: 'center', gap: 0.5,
    }}>
      <Typography component="p" variant="caption" color="text.secondary">{text}</Typography>
      <IconButton size="small" aria-label={t('common.dismiss')} onClick={onDismiss} sx={{ width: 36, height: 36, flexShrink: 0 }}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </Paper>
  );
}
