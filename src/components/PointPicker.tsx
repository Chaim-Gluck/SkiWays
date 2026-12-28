import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createFilterOptions } from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import DialogContent from '@mui/material/DialogContent';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import SearchIcon from '@mui/icons-material/Search';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import PlaceIcon from '@mui/icons-material/Place';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import BookmarkAddOutlinedIcon from '@mui/icons-material/BookmarkAddOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import type { MeaningfulPoint, PisteColor } from '../types/domain';
import { pointNameForNode } from '../utils/pointNames';
import { PisteDot } from './PisteColorMix';
import { GondolaIcon } from './GondolaIcon';
import { pinSvg } from './pinGlyphs';
import { PlanDialog, PlanInsertDivider, PlanRow, PlanRows } from './PlanSurfaces';

interface Props {
  label: string;
  end: 'start' | 'finish' | number;
  points: MeaningfulPoint[];
  pisteColors?: ReadonlyMap<string, PisteColor | null>;
  valueNodeId: string | null;
  customLabel?: string | null;
  onPick: (nodeId: string) => void;
  onUseLocation: () => void;
  onPinMode: () => void;
  onSavedPlaces?: () => void;
  onSavePoint?: () => void;
  onRemoveStop?: () => void;
  insertionLabel?: string;
  insertionHint?: string;
  hasSavedPlaces: boolean;
  pinActive: boolean;
  actions?: ReactNode;
  disabled?: boolean;
  initialStage?: 'choose' | 'search';
  onPickerOpened?: () => void;
  onPickerClosed?: () => void;
}

const search = createFilterOptions<MeaningfulPoint>({ limit: 40, trim: true });

export function PointPicker({
  label, end, points, pisteColors, valueNodeId, customLabel, onPick, onUseLocation, onPinMode,
  onSavedPlaces, onSavePoint, onRemoveStop, insertionLabel, insertionHint, hasSavedPlaces, pinActive, actions, disabled,
  initialStage, onPickerOpened, onPickerClosed,
}: Props) {
  const { t } = useTranslation();
  const id = useId();
  const [stage, setStage] = useState<'choose' | 'search' | null>(initialStage ?? null);
  const [query, setQuery] = useState('');
  const selected = valueNodeId ? customLabel ?? pointNameForNode(points, valueNodeId) ?? t('picker.customLocation') : null;
  const open = () => { onPickerOpened?.(); setStage('choose'); };
  const close = () => { setStage(null); setQuery(''); onPickerClosed?.(); };
  const run = (action: () => void) => { close(); action(); };
  const isDestination = end === 'finish';
  const dialogTitle = stage === 'search' ? t('picker.searchTitle')
    : insertionLabel ?? (onRemoveStop ? label
      : t(end === 'start' ? 'app.startPoint.choose' : isDestination ? 'picker.chooseDestination' : 'app.waypoints.choose'));
  const matches = stage === 'search' ? search(points, { inputValue: query, getOptionLabel: point => point.name }) : [];
  const glyph = typeof end === 'number' ? <Box component="span" aria-hidden className="waypoint-marker">{end}</Box> : <Box
    component="span" aria-hidden sx={{ lineHeight: 0, flex: '0 0 auto' }}
    dangerouslySetInnerHTML={{ __html: pinSvg(end, 0.62, false) }}
  />;

  return (
    <Box data-plan-divider={insertionLabel ? '' : undefined}>
      {insertionLabel ? <PlanInsertDivider label={insertionLabel} disabled={disabled} onClick={open} />
        : <PlanRow leading={glyph} label={label}
          detail={selected ? <bdi>{selected}</bdi> : t(isDestination ? 'picker.chooseDestination' : end === 'start' ? 'picker.chooseStart' : 'picker.chooseStop')}
          edit={{ label: t(selected ? 'picker.change' : 'picker.set'), reorder: actions }}
          disabled={disabled} onClick={open} opensDialog />}
      <PlanDialog id={id} title={dialogTitle} open={stage !== null && !disabled} onClose={close} sheet={stage === 'search'}>
        <DialogContent dividers sx={{ px: 1.5, py: 1.25 }}>
          {stage === 'choose' && (
            <>
            {insertionHint && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{insertionHint}</Typography>}
            <PlanRows>
              <PlanRow label={t('picker.searchByName')} detail={t('picker.placeholder')} leading={<SearchIcon fontSize="small" />} onClick={() => setStage('search')} />
              <PlanRow label={t('picker.myLocation')} detail={t('picker.gpsHint')} leading={<MyLocationIcon fontSize="small" />} onClick={() => run(onUseLocation)} />
              <PlanRow label={t(pinActive ? 'picker.clickMap' : 'picker.pinOnMap')} leading={<PlaceIcon fontSize="small" />} onClick={() => run(onPinMode)} />
              {onSavedPlaces && <PlanRow label={t('savedPlaces.title')} leading={<BookmarkBorderIcon fontSize="small" />}
                detail={!hasSavedPlaces ? t('savedPlaces.empty') : undefined}
                disabled={!hasSavedPlaces} onClick={() => run(onSavedPlaces)} opensDialog />}
              {selected && onSavePoint && <PlanRow label={t('savedPlaces.saveThisPlace')} detail={<bdi>{selected}</bdi>}
                leading={<BookmarkAddOutlinedIcon fontSize="small" />} onClick={() => run(onSavePoint)} opensDialog />}
              {typeof end === 'number' && onRemoveStop && <PlanRow
                label={<Typography component="span" variant="inherit" color="error.main">{t('app.waypoints.remove', { number: end })}</Typography>}
                leading={<DeleteOutlinedIcon color="error" fontSize="small" />} onClick={() => run(onRemoveStop)} />}
            </PlanRows>
            </>
          )}
          {stage === 'search' && (
            <>
              <TextField autoFocus fullWidth size="small" label={t('picker.searchByName')} placeholder={t('picker.placeholder')}
                value={query} onChange={event => setQuery(event.target.value)} />
              <Box sx={{ mt: 1 }}>
              <PlanRows>
                {matches.map(point => {
                  const type = t(`picker.pointType.${point.type}`);
                  const lift = point.type === 'lift_top' || point.type === 'lift_bottom';
                  const color = !lift ? pisteColors?.get(point.id) : undefined;
                  const rated = color && color !== 'unknown' ? color : null;
                  return (
                    <PlanRow key={point.id} label={<bdi>{point.name}</bdi>}
                      detail={rated ? t('picker.pointTypeWithDifficulty', { type, difficulty: t(`color.${rated}`) }) : type}
                      leading={<Box aria-hidden sx={{ width: 18, display: 'grid', placeItems: 'center', flexShrink: 0, color: 'text.secondary' }}>
                        {lift ? <GondolaIcon sx={{ fontSize: 18 }} /> : rated && <PisteDot color={rated} />}
                      </Box>}
                      onClick={() => run(() => onPick(point.nodeId))} />
                  );
                })}
                {!matches.length && <PlanRow label={t('picker.noResults')} />}
              </PlanRows>
              </Box>
            </>
          )}
        </DialogContent>
      </PlanDialog>
    </Box>
  );
}
