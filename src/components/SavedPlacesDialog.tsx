import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography,
} from '@mui/material';
import type { MeaningfulPoint } from '../types/domain';
import { MAX_PLACE_NAME, MAX_SAVED_PLACES, type SavedPlace, type SavedPlaceAnchor } from '../state/savedPlaces';
import { bidiName } from '../utils/format';

interface Props {
  open: boolean;
  points: MeaningfulPoint[];
  places: SavedPlace[];
  full: boolean;
  canAdd: boolean;
  pin: SavedPlaceAnchor | null;
  onPin: () => void;
  onResetPin: () => void;
  onAdd: (name: string, anchor: SavedPlaceAnchor) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onPick?: (place: SavedPlace) => void;
  onClose: () => void;
}

export function SavedPlacesDialog({ open, points, places, full, canAdd, pin, onPin, onResetPin, onAdd, onRemove, onPick, onClose }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [station, setStation] = useState<MeaningfulPoint | null>(null);
  const [busy, setBusy] = useState(false);
  const anchor = pin ?? (station && { nodeId: station.nodeId, point: station.point });

  const add = async () => {
    if (!anchor || !name.trim() || !canAdd) return;
    setBusy(true);
    try {
      if (await onAdd(name.trim(), anchor)) {
        setName('');
        setStation(null);
        onResetPin();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} keepMounted onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="saved-places-title">
      <DialogTitle id="saved-places-title">{t('savedPlaces.title')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">{t('savedPlaces.help')}</Typography>
          {!places.length && <Typography variant="body2" color="text.secondary">{t('savedPlaces.empty')}</Typography>}
          {places.map(place => (
            <Stack key={place.id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              {onPick ? <Button variant="outlined" fullWidth disabled={busy} onClick={() => onPick(place)}
                sx={{ justifyContent: 'flex-start', overflowWrap: 'anywhere' }}><bdi>{place.name}</bdi></Button>
                : <Typography variant="body2" sx={{ flex: 1, overflowWrap: 'anywhere' }}><bdi>{place.name}</bdi></Typography>}
              {!onPick && <Button size="small" color="error" disabled={busy} aria-label={t('savedPlaces.removeNamed', { name: bidiName(place.name) })}
                onClick={async () => {
                  setBusy(true);
                  try { await onRemove(place.id); } finally { setBusy(false); }
                }}>{t('savedPlaces.remove')}</Button>}
            </Stack>
          ))}
          {canAdd && full && <Alert severity="info">{t('savedPlaces.limit', { max: MAX_SAVED_PLACES })}</Alert>}
          {canAdd && !full && (
            <>
              <Typography variant="subtitle2">{t('savedPlaces.add')}</Typography>
              <Autocomplete options={points} value={pin ? null : station} getOptionLabel={point => bidiName(point.name)}
                getOptionKey={point => point.id} isOptionEqualToValue={(a, b) => a.id === b.id}
                onChange={(_, point) => {
                  if (point && (!name || name === station?.name)) setName(point.name.slice(0, MAX_PLACE_NAME));
                  setStation(point);
                  onResetPin();
                }}
                disabled={busy} renderInput={params => <TextField {...params} size="small" label={t('savedPlaces.station')} />} />
              <Button variant="outlined" disabled={busy} onClick={onPin}>{t(pin ? 'savedPlaces.changePin' : 'savedPlaces.pin')}</Button>
              {pin && <Typography variant="caption" color="text.secondary">{t('savedPlaces.pinSelected')}</Typography>}
              <TextField value={name} label={t('savedPlaces.name')} size="small" disabled={busy}
                slotProps={{ htmlInput: { maxLength: MAX_PLACE_NAME } }}
                onChange={event => setName(event.target.value)} />
              <Button variant="contained" disabled={busy || !anchor || !name.trim()} onClick={() => void add()}>
                {t('savedPlaces.save')}
              </Button>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>{t('common.close')}</Button></DialogActions>
    </Dialog>
  );
}
