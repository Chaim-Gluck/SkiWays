import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle, IconButton, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useTranslation } from 'react-i18next';
import { mapCenteredSx } from '../utils/mapCentered';
import { PanelBackButton, type PanelBackAction } from './PlanSurfaces';

/** Compact, map-backed chrome for the saved-data, personal-map and About tasks. */
export function UtilityDialog({
  open = true, id, title, heading = title, onClose, busy, keepMounted, dir, wide, centerOnMap, descriptionId,
  back, confirm, children,
}: {
  open?: boolean; id: string; title: string; heading?: ReactNode; onClose: () => void; busy?: boolean;
  keepMounted?: boolean; dir?: 'ltr' | 'rtl'; wide?: boolean; centerOnMap?: boolean; descriptionId?: string;
  back?: PanelBackAction; confirm?: boolean; children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const direction = dir ?? i18n.dir();
  const closeButton = useRef<HTMLButtonElement>(null);
  const previousTitle = useRef(title);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const changedPage = previousTitle.current !== title;
    previousTitle.current = title;
    if (open && changedPage) {
      if (content.current) content.current.scrollTop = 0;
      // Confirmation focuses its explicit Cancel button instead of the header control.
      if (!confirm) closeButton.current?.focus();
    }
  }, [open, title, confirm]);
  return (
    <Dialog open={open} keepMounted={keepMounted} onClose={busy ? undefined : onClose}
      fullWidth maxWidth={false} aria-labelledby={id} aria-describedby={descriptionId} dir={direction}
      role={confirm ? 'alertdialog' : 'dialog'}
      slotProps={{
        paper: { dir: direction, sx: {
          width: wide ? 560 : 360, m: '14px', maxWidth: 'calc(100% - 28px)',
          maxHeight: 'calc(100% - 28px)', border: 1, borderColor: 'divider', borderRadius: '18px',
          bgcolor: 'background.paper', backgroundImage: 'none',
        } },
        backdrop: { sx: { bgcolor: 'rgba(8, 21, 39, .27)' } },
      }}
      sx={centerOnMap ? mapCenteredSx(false, '& .MuiDialog-container') : undefined}>
      <DialogTitle component="div" sx={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75,
        ps: 1.75, pe: 0.75, py: 0.5, borderBottom: 1, borderColor: 'divider',
        fontSize: '1.0625rem', lineHeight: 1.2, fontWeight: 800, overflowWrap: 'anywhere',
      }}>
        {back && <PanelBackButton {...back} disabled={busy} />}
        <Typography component="h2" variant="inherit" id={id} aria-label={heading === title ? undefined : title} sx={{ flex: 1, minWidth: 0 }}>
          {heading}
        </Typography>
        <IconButton ref={closeButton} aria-label={t('common.close')} title={t('common.close')}
          disabled={busy} onClick={onClose} sx={{ width: 44, height: 44, flexShrink: 0 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent ref={content} sx={{ '&&': { px: 1.75, pt: 1.5, pb: 1.75 }, overscrollBehavior: 'contain' }}>
        {children}
      </DialogContent>
    </Dialog>
  );
}
