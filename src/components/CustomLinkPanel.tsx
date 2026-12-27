import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GraphEdge, MeaningfulPoint, PisteColor } from '../types/domain';
import { bidiName, fmtDistance } from '../utils/format';
import { Autocomplete, Box, Button, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { PlanRow, PlanRows, type PanelBackAction } from './PlanSurfaces';
import { UtilityDialog } from './UtilityDialog';
import { pinSvg } from './pinGlyphs';

export type LinkColor = PisteColor | 'none';
export type LinkDirection = 'ab' | 'ba' | 'both';

interface Props {
  points: MeaningfulPoint[];
  fromLabel: string | null;
  toLabel: string | null;
  onPickFrom: (nodeId: string) => void;
  onPickTo: (nodeId: string) => void;
  onPinFrom: () => void;
  onPinTo: () => void;
  pinFromActive: boolean;
  pinToActive: boolean;
  onClearFrom: () => void;
  onClearTo: () => void;
  links: GraphEdge[];
  nodeLabel: (nodeId: string) => string;
  onAdd: (color: LinkColor, direction: LinkDirection) => void;
  /** Optional validated submit; returning false keeps the editor (and its draft) open. */
  tryAdd?: (color: LinkColor, direction: LinkDirection) => boolean;
  onDelete: (edgeIds: string[]) => void;
  onLocate: (coords: [number, number][]) => void;
  onClear: () => void;
  /** When provided, this component owns the dialog chrome as well as the list/editor screens. */
  open?: boolean;
  onClose?: () => void;
  back?: PanelBackAction;
  /** Compatibility with the existing App call site; utility dialogs are now inset on phones too. */
  fullScreen?: boolean;
  dir?: 'ltr' | 'rtl';
  centerOnMap?: boolean;
}

const COLORS: LinkColor[] = ['green', 'blue', 'red', 'black', 'none'];
const DIRECTIONS = { ab: 'link.dirAb', ba: 'link.dirBa', both: 'link.dirBoth' } as const;
const SLOPE_HEX: Record<string, string> = { green: '#2e7d32', blue: '#1565c0', red: '#d32f2f', black: '#222', none: '#ff9800' };

interface LinkGroup {
  ids: string[];
  fromNodeId: string;
  toNodeId: string;
  bidirectional: boolean;
  color: PisteColor | 'none';
  lengthM: number;
  geometry: [number, number][];
}

function groupLinks(edges: GraphEdge[]): LinkGroup[] {
  const byStamp = new Map<string, GraphEdge[]>();
  for (const e of edges) {
    const stamp = e.id.split('-').slice(0, 2).join('-'); // cust-<stamp>
    const arr = byStamp.get(stamp);
    if (arr) arr.push(e);
    else byStamp.set(stamp, [e]);
  }
  const groups: LinkGroup[] = [];
  for (const arr of byStamp.values()) {
    const ab = arr.find((e) => e.id.endsWith('-ab')) ?? arr[0];
    groups.push({
      ids: arr.map((e) => e.id),
      fromNodeId: ab.from,
      toNodeId: ab.to,
      bidirectional: arr.length > 1,
      color: ab.color ?? 'none',
      lengthM: ab.lengthM,
      geometry: ab.geometry.map((p) => [p.lon, p.lat] as [number, number]),
    });
  }
  return groups;
}

function EndpointRow({
  label, end, value, points, onPick, onPin, pinActive, onClear,
}: {
  label: string;
  /** Which end of the link this is, so its label carries the matching map dot. */
  end: 'from' | 'to';
  value: string | null;
  points: MeaningfulPoint[];
  onPick: (nodeId: string) => void;
  onPin: () => void;
  pinActive: boolean;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <Stack role="group" aria-labelledby={labelId} spacing={0.5}
      sx={{ px: 1.25, pt: 0.75, pb: 0.25, minWidth: 0 }}>
      <Typography id={labelId} variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>{label}</Typography>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minHeight: 42 }}>
        <Box aria-hidden sx={{ lineHeight: 0, flexShrink: 0 }}
          dangerouslySetInnerHTML={{ __html: pinSvg(end === 'to' ? 'finish' : 'start', 0.62, false) }} />
        {value ? (
          <Typography variant="body2" role="status" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 700 }}>
            <bdi>{value}</bdi>
          </Typography>
        ) : (
          <Autocomplete fullWidth size="small" options={points} getOptionLabel={(o) => bidiName(o.name)}
            getOptionKey={point => point.id} isOptionEqualToValue={(a, b) => a.id === b.id}
            onChange={(_, point) => { if (point) onPick(point.nodeId); }}
            renderInput={(params) => <TextField {...params} placeholder={t('picker.placeholder')}
              slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'aria-labelledby': labelId } }} />} />
        )}
      </Stack>
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
        <Button size="small" variant={pinActive ? 'contained' : 'text'} startIcon={<PlaceOutlinedIcon />}
          aria-describedby={labelId} onClick={onPin} sx={{ minHeight: 44 }}>
          {pinActive ? t('picker.clickMap') : t('link.pinAnywhere')}
        </Button>
        {value && <Button size="small" color="inherit" aria-describedby={labelId} onClick={onClear} sx={{ minHeight: 44 }}>
          {t('link.clear')}
        </Button>}
      </Stack>
    </Stack>
  );
}

