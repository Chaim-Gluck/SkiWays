import { useTranslation } from 'react-i18next';
import { bidiName, fmtDistance } from '../utils/format';
import type { LongestRunView } from './LongestRunPanel';
import Typography from '@mui/material/Typography';
import { tr } from '../utils/text';
import { MapOptionCard } from './MapOptionCard';

interface Props {
  runs: LongestRunView[];
  index: number;
  onPrev: () => void;
  onNext: () => void;
  onDetails: () => void;
  onDismiss: () => void;
  onSki: () => void;
  bottom: number | string;
}

/**
 * Floating summary of the selected Longest run, mirroring `RoutePreview`.
 *
 * "Show on map" hides the controls sheet on mobile, so without this card the chosen run becomes an
 * anonymous highlight — the user can see a line but not which of the three it is, how long it is,
 * or where it ends. Keeping the identity on screen is the whole point of jumping to the map.
 */
export function LongestPreview({ runs, index, onPrev, onNext, onDetails, onDismiss, onSki, bottom }: Props) {
  const { t, i18n } = useTranslation();
  const run = runs[index];
  if (!run) return null;
  const descent = t('units.m', {
    value: new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 }).format(run.descentM),
  });

  return (
    <MapOptionCard label={t('longest.mapHeading')} bottom={bottom} index={index} total={runs.length}
      previousLabel={t('longest.prev')} nextLabel={t('longest.next')}
      onPrev={onPrev} onNext={onNext} onDismiss={onDismiss} onDetails={onDetails}
      primaryLabel={t('longest.skiThisRun')} onPrimary={onSki}>
      <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
        {t('longest.endpoints', { start: bidiName(run.startName), finish: bidiName(run.endName) })}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        <bdi>{fmtDistance(run.distanceM)}</bdi> · <bdi>{t('longest.descent', { distance: descent })}</bdi>
      </Typography>
      {run.usesInferred && (
        <Typography variant="caption" color="warning.main" sx={{ display: 'block', mb: 0.5 }}>
          {t('app.notes.unverifiedConnection')}
        </Typography>
      )}
      {run.operatingStatus?.liveOpeningEdgeIds?.length ? (
        <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 0.5 }}>
          {tr(t, run.operatingStatus.notice)}
        </Typography>
      ) : null}
    </MapOptionCard>
  );
}
