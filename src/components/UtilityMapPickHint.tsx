import { Button, Paper, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

/** The map stays interactive; tapping it or cancelling is handled by the form's owner. */
export function UtilityMapPickHint({ dir, hint, onCancel }: {
  dir: 'ltr' | 'rtl'; hint: string; onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" dir={dir} sx={{
      position: 'absolute', top: 12, insetInline: 0, mx: 'auto', zIndex: 7,
      width: 'max-content', maxWidth: 'min(360px, calc(100% - 104px))',
      p: 1, borderRadius: '10px', boxShadow: 4, pointerEvents: 'auto', textAlign: 'center',
      bgcolor: 'background.paper', color: 'text.primary', borderColor: 'divider',
    }}>
      <Typography role="status" variant="body2" sx={{ overflowWrap: 'anywhere' }}>{hint}</Typography>
      <Button size="small" color="inherit" onClick={onCancel} sx={{ minHeight: 44, mt: 0.25 }}>{t('common.cancel')}</Button>
    </Paper>
  );
}
