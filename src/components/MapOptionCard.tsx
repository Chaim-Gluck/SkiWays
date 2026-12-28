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

interface PagerProps {
  index: number;
  total: number;
  previousLabel: string;
  nextLabel: string;
  onPrev: () => void;
  onNext: () => void;
}

interface Props extends PagerProps {
  label?: string;
  bottom: number | string;
  onDismiss: () => void;
  onDetails: () => void;
  primaryLabel: string;
  onPrimary: () => void;
  children: ReactNode;
}

const headerButtonSx = {
  width: 40, height: 40, flexShrink: 0,
  '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: -2 },
} as const;

export function OptionPager({
  index, total, previousLabel, nextLabel, onPrev, onNext, showDisabledArrows = false,
}: PagerProps & { showDisabledArrows?: boolean }) {
  const { t, i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';
  const showArrows = total > 1 || showDisabledArrows;
  return (
    <Box sx={{ flex: 1, minWidth: 0, minHeight: 40, display: 'flex', alignItems: 'center', gap: 0.5 }}>
      {showArrows && (
        <IconButton size="small" onClick={onPrev} disabled={total < 2} aria-label={previousLabel} sx={headerButtonSx}>
          {rtl ? <ChevronRightIcon /> : <ChevronLeftIcon />}
        </IconButton>
      )}
      <Typography variant="caption" aria-live="polite" color="text.secondary" sx={{ fontWeight: 700, flex: 1, textAlign: 'center' }}>
        {t('preview.option', { index: index + 1, total })}
      </Typography>
      {showArrows && (
        <IconButton size="small" onClick={onNext} disabled={total < 2} aria-label={nextLabel} sx={headerButtonSx}>
          {rtl ? <ChevronLeftIcon /> : <ChevronRightIcon />}
        </IconButton>
      )}
    </Box>
  );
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
  return (
    <Paper component={label ? 'section' : 'div'} aria-label={label} elevation={8} sx={{
      position: 'absolute', insetInline: 0, mx: 'auto',
      bottom, zIndex: 6, width: 'min(380px, calc(100% - 20px))', p: 1.375, borderRadius: '15px',
      border: 1, borderColor: 'divider',
    }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.625 }}>
        <OptionPager index={index} total={total} previousLabel={previousLabel} nextLabel={nextLabel}
          onPrev={onPrev} onNext={onNext} showDisabledArrows />
        <IconButton size="small" onClick={onDismiss} aria-label={t('common.dismiss')} sx={headerButtonSx}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>
      {children}
      <MapPreviewActions onDetails={onDetails} primary={{ label: primaryLabel, onClick: onPrimary }} />
    </Paper>
  );
}
