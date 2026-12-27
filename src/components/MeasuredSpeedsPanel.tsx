import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MeasuredSpeeds, SpeedColor } from '../state/measuredSpeeds';
import { measuredAverages } from '../state/measuredSpeeds';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import { Alert, DialogActions, DialogContent, Stack } from '@mui/material';
import { PlanDialog, PlanFeature, PlanRow, PlanRows } from './PlanSurfaces';
import { FilterColorDot, FilterDisclosure, FilterValue } from './FilterControls';

const COLORS: SpeedColor[] = ['green', 'blue', 'red', 'black'];

interface Props {
  measured: MeasuredSpeeds;
  estimatedByColor: Record<SpeedColor, number>;
  minSamples: number;
  onApply: () => void;
  onReset: () => void;
  openByDefault?: boolean;
  standalone?: boolean;
  appliedColors?: readonly SpeedColor[];
  canReset?: boolean;
}

/**
 * Shows the current pace and the learned pace available to apply, both as true move speeds.
 */
export function MeasuredSpeedsPanel({ measured, estimatedByColor, minSamples, onApply, onReset,
  openByDefault = false, standalone = false, appliedColors = [], canReset = true }: Props) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(openByDefault);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const bodyId = useId();
  const detailsId = useId();
  const resetId = useId();
  const statusRef = useRef<HTMLDivElement>(null);
  const focusApplied = useRef(false);
  const avg = measuredAverages(measured, minSamples);
  const ready = Object.keys(avg).length > 0;
  const speed = (mps: number) => t('units.kmh', { value: Math.round(mps * 3.6) });
  const matchesLearned = (color: SpeedColor) => appliedColors.includes(color)
    && avg[color] != null && Math.abs(estimatedByColor[color] - avg[color]) < 1e-6;
  const canApply = ready && COLORS.some(color => avg[color] != null && !matchesLearned(color));
  const hasData = appliedColors.length > 0 || COLORS.some(color => (measured.byColor?.[color]?.count ?? 0) > 0);
  const appliedNames = new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language)
    .format(COLORS.filter(color => appliedColors.includes(color)).map(color => t(`color.${color}`)));

  useEffect(() => {
    if (focusApplied.current && !canApply && statusRef.current) {
      statusRef.current.focus();
      focusApplied.current = false;
    }
  }, [canApply]);

  const readings = (
    <Stack spacing={1}>
      <PlanFeature label={t('speeds.onDevice')} title={t('speeds.byColor')}
        hint={t('speeds.estimateHint', { defaultValue: 'The speed assumptions SkiWays uses to estimate your arrival time.' })} />
        <PlanRows>
          {COLORS.map(color => {
            const learned = avg[color];
            return (
              <PlanRow key={color} label={t(`color.${color}`)} leading={<FilterColorDot color={color} />}
                detail={matchesLearned(color) ? t('speeds.applied')
                  : learned != null ? t('speeds.learnedValue', { speed: speed(learned) }) : t('speeds.stillLearning')}
                trailing={<FilterValue>{t('speeds.usingValue', { speed: speed(estimatedByColor[color]) })}</FilterValue>} />
            );
          })}
        </PlanRows>
        {appliedColors.length > 0 && (
          <Alert ref={statusRef} tabIndex={-1} severity="info" icon={false} role="status" sx={{ borderRadius: '9px', py: 0, px: 1.25 }}>
            {t('speeds.appliedColors', { colors: appliedNames, defaultValue: 'Learned speeds are in use for {{colors}} pistes.' })}
          </Alert>
        )}
        {(canApply || appliedColors.length === 0) && (
          <Button fullWidth variant="contained" size="small" disabled={!canApply} onClick={() => {
            focusApplied.current = true;
            onApply();
          }} sx={{ minHeight: 38 }}>
            {t('speeds.apply')}
          </Button>
        )}
        <FilterDisclosure label={t('speeds.learningDetails')} open={detailsOpen} id={detailsId}
          onToggle={() => setDetailsOpen(value => !value)}>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
            {t('speeds.sampleThreshold', { count: minSamples })}
          </Typography>
          <PlanRows>
            {COLORS.map((color) => {
              const sample = measured.byColor?.[color];
              const count = sample?.count ?? 0;
              return (
                <PlanRow key={color} label={t(`color.${color}`)} leading={<FilterColorDot color={color} />}
                  detail={sample && count > 0 ? t('speeds.measuredReading', {
                    speed: speed(sample.sum / count), defaultValue: '{{speed}} measured',
                  }) : undefined}
                  trailing={<FilterValue>{t('speeds.sampleCount', { count })}</FilterValue>} />
              );
            })}
          </PlanRows>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>{t('speeds.intro')}</Typography>
        </FilterDisclosure>
        <Box>
          <Button variant="outlined" size="small" color="inherit" aria-haspopup="dialog" disabled={!canReset || !hasData}
            onClick={() => setResetOpen(true)}>{t('speeds.resetTitle')}</Button>
          {!canReset && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {t('savedData.navigationActive')}
          </Typography>}
        </Box>
    </Stack>
  );

  return (
    <Box sx={{ mt: standalone ? 0 : 2 }}>
      {standalone ? readings : <FilterDisclosure label={t('speeds.title')} open={open} id={bodyId} onToggle={() => setOpen(v => !v)}>
        {readings}
      </FilterDisclosure>}
      <PlanDialog open={resetOpen} onClose={() => setResetOpen(false)} id={resetId} title={t('speeds.resetTitle')}>
        <DialogContent dividers>
          <Alert severity="warning">{t(canReset ? 'speeds.resetHelp' : 'savedData.navigationActive')}</Alert>
        </DialogContent>
        <DialogActions>
          <Button autoFocus onClick={() => setResetOpen(false)}>{t('common.cancel')}</Button>
          <Button color="error" variant="contained" disabled={!canReset} onClick={() => {
            if (!canReset) return;
            onReset();
            setResetOpen(false);
          }}>{t('speeds.resetTitle')}</Button>
        </DialogActions>
      </PlanDialog>
    </Box>
  );
}
