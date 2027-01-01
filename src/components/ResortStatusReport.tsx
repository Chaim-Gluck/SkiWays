import { useContext, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import InfoIcon from '@mui/icons-material/Info';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { operatorStatusColor, operatorStatusTones, optionBPanelPalette } from '../themeStyles';
import { bidiName } from '../utils/format';
import { ClosureLeading } from './ClosureSign';
import { PlanChevron, PlanDialog, PlanFeature, PlanRow, PlanRows } from './PlanSurfaces';
import { ReportInfoSlot } from './reportInfoSlot';

export interface StatusReportRow {
  id: string;
  area: string;
  kind: 'lift' | 'piste';
  ref: string | null;
  name: string;
  tone: keyof typeof operatorStatusColor;
  status: string;
  /** Dropped from the latest report, so listed after the current items. */
  missing?: boolean;
  /** Reported shut now, announced for later, or not ready yet: before opening that can be a whole resort, so it is only counted. */
  closure?: 'now' | 'later' | 'preparing';
  /** Why and until when, where the operator says so. */
  reason?: string;
  /** A reported restriction that routes ignore. Shown on the row; the reason belongs in the details. */
  notApplied?: boolean;
  /** What kind of entry this is, where its name doesn't say. Takes the place of `notApplied`. */
  note?: string;
  /** How many entries of the report this row stands for, when more than one. */
  times?: number;
  details: ReactNode;
}

const ANY = 'any';
const REPORT_ORDER = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });
const byReportOrder = (a: StatusReportRow, b: StatusReportRow) => Number(!!a.missing) - Number(!!b.missing)
  || Number(!a.ref) - Number(!b.ref) || REPORT_ORDER.compare(a.ref ?? '', b.ref ?? '')
  || REPORT_ORDER.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function StatusChip({ row }: { row: StatusReportRow }) {
  return (
    <Chip size="small" label={row.status} color={operatorStatusColor[row.tone]}
      variant={row.tone === 'unknown' ? 'outlined' : 'filled'} sx={theme => {
        const [bgcolor, color] = row.tone === 'unknown'
          ? ['transparent', 'text.secondary'] : operatorStatusTones[theme.palette.mode][row.tone];
        return {
          height: 'auto', maxWidth: '45%', borderRadius: '6px', fontWeight: 750, fontSize: '0.6875rem', bgcolor, color,
          '& .MuiChip-label': { py: 0.5, px: 0.75, whiteSpace: 'normal', textAlign: 'center' },
        };
      }} />
  );
}

/** The answer to "what's closed?", for the whole resort unless the reader narrows it. */
function ClosedNow({ rows, filtered, areas, label, onOpen }: {
  rows: readonly StatusReportRow[]; filtered: boolean; areas: readonly { id: string; name: string }[];
  label: (row: StatusReportRow) => string; onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const now = rows.filter(row => row.closure === 'now');
  const preparing = rows.filter(row => row.closure === 'preparing').length;
  const groups = [
    { id: 'lifts', title: t('closed.groupLifts'), rows: now.filter(row => row.kind === 'lift') },
    { id: 'pistes', title: t('statusReport.pistes'), rows: now.filter(row => row.kind === 'piste') },
    { id: 'later', title: t('statusReport.comingUp'), rows: rows.filter(row => row.closure === 'later') },
  ].filter(group => group.rows.length);
  return (
    <Box sx={{ display: 'grid', gap: 1.25 }}>
      {!now.length && <Typography variant="body2" color="text.secondary">{t(filtered ? 'statusReport.nothingClosedHere' : 'statusReport.nothingClosed')}</Typography>}
      {preparing > 0 && <Typography variant="body2" color="text.secondary">{t('statusReport.preparingCount', { count: preparing })}</Typography>}
      {groups.map(group => (
        <Box key={group.id}>
          <Typography component="h3" variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 700, mb: 0.5 }}>
            {`${group.title} \u00b7 ${group.rows.length}`}
          </Typography>
          <PlanRows>{group.rows.map(row => (
            <PlanRow compact key={row.id} opensDialog onClick={() => onOpen(row.id)} label={<bdi>{label(row)}</bdi>}
              leading={<ClosureLeading kind={row.kind} sign={group.id === 'later' ? 'later' : 'closed'} />}
              detail={[row.reason ?? row.status, areas.find(area => area.id === row.area)?.name,
                row.note ?? (row.notApplied && t('statusReport.notApplied'))].filter(Boolean).join(' \u00b7 ')} />
          ))}</PlanRows>
        </Box>
      ))}
      {now.length > 0 && <Typography variant="caption" color="text.secondary">{t('statusReport.markOpenHint')}</Typography>}
    </Box>
  );
}

