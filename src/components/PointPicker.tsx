import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { bidiName } from '../utils/format';
import type { MeaningfulPoint } from '../types/domain';
import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import PlaceIcon from '@mui/icons-material/Place';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import { pinSvg } from './pinGlyphs';

interface Props {
  label: string;
  /** Which end this picker is, so its label carries the matching map marker. */
  end: 'start' | 'finish' | number;
  points: MeaningfulPoint[];
  valueNodeId: string | null;
  customLabel?: string | null;
  onPick: (nodeId: string) => void;
  onUseLocation: () => void;
  onPinMode: () => void;
  onSavedPlaces?: () => void;
  pinActive: boolean;
  actions?: ReactNode;
  disabled?: boolean;
}

export function PointPicker({
  label,
  end,
  points,
  valueNodeId,
  customLabel,
  onPick,
  onUseLocation,
  onPinMode,
  onSavedPlaces,
  pinActive,
  actions,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const selected = points.find((p) => p.nodeId === valueNodeId) ?? null;
  // Keep the user-facing label for a pin or a saved place, even when it resolves to a named point.
  const custom: MeaningfulPoint | null =
    valueNodeId && (!selected || customLabel)
      ? ({ id: '__custom', nodeId: valueNodeId, name: customLabel ?? t('picker.customLocation') } as MeaningfulPoint)
      : null;
  const options = custom ? [custom, ...points.filter(p => p.nodeId !== custom.nodeId)] : points;
  const value = custom ?? selected;

  return (
    <Box sx={{ mb: 1.5 }}>
      {/* The label carries the map marker itself rather than its colour: it teaches the symbol the
          user is about to look for on the map, the same reason the Plan tab strip carries the FAB
          glyphs. The old green/red accent collided with the slope palette and said nothing. */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
        {typeof end === 'number' ? <Box aria-hidden className="waypoint-marker">{end}</Box> : <Box
          aria-hidden
          sx={{ lineHeight: 0, flex: '0 0 auto' }}
          dangerouslySetInnerHTML={{ __html: pinSvg(end, 0.62, false) }}
        />}
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {label}
        </Typography>
        {actions}
      </Box>
      <Autocomplete
        size="small"
        disabled={disabled}
        options={options}
        value={value}
        getOptionLabel={(o) => bidiName(o.name)}
        isOptionEqualToValue={(o, v) => o.nodeId === v.nodeId}
        onChange={(_, v) => {
          if (v && v.id !== '__custom') onPick(v.nodeId);
        }}
        renderInput={(params) => <TextField {...params} placeholder={t('picker.placeholder')} />}
      />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1, '& > button': { flex: '1 0 auto' } }}>
        <Button size="small" variant="outlined" startIcon={<MyLocationIcon />} onClick={onUseLocation} disabled={disabled}>
          {t('picker.myLocation')}
        </Button>
        <Button
          size="small"
          variant={pinActive ? 'contained' : 'outlined'}
          startIcon={<PlaceIcon />}
          onClick={onPinMode}
          disabled={disabled}
        >
          {pinActive ? t('picker.clickMap') : t('picker.pinOnMap')}
        </Button>
        {onSavedPlaces && <Button size="small" variant="outlined" startIcon={<BookmarkBorderIcon />}
          aria-haspopup="dialog" onClick={onSavedPlaces} disabled={disabled}>
          {t('savedPlaces.short')}
        </Button>}
      </Box>
    </Box>
  );
}
