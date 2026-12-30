import type { ReactNode } from 'react';
import { alpha } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import SvgIcon from '@mui/material/SvgIcon';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from 'react-i18next';
import { mapCenteredSx } from '../utils/mapCentered';
import { optionBPanelPalette, optionBTypography } from '../themeStyles';

export type PanelBackAction = { label: string; onClick: () => void };

export function PanelBackButton({ label, onClick, disabled }: PanelBackAction & { disabled?: boolean }) {
  const { i18n } = useTranslation();
  const Chevron = i18n.dir() === 'rtl' ? ChevronRightIcon : ChevronLeftIcon;
  return (
    <IconButton aria-label={label} title={label} onClick={onClick} disabled={disabled}
      sx={{ width: 44, height: 44, color: 'text.secondary', flexShrink: 0, marginInlineStart: -0.75 }}>
      <Chevron sx={{ fontSize: 18 }} />
    </IconButton>
  );
}

export function PlanFeature({ label, title, hint, compact, header }: {
  label?: string; title: ReactNode; hint?: ReactNode; compact?: boolean; header?: ReactNode;
}) {
  return (
    <Box sx={{ p: 1.25, borderRadius: '12px', bgcolor: theme => compact
      ? optionBPanelPalette[theme.palette.mode].tint : alpha(theme.palette.primary.main, 0.12) }}>
      {header ?? (label && (
        <Typography component="p" variant="overline" color={compact ? undefined : 'primary.main'} sx={theme => ({
          fontWeight: 800, letterSpacing: '.09em', lineHeight: 1.45,
          ...(compact && { fontSize: '0.5625rem', letterSpacing: '.08em', color: optionBPanelPalette[theme.palette.mode].accent }),
        })}>{label}</Typography>
      ))}
      <Typography component="h3" variant="subtitle1" sx={{
        fontWeight: compact ? 700 : 800, lineHeight: compact ? 1.45 : 1.35, overflowWrap: 'anywhere',
        ...(compact && { '&&': { m: 0, fontSize: '1.0625rem', letterSpacing: '-.025em' } }),
      }}>{title}</Typography>
      {hint && <Typography component="p" variant="caption" color="text.secondary"
        sx={compact ? { display: 'block', mt: 0.5, lineHeight: 1.45, color: 'text.secondary', letterSpacing: 'normal' } : { mt: 0.35 }}>{hint}</Typography>}
    </Box>
  );
}

export function PlanRows({ children }: { children: ReactNode }) {
  return <Box sx={{
    bgcolor: 'var(--panel2, var(--mui-palette-action-hover))', borderRadius: '12px', overflow: 'hidden',
    '& > * + *': { borderTop: 1, borderColor: 'divider' },
    '& > [data-plan-divider], & > [data-plan-divider] + *': { borderTop: 0 },
  }}>{children}</Box>;
}

/** The one "opens something" arrow, so rows with and without a value line up. */
function RowChevron() {
  return <ChevronRightIcon aria-hidden sx={{
    fontSize: 16, color: 'text.secondary', flexShrink: 0,
    transform: theme => theme.direction === 'rtl' ? 'scaleX(-1)' : undefined,
  }} />;
}

export function PlanRowValue({ children, chevron }: { children: ReactNode; chevron?: boolean }) {
  return (
    <Box component="span" sx={{
      maxWidth: '45%', textAlign: 'end', overflowWrap: 'anywhere', ...optionBTypography.rowSecondary,
      ...(chevron && { display: 'inline-flex', alignItems: 'center', gap: 0.5 }),
    }}>
      {chevron ? <><Box component="span" sx={{ minWidth: 0 }}>{children}</Box><RowChevron /></> : children}
    </Box>
  );
}

export function PlanChevron({ direction = 'down', className }: {
  direction?: 'down' | 'up' | 'forward'; className?: string;
}) {
  return (
    <SvgIcon aria-hidden className={className} viewBox="0 0 16 16" sx={{
      fontSize: 16, flexShrink: 0, color: 'text.secondary',
      transform: theme => direction === 'up' ? 'rotate(180deg)'
        : direction === 'forward' ? `rotate(${theme.direction === 'rtl' ? 90 : -90}deg)` : undefined,
    }}>
      <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.25"
        strokeLinecap="round" strokeLinejoin="round" />
    </SvgIcon>
  );
}

export function PlanInsertDivider({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <Box sx={{
      position: 'relative', height: 40, display: 'flex', alignItems: 'center',
      '&::before': { content: '""', position: 'absolute', top: '50%', insetInline: 0, borderTop: 1, borderColor: 'divider' },
    }}>
      <IconButton aria-label={label} title={label} aria-haspopup="dialog" disabled={disabled} onClick={onClick}
        sx={{ position: 'relative', width: 44, height: '100%', color: 'primary.main',
          '&.Mui-focusVisible > span': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 } }}>
        <Box component="span" sx={{
          display: 'grid', placeItems: 'center', width: 21, height: 21,
          bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: '50%',
        }}>
          <AddIcon sx={{ fontSize: 16 }} />
        </Box>
      </IconButton>
    </Box>
  );
}

