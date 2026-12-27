import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Autocomplete, Box, Button, Stack, TextField, Typography } from '@mui/material';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { GondolaIcon } from './GondolaIcon';
import { PlanRow, PlanRows, type PanelBackAction } from './PlanSurfaces';
import { UtilityDialog } from './UtilityDialog';
import type { MeaningfulPoint } from '../types/domain';
import { MAX_PLACE_NAME, MAX_SAVED_PLACES, type SavedPlace, type SavedPlaceAnchor, type PlaceToSave } from '../state/savedPlaces';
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
  back?: PanelBackAction;
  fixedPlace?: PlaceToSave;
  centerOnMap?: boolean;
}

export function SavedPlacesDialog({ open, points, places, full, canAdd, pin, onPin, onResetPin, onAdd, onRemove,
  onPick, onClose, back, fixedPlace, centerOnMap }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const [creating, setCreating] = useState(!!fixedPlace);
  const [name, setName] = useState(fixedPlace?.name.slice(0, MAX_PLACE_NAME) ?? '');
  const [station, setStation] = useState<MeaningfulPoint | null>(null);
  const [busy, setBusy] = useState(false);
  const anchor = fixedPlace?.anchor ?? pin ?? (station && { nodeId: station.nodeId, point: station.point });
  const title = t(fixedPlace ? 'savedPlaces.saveThisPlace' : creating ? 'savedPlaces.saveForLater'
    : onPick ? 'savedPlaces.pickTitle' : 'savedPlaces.title');
  const pointsByNode = new Map(points.map(point => [point.nodeId, point]));
  const capacity = <Alert severity="info">{t('savedPlaces.limit', { max: MAX_SAVED_PLACES })}</Alert>;

  const backToList = () => {
    setName('');
    setStation(null);
    onResetPin();
    setCreating(false);
  };

  const add = async () => {
    if (busy || !anchor || !name.trim() || !canAdd || full) return;
    setBusy(true);
    try {
      if (await onAdd(name.trim(), anchor)) {
        if (fixedPlace) onClose();
        else backToList();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <UtilityDialog open={open} keepMounted busy={busy} id={titleId} title={title} centerOnMap={centerOnMap}
      back={creating && !fixedPlace
        ? { label: t('app.backTo', { screen: t(onPick ? 'savedPlaces.pickTitle' : 'savedPlaces.title') }), onClick: backToList }
        : back}
      onClose={onClose}>
      {creating ? (
        <Stack spacing={1.25}>
          {fixedPlace ? (
            <PlanRows><PlanRow label={<bdi>{fixedPlace.name}</bdi>}
              leading={<BookmarkBorderIcon fontSize="small" color="primary" />} /></PlanRows>
          ) : (
            <PlanRows>
              <Box sx={{ px: 1.25, py: 0.75 }}>
                <Autocomplete options={points} value={pin ? null : station} getOptionLabel={point => bidiName(point.name)}
                  getOptionKey={point => point.id} isOptionEqualToValue={(a, b) => a.id === b.id}
                  onChange={(_, point) => {
                    if (point && (!name || name === station?.name.slice(0, MAX_PLACE_NAME))) {
                      setName(point.name.slice(0, MAX_PLACE_NAME));
                    }
                    setStation(point);
                    onResetPin();
                  }}
                  disabled={busy || !canAdd} renderInput={params =>
                    <TextField {...params} variant="filled" size="small" label={t('savedPlaces.station')} />} />
              </Box>
              <PlanRow label={t(pin ? 'savedPlaces.changePin' : 'savedPlaces.pin')}
                leading={<PlaceOutlinedIcon fontSize="small" color="primary" />}
                detail={pin && <span role="status">{t('savedPlaces.pinSelected')}</span>}
                disabled={busy || !canAdd} onClick={onPin} />
            </PlanRows>
          )}
          {full && capacity}
          <Box component="form" onSubmit={(event) => { event.preventDefault(); void add(); }}>
            <Stack spacing={1.25}>
              <TextField value={name} label={t('savedPlaces.name')} size="small" disabled={busy || !canAdd}
                slotProps={{ htmlInput: { maxLength: MAX_PLACE_NAME, dir: 'auto' } }}
                onChange={event => setName(event.target.value)} />
              <Button variant="contained" type="submit" fullWidth sx={{ minHeight: 44 }}
                disabled={busy || !anchor || !name.trim() || !canAdd || full}>
                {t('savedPlaces.save')}
              </Button>
            </Stack>
          </Box>
        </Stack>
      ) : (
        <Stack spacing={1.25}>
          <PlanRows>
            {places.length === 0 ? <PlanRow label={t('savedPlaces.empty')} /> : places.map(place => {
              const point = place.nodeId ? pointsByNode.get(place.nodeId) : undefined;
              const lift = point?.type === 'lift_top' || point?.type === 'lift_bottom';
              return (
                <PlanRow key={place.id} label={<bdi>{place.name}</bdi>}
                  detail={point ? <bdi>{point.name}</bdi> : t('savedPlaces.mapPoint')}
                  leading={lift ? <GondolaIcon fontSize="small" color="primary" /> : <BookmarkBorderIcon fontSize="small" color="primary" />}
                  tools={<Button size="small" color={onPick ? 'primary' : 'error'} disabled={busy}
                    sx={{ minHeight: 44, mx: 0.5, flexShrink: 0 }}
                    aria-label={t(onPick ? 'savedPlaces.useNamed' : 'savedPlaces.removeNamed', { name: bidiName(place.name) })}
                    onClick={onPick ? () => onPick(place) : async () => {
                      setBusy(true);
                      try { await onRemove(place.id); } finally { setBusy(false); }
                    }}>{t(onPick ? 'savedPlaces.use' : 'savedPlaces.remove')}</Button>} />
              );
            })}
          </PlanRows>
          {canAdd && full && capacity}
          {canAdd && !full && (
            <Button variant={onPick ? 'outlined' : 'contained'} fullWidth sx={{ minHeight: 44 }}
              onClick={() => setCreating(true)} disabled={busy}>
              {t(onPick ? 'savedPlaces.saveAnother' : 'savedPlaces.saveAction')}
            </Button>
          )}
          {!onPick && <Typography variant="body2" color="text.secondary">{t('savedPlaces.help')}</Typography>}
        </Stack>
      )}
    </UtilityDialog>
  );
}
