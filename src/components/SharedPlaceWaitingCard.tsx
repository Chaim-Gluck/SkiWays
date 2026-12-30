import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { optionBPanelPalette } from '../themeStyles';

const SAVED_MS = 5_000;

/** A shared place opened during navigation. It covers only the foot of the map, so the next turn stays in view. */
export function SharedPlaceWaitingCard({ name, resort, dir, onSave, onOpen, onDone }: {
  name: string;
  /** Named only when the place is in another resort. */
  resort?: string;
  dir: 'ltr' | 'rtl';
  /** Resolves to the saved name, or null when it could not be saved. Absent when there is nothing to save. */
  onSave?: () => Promise<string | null>;
  onOpen: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    if (saved === null) return;
    const timer = window.setTimeout(onDone, SAVED_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);
  const save = async () => {
    if (!onSave) return;
    setSaving(true);
    setSaved(await onSave());
    setSaving(false);
  };
  return (
    <Paper component="section" role={saved === null ? 'dialog' : 'status'} aria-labelledby={`${id}-name`} aria-describedby={`${id}-help`} dir={dir} variant="outlined" sx={{
      position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 9, bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))',
      width: 'min(400px, calc(100% - 20px))', p: 1.5, borderRadius: '15px', boxShadow: 12, bgcolor: 'background.paper', color: 'text.primary',
    }}>
      {saved === null ? <>
        <Typography component="p" variant="caption" color="text.secondary" sx={{ fontWeight: 600, paddingInlineEnd: 4.5 }}>{t('app.sharePrompt.title')}</Typography>
        <Typography id={`${id}-name`} component="h2" variant="subtitle1" sx={{
          display: 'flex', alignItems: 'flex-start', gap: 0.5, fontWeight: 700, lineHeight: 1.35, paddingInlineEnd: 4.5, overflowWrap: 'anywhere',
        }}>
          <PlaceOutlinedIcon aria-hidden sx={theme => ({ fontSize: 22, marginInlineStart: '-3px', flexShrink: 0, color: optionBPanelPalette[theme.palette.mode].accent })} />
          <span><bdi>{name}</bdi>{resort && <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}><bdi>{resort}</bdi></Typography>}</span>
        </Typography>
        <IconButton aria-label={t('common.dismiss')} onClick={onDone} sx={{ position: 'absolute', top: 4, insetInlineEnd: 4, width: 44, height: 44 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
        <Typography id={`${id}-help`} variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{t('app.sharePrompt.whileNavigating')}</Typography>
        <Box sx={{
          display: 'grid', gridTemplateColumns: onSave ? 'repeat(2, minmax(0, 1fr))' : '1fr', gap: 1, mt: 1.25,
          '& .MuiButton-root': { minHeight: 48, borderRadius: '10px', fontWeight: 700, lineHeight: 1.25, px: 1 },
        }}>
          <Button variant="outlined" onClick={onOpen} disabled={saving}>{t('app.sharePrompt.stopAndOpen')}</Button>
          {onSave && <Button variant="contained" onClick={() => { void save(); }} loading={saving}>{t('app.sharePrompt.saveForLater')}</Button>}
        </Box>
      </> : (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <CheckIcon color="success" aria-hidden />
          <Box sx={{ minWidth: 0 }}>
            <Typography id={`${id}-name`} variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{t('app.sharePrompt.saved')} <bdi>{saved}</bdi></Typography>
            <Typography id={`${id}-help`} variant="caption" color="text.secondary">{t('app.sharePrompt.savedWhere')}</Typography>
          </Box>
        </Box>
      )}
    </Paper>
  );
}
