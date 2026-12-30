import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { optionBPanelPalette } from '../themeStyles';
import { REPORT_EMAIL, reportMailto } from '../utils/problemReport';
import type { PanelBackAction } from './PlanSurfaces';
import { UtilityDialog } from './UtilityDialog';

/** Opens the reader's own email app with the details filled in. Nothing is sent by SkiWays itself. */
export function ReportProblemDialog({ details, onClose, back, dir, centerOnMap }: {
  details: readonly string[]; onClose: () => void; back?: PanelBackAction; dir: 'ltr' | 'rtl'; centerOnMap?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2_500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText([REPORT_EMAIL, ...details].join('\n'));
      setCopied(true);
    } catch { /* The details are on screen and can still be selected. */ }
  };
  return (
    <UtilityDialog id={id} title={t('report.title')} onClose={onClose} back={back} dir={dir} centerOnMap={centerOnMap}>
      <Typography variant="body2">{t('report.help')}</Typography>
      <Box sx={theme => ({
        position: 'relative', my: 1.25, p: 1.25, paddingInlineEnd: 5.5, borderRadius: '10px', bgcolor: optionBPanelPalette[theme.palette.mode].soft,
        fontSize: '0.75rem', lineHeight: 1.6, color: 'text.secondary', overflowWrap: 'anywhere', userSelect: 'text',
      })}>
        <IconButton onClick={() => { void copy(); }} aria-label={t(copied ? 'report.copied' : 'report.copy')} title={t(copied ? 'report.copied' : 'report.copy')}
          sx={theme => ({ position: 'absolute', top: 2, insetInlineEnd: 2, width: 40, height: 40, color: optionBPanelPalette[theme.palette.mode].accent })}>
          {copied ? <CheckIcon sx={{ fontSize: 18 }} /> : <ContentCopyIcon sx={{ fontSize: 18 }} />}
        </IconButton>
        <Box component="span" sx={{ display: 'block', fontWeight: 700 }}>{t('report.added')}</Box>
        {details.map(line => <Box key={line} component="span" sx={{ display: 'block' }}><bdi>{line}</bdi></Box>)}
      </Box>
      <Box role="status" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' }}>{copied ? t('report.copied') : ''}</Box>
      <Button variant="contained" fullWidth href={reportMailto(details, t('report.prompt'))} sx={{ minHeight: 42, borderRadius: '9px', fontWeight: 700 }}>
        {t('report.write')}
      </Button>
    </UtilityDialog>
  );
}