/**
 * The one layout for every resort's operator report. Resort adapters supply rows and text only, so
 * the reports cannot drift apart. Warnings stay visible; everything else to read sits behind the (i).
 */
export function ResortStatusReport({ areas, rows, busy, warning, placeholder, info, updated, credit }: {
  areas: readonly { id: string; name: string }[];
  /** Null until a report is available to show. */
  rows: readonly StatusReportRow[] | null;
  busy: boolean;
  warning?: ReactNode;
  placeholder?: ReactNode;
  /** Null while the filter covers every area. */
  info: (area: string | null) => ReactNode;
  /** The operator's own report time, where it publishes one. */
  updated?: string;
  /** Only for an operator whose terms require a mention; it must stay readable without opening the (i). */
  credit?: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  // How many closures are too many to scan is the reader's call, so both views keep the filters.
  // The closed view starts wide open; the full list is always one area and one kind.
  const [chosenArea, setArea] = useState<string>(ANY);
  const [chosenKind, setKind] = useState<string>(ANY);
  const [view, setView] = useState<'closed' | 'all'>('closed');
  const [infoOpen, setInfoOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const area = chosenArea === ANY && (view === 'all' || areas.length === 1) ? areas[0].id : chosenArea;
  const kind = chosenKind === ANY && view === 'all' ? 'lift' : chosenKind;
  const shown = view === 'all' ? rows?.filter(row => row.area === area && row.kind === kind).sort(byReportOrder) : undefined;
  const closures = rows?.filter(row => row.closure && (area === ANY || row.area === area) && (kind === ANY || row.kind === kind)).sort(byReportOrder);
  const detail = rows?.find(row => row.id === detailId);
  const label = (row: StatusReportRow) => [row.ref, row.name].filter(Boolean).join(' \u00b7 ') + (row.times ? ` \u00d7${row.times}` : '');
  const closeDetail = () => setDetailId(null);
  const infoSlot = useContext(ReportInfoSlot);
  const infoPanel = useRef<HTMLDivElement>(null);
  const infoButton = (
    <IconButton aria-label={t('statusReport.info')} title={t('statusReport.info')}
      aria-expanded={infoOpen} aria-controls={`${id}-info`}
      onClick={() => {
        // The button stays put while the list scrolls, so bring what it opens into view.
        if (!infoOpen) infoPanel.current?.scrollIntoView({ block: 'nearest' });
        setInfoOpen(open => !open);
      }}
      sx={theme => ({ width: 40, height: 40, flexShrink: 0, justifySelf: 'end', color: optionBPanelPalette[theme.palette.mode].accent })}>
      {infoOpen ? <InfoIcon fontSize="small" /> : <InfoOutlinedIcon fontSize="small" />}
    </IconButton>
  );
  return (
    <Box aria-busy={busy} sx={{ display: 'grid', gap: 1 }}>
      {warning && <Alert severity="warning" sx={{
        py: 0.875, px: 1.125, borderRadius: '9px', fontSize: '0.75rem', lineHeight: 1.45,
        '& .MuiAlert-icon': { p: 0, mr: 1, fontSize: 18 },
        '& .MuiAlert-message': { p: 0, minWidth: 0 },
      }}>{warning}</Alert>}
      {!rows && placeholder && <Typography role="status" variant="body2">{placeholder}</Typography>}
      {infoSlot ? createPortal(infoButton, infoSlot) : infoButton}
      <Collapse ref={infoPanel} id={`${id}-info`} in={infoOpen} sx={{ mt: infoOpen ? 0 : -1, scrollMarginTop: '64px' }}>
        <Box sx={theme => ({
          display: 'grid', gap: 0.75, p: 1.25, borderRadius: '12px', bgcolor: optionBPanelPalette[theme.palette.mode].tint,
          fontSize: '0.75rem', lineHeight: 1.45, color: 'text.secondary', overflowWrap: 'anywhere',
        })}>{info(area === ANY ? null : area)}</Box>
      </Collapse>
      {rows && <Box sx={{
        minWidth: 0, display: 'grid', gap: 0.75, pt: 0.5,
        gridTemplateColumns: areas.length > 1 ? 'minmax(0, 3fr) minmax(0, 4fr) minmax(0, 3fr)' : 'repeat(2, minmax(0, 1fr))',
        '& .MuiSelect-select': { paddingInlineStart: '10px', fontSize: '0.875rem' },
      }}>
        <TextField select size="small" label={t('statusReport.show')} value={view}
          onChange={event => { setView(event.target.value as 'closed' | 'all'); closeDetail(); }}>
          <MenuItem value="closed">{t('statusReport.viewClosed')}</MenuItem>
          <MenuItem value="all">{t('statusReport.viewAll')}</MenuItem>
        </TextField>
        {areas.length > 1 && <TextField select size="small" label={t('statusReport.area')} value={area}
          onChange={event => { setArea(event.target.value); closeDetail(); }}>
          {view === 'closed' && <MenuItem value={ANY}>{t('statusReport.allAreas')}</MenuItem>}
          {areas.map(entry => <MenuItem key={entry.id} value={entry.id}><bdi>{entry.name}</bdi></MenuItem>)}
        </TextField>}
        <TextField select size="small" label={t('statusReport.terrain')} value={kind}
          onChange={event => { setKind(event.target.value); closeDetail(); }}>
          {view === 'closed' && <MenuItem value={ANY}>{t('statusReport.viewAll')}</MenuItem>}
          <MenuItem value="lift">{t('closed.groupLifts')}</MenuItem>
          <MenuItem value="piste">{t('statusReport.pistes')}</MenuItem>
        </TextField>
      </Box>}
      {closures && view === 'closed' && <ClosedNow rows={closures} filtered={chosenArea !== ANY || chosenKind !== ANY} areas={areas} label={label} onOpen={setDetailId} />}
      {shown && (shown.length ? <PlanRows>
        {shown.map(row => (
          <PlanRow compact key={row.id} opensDialog onClick={() => setDetailId(row.id)} label={<bdi>{label(row)}</bdi>}
            detail={row.note ?? (row.notApplied ? t('statusReport.notApplied') : undefined)}
            trailing={<><StatusChip row={row} /><PlanChevron direction="forward" /></>} />
        ))}
      </PlanRows> : <Typography variant="body2" color="text.secondary">{t('statusReport.noRows')}</Typography>)}
      {rows && credit && <Typography variant="caption" color="text.secondary">{credit}</Typography>}
      {detail && (
        <PlanDialog open compact id={`${id}-detail`} onClose={closeDetail} title={t('statusReport.terrainDetails')}>
          <DialogContent aria-label={t('statusReport.itemDetails', { name: bidiName(label(detail)) })}
            sx={{ display: 'grid', gap: 1, px: 1.75, pt: 0.5, pb: 1.75, overflowWrap: 'anywhere' }}>
            <PlanFeature compact title={<bdi>{label(detail)}</bdi>}
              hint={<bdi>{areas.find(entry => entry.id === detail.area)?.name}</bdi>} />
            <PlanRows>
              <PlanRow label={t('statusReport.reportedStatus')} trailing={<StatusChip row={detail} />} />
              {detail.reason && <PlanRow label={detail.reason} />}
              {updated && <PlanRow label={updated} />}
            </PlanRows>
            <Box sx={{ display: 'grid', gap: 0.5, fontSize: '0.75rem', lineHeight: 1.45, color: 'text.secondary' }}>{detail.details}{detail.times && <span>{t('statusReport.times', { count: detail.times })}</span>}</Box>
          </DialogContent>
        </PlanDialog>
      )}
    </Box>
  );
}