export function CustomLinkPanel({
  points, fromLabel, toLabel, onPickFrom, onPickTo, onPinFrom, onPinTo,
  pinFromActive, pinToActive, onClearFrom, onClearTo, links, nodeLabel,
  onAdd, tryAdd, onDelete, onLocate, onClear, open, onClose, back, dir, centerOnMap,
}: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const [color, setColor] = useState<LinkColor>('blue');
  const [direction, setDirection] = useState<LinkDirection>('ab');
  const [adding, setAdding] = useState(false);
  const ready = Boolean(fromLabel && toLabel);
  const groups = groupLinks(links);
  const title = t(adding ? 'link.addCustom' : 'app.links.title');

  const leaveEditor = () => {
    setAdding(false);
    setColor('blue');
    setDirection('ab');
    onClearFrom();
    onClearTo();
  };
  const submit = () => {
    if (!ready) return;
    if (tryAdd) {
      if (!tryAdd(color, direction)) return;
    } else {
      onAdd(color, direction);
    }
    setAdding(false);
    setColor('blue');
    setDirection('ab');
  };
  const body = (
    <Stack spacing={1.25}>
      {adding ? (
        <>
          {open === undefined && <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>{title}</Typography>}
          <PlanRows>
            <EndpointRow label={t('link.from')} end="from" value={fromLabel} points={points}
              onPick={onPickFrom} onPin={onPinFrom} pinActive={pinFromActive} onClear={onClearFrom} />
            <EndpointRow label={t('link.to')} end="to" value={toLabel} points={points}
              onPick={onPickTo} onPin={onPinTo} pinActive={pinToActive} onClear={onClearTo} />
          </PlanRows>
          <TextField select size="small" fullWidth label={t('link.kind')} value={color}
            onChange={(e) => setColor(e.target.value as LinkColor)}>
            {COLORS.map((c) => <MenuItem key={c} value={c}>
              {c === 'none' ? t('link.colorFlat') : t(`color.${c}`)}
            </MenuItem>)}
          </TextField>
          <TextField select size="small" fullWidth label={t('link.direction')} value={direction}
            onChange={(e) => setDirection(e.target.value as LinkDirection)}>
            {Object.entries(DIRECTIONS).map(([key, label]) => <MenuItem key={key} value={key}>{t(label)}</MenuItem>)}
          </TextField>
          <Button variant="contained" fullWidth disabled={!ready} onClick={submit} sx={{ minHeight: 44 }}>
            {t('link.add')}
          </Button>
          {open === undefined && <Button onClick={leaveEditor}>{t('link.cancel')}</Button>}
          <Typography variant="body2" color="text.secondary">{t('link.intro')}</Typography>
        </>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">{t('link.localOnly')}</Typography>
          {groups.length > 0 && (
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
              <Typography variant="body2" color="text.secondary">{t('link.count', { count: groups.length })}</Typography>
              <Button size="small" color="error" onClick={onClear} sx={{ minHeight: 44 }}>{t('link.clearAll')}</Button>
            </Stack>
          )}
          <PlanRows>
            {groups.length === 0 ? <PlanRow label={t('link.empty')} /> : groups.map((grp) => {
              const linkId = `${titleId}-${grp.ids[0]}`;
              return <PlanRow key={grp.ids.join(',')} label={<span id={linkId}>
                <bdi>{nodeLabel(grp.fromNodeId)}</bdi>{' '}
                <Box component="span" sx={{
                  display: 'inline-block',
                  transform: theme => !grp.bidirectional && theme.direction === 'rtl' ? 'scaleX(-1)' : undefined,
                }}>{grp.bidirectional ? '↔' : '→'}</Box>{' '}
                <bdi>{nodeLabel(grp.toNodeId)}</bdi>
              </span>}
                detail={<>
                  {grp.color === 'none' ? t('link.colorFlat') : t(`color.${grp.color}`)} · {fmtDistance(grp.lengthM)}
                </>}
                leading={<Box aria-hidden sx={{
                  width: 10, height: 10, borderRadius: '50%', flexShrink: 0, bgcolor: SLOPE_HEX[grp.color] ?? SLOPE_HEX.none,
                }} />}
                tools={<>
                  <IconButton title={t('common.showOnMap')} aria-label={t('common.showOnMap')} aria-describedby={linkId}
                    onClick={() => onLocate(grp.geometry)} sx={{ width: 44, height: 44, flexShrink: 0 }}>
                    <PlaceOutlinedIcon fontSize="small" />
                  </IconButton>
                  <IconButton title={t('link.delete')} aria-label={t('link.delete')} aria-describedby={linkId} color="error"
                    onClick={() => onDelete(grp.ids)} sx={{ width: 44, height: 44, flexShrink: 0 }}>
                    <DeleteOutlinedIcon fontSize="small" />
                  </IconButton>
                </>} />;
            })}
          </PlanRows>
          <Button variant="contained" fullWidth onClick={() => setAdding(true)} sx={{ minHeight: 44 }}>
            {t('link.addCustom')}
          </Button>
        </>
      )}
    </Stack>
  );
  if (open === undefined) return body;
  return (
    <UtilityDialog open={open} keepMounted id={titleId} title={title} dir={dir} centerOnMap={centerOnMap}
      back={adding ? { label: t('app.backTo', { screen: t('app.links.title') }), onClick: leaveEditor } : back}
      onClose={() => {
        if (adding) leaveEditor();
        onClose?.();
      }}>
      {body}
    </UtilityDialog>
  );
}
