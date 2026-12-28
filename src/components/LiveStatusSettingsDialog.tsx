import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { PlanDialog, PlanRow, PlanRows, type PanelBackAction } from './PlanSurfaces';
import { optionBPanelPalette } from '../themeStyles';

interface Props {
  open: boolean;
  useLiveStatus: boolean;
  supported: readonly { id: string; name: string }[];
  unsupported: readonly { id: string; name: string }[];
  onClose: () => void;
  back?: PanelBackAction;
  onChange: (useLiveStatus: boolean) => void;
}

export function LiveStatusSettingsDialog({ open, useLiveStatus, supported, unsupported, onClose, onChange, back }: Props) {
  const { t } = useTranslation();

  const sectionHeading = { mt: 1.25, mb: 0.5, fontSize: '0.75rem', fontWeight: 760, color: 'text.secondary' } as const;

  return (
    <PlanDialog compact open={open} onClose={onClose} id="live-status-settings-title" title={t('liveStatus.title')} back={back}>
      <DialogContent sx={{ px: 1.75, pt: 1.5, pb: 1.75 }}>
        <PlanRows>
          <FormControlLabel labelPlacement="start" disableTypography
            sx={theme => ({
              display: 'flex', justifyContent: 'space-between', gap: 1, m: 0,
              paddingInlineStart: theme.spacing(1.25), minHeight: 48,
            })}
            control={<Switch checked={useLiveStatus} size="small" onChange={(_, checked) => onChange(checked)}
              sx={theme => ({
                flexShrink: 0, m: 0.5,
                '& .MuiSwitch-switchBase.Mui-checked': { color: optionBPanelPalette[theme.palette.mode].accent },
                '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                  bgcolor: optionBPanelPalette[theme.palette.mode].action, opacity: 1,
                },
              })}
              slotProps={{ input: { role: 'switch' } }} />}
            label={<Box component="span" sx={{ py: 1, lineHeight: 1.45, fontSize: '0.8125rem', fontWeight: 710 }}>
              {t('liveStatus.setting')}
            </Box>}
          />
        </PlanRows>
        <Typography component="h3" sx={sectionHeading}>
          {t('liveStatus.supported')}
        </Typography>
        <PlanRows>
          {supported.map(resort => (
            <PlanRow compact key={resort.id} label={<bdi>{resort.name}</bdi>} />
          ))}
        </PlanRows>
        {unsupported.length > 0 && (
          <>
            <Typography id="live-status-not-supported" component="h3" sx={sectionHeading}>{t('liveStatus.notSupported')}</Typography>
            <Box component="ul" aria-labelledby="live-status-not-supported" sx={{
              m: 0, ps: 2.5, pe: 0.5, pb: 0.5, display: 'grid', gap: 0.5, fontSize: '0.8125rem', lineHeight: 1.45,
            }}>
              {unsupported.map(resort => <li key={resort.id}><bdi>{resort.name}</bdi></li>)}
            </Box>
          </>
        )}
      </DialogContent>
    </PlanDialog>
  );
}
