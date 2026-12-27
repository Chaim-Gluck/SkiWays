import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import { useLanguage } from '../i18n/language-context';

interface Props {
  label?: string;
  bottom: number | string;
  index: number;
  total: number;
  previousLabel: string;
  nextLabel: string;
  onPrev: () => void;
  onNext: () => void;
  onDismiss: () => void;
  onDetails: () => void;
  primaryLabel: string;
  onPrimary: () => void;
  children: ReactNode;
}

export function MapPreviewActions({ onDetails, primary }: {
  onDetails: () => void;
  primary?: { label: string; onClick: () => void; icon?: ReactNode };
}) {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'flex', gap: 1, mt: 1.25, '& > button': { minHeight: 38, borderRadius: '9px', fontWeight: 730 } }}>
      <Button variant="outlined" color="inherit" onClick={onDetails}
        sx={{ flex: '0 0 auto', borderColor: 'divider', color: 'text.primary', bgcolor: 'var(--panel2)', '&:hover': { bgcolor: 'action.hover' } }}>
        {t('preview.details')}
      </Button>
      {primary && (
        <Button variant="contained" startIcon={primary.icon} onClick={primary.onClick} sx={{ flex: 1 }}>
          {primary.label}
        </Button>
      )}
    </Box>
  );
}

export function MapOptionCard({
  label, bottom, index, total, previousLabel, nextLabel, onPrev, onNext, onDismiss, onDetails, primaryLabel, onPrimary, children,
}: Props) {
  const { t } = useTranslation();
  const { rtl } = useLanguage();
  return (
    <Paper component={label ? 'section' : 'div'} aria-label={label} elevation={8} sx={{
      position: 'absolute', insetInline: 0, mx: 'auto',
      bottom, zIndex: 6, width: 'min(380px, calc(100% - 20px))', p: 1.375, borderRadius: '15px',
      border: 1, borderColor: 'divider',
    }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.625, '& > button': { width: 40, height: 40, flexShrink: 0 } }}>
        <IconButton size="small" onClick={onPrev} disabled={total < 2} aria-label={previousLabel}>
          {rtl ? <ChevronRightIcon /> : <ChevronLeftIcon />}
        </IconButton>
        <Typography variant="caption" aria-live="polite" color="text.secondary" sx={{ fontWeight: 700, flex: 1, textAlign: 'center' }}>
          {t('preview.option', { index: index + 1, total })}
        </Typography>
        <IconButton size="small" onClick={onNext} disabled={total < 2} aria-label={nextLabel}>
          {rtl ? <ChevronLeftIcon /> : <ChevronRightIcon />}
        </IconButton>
        <IconButton size="small" onClick={onDismiss} aria-label={t('common.dismiss')}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>
      {children}
      <MapPreviewActions onDetails={onDetails} primary={{ label: primaryLabel, onClick: onPrimary }} />
    </Paper>
  );
}