export function PlanRow({ label, detail, leading, trailing, tools, edit, disabled, onClick, opensDialog, pressed, disclosure, compact }: {
  label: ReactNode; detail?: ReactNode; leading?: ReactNode; trailing?: ReactNode;
  tools?: ReactNode; disabled?: boolean; onClick?: () => void; opensDialog?: boolean; pressed?: boolean;
  edit?: { label: string; reorder?: ReactNode };
  disclosure?: { expanded: boolean; controls: string };
  compact?: boolean;
}) {
  const editWidth = 56;
  const reorderWidth = 72;
  const rowSx = {
    display: 'flex', flex: 1, width: '100%', minWidth: 0, alignItems: 'center',
    justifyContent: 'flex-start', gap: compact ? 1.125 : 1, px: 1.25, py: compact ? 1 : 0.875,
    minHeight: compact ? 44 : 46, textAlign: 'start',
  } as const;
  const contents = <>
    {leading}
    <Box component="span" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
      <Typography component="span" variant="body2" sx={{ display: 'block',
        ...(compact ? optionBTypography.rowLabel : { fontWeight: 750 }) }}>{label}</Typography>
      {detail && <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block',
        ...(compact && optionBTypography.rowSecondary) }}>{detail}</Typography>}
    </Box>
    {/* Reserve space for the sibling arrow buttons without nesting them in the row button. */}
    {edit?.reorder && <Box component="span" aria-hidden sx={{ width: reorderWidth, flexShrink: 0 }} />}
    {edit ? <Typography component="span" variant="caption" color="text.secondary"
      sx={{ width: editWidth, flexShrink: 0, textAlign: 'end' }}>{edit.label}</Typography>
      : trailing ?? (onClick && !disabled && <RowChevron />)}
  </>;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', position: edit?.reorder ? 'relative' : undefined }}>
      {onClick ? (
        <ButtonBase type="button" onClick={onClick} disabled={disabled} aria-haspopup={opensDialog && !disabled ? 'dialog' : undefined}
          aria-pressed={disclosure ? undefined : pressed} aria-expanded={disclosure?.expanded} aria-controls={disclosure?.controls} sx={{
          ...rowSx, ...(pressed && { bgcolor: 'action.selected' }),
          '&:not(.Mui-disabled):hover': { bgcolor: pressed ? 'action.selected' : 'action.hover' },
          '&.Mui-disabled': { opacity: 0.55 },
          '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
        }}>{contents}</ButtonBase>
      ) : <Box sx={rowSx}>{contents}</Box>}
      {edit?.reorder && <Box sx={{
        position: 'absolute', top: '50%', transform: 'translateY(-50%)',
        insetInlineEnd: theme => `calc(${editWidth}px + ${theme.spacing(rowSx.px + rowSx.gap)})`,
        width: reorderWidth, display: 'flex', justifyContent: 'center',
      }}>{edit.reorder}</Box>}
      {tools}
    </Box>
  );
}

export function PlanMetrics({ readings, compact, wideFirst }: { readings: readonly (readonly [string, ReactNode])[]; compact?: boolean; wideFirst?: boolean }) {
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', gap: 0.75,
      gridTemplateColumns: wideFirst ? `minmax(0, 1.4fr) repeat(${readings.length - 1}, minmax(0, 1fr))` : `repeat(${readings.length}, minmax(0, 1fr))` }}>
      {readings.map(([label, value]) => (
        <Box key={label} sx={{ p: compact ? 0.75 : 0.875, borderRadius: '8px', overflowWrap: 'anywhere', display: 'flex', flexDirection: 'column',
          bgcolor: theme => compact ? optionBPanelPalette[theme.palette.mode].soft : 'var(--panel2)' }}>
          <Typography component="dt" variant="caption" color="text.secondary" sx={{ order: 1, ...(compact && { fontSize: '0.6875rem', lineHeight: 1.45 }) }}>{label}</Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: compact ? 700 : 800, fontVariantNumeric: 'tabular-nums',
            ...(compact && { fontSize: '0.9375rem', lineHeight: 1.45 }) }}>{value}</Typography>
        </Box>
      ))}
    </Box>
  );
}

export function PlanDialog({ id, title, descriptionId, open, onClose, back, sheet, centerOnMap, compact, children }: {
  id: string; title: string; descriptionId?: string; open: boolean; onClose: () => void;
  back?: PanelBackAction; sheet?: boolean; centerOnMap?: boolean; compact?: boolean; children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={id} aria-describedby={descriptionId}
      slotProps={{ paper: { dir: i18n.dir(), ...(compact && { sx: { mx: 1.75, width: 'calc(100% - 28px)', maxWidth: 360 } }) },
        backdrop: { sx: { bgcolor: 'rgba(8, 21, 39, .27)' } } }}
      sx={sheet ? {
        '@media (max-width: 820px)': {
          '& .MuiDialog-container': { alignItems: 'end' },
          '& .MuiDialog-paper': {
            m: 0, width: '100%', maxWidth: 'none', maxHeight: 'min(78dvh, calc(100% - 56px))',
            mb: 'calc(56px + env(safe-area-inset-bottom, 0px))', borderRadius: '20px 20px 0 0',
          },
        },
      } : centerOnMap ? mapCenteredSx(false, '& .MuiDialog-container') : undefined}>
      <DialogTitle id={back ? undefined : id} sx={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1,
        px: 1.75, py: 0.75, fontWeight: compact ? 700 : 800, fontSize: '1.0625rem',
        ...(compact && { lineHeight: 1.2, letterSpacing: '-.025em' }),
      }}>
        {back && <PanelBackButton {...back} />}
        {back ? <Box id={id} component="span" sx={{ flex: 1, minWidth: 0 }}>{title}</Box> : title}
        <IconButton aria-label={t('common.close')} onClick={onClose} size="small" sx={{ width: 36, height: 36, flexShrink: 0 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      {children}
    </Dialog>
  );
}
