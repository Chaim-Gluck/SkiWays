import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import InfoIcon from '@mui/icons-material/Info';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { operatorStatusColor, operatorStatusTones, optionBPanelPalette } from '../themeStyles';
import { bidiName } from '../utils/format';
import { PlanChevron, PlanDialog, PlanFeature, PlanRow, PlanRows } from './PlanSurfaces';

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
  /** A reported restriction that routes ignore. Shown on the row; the reason belongs in the details. */
  notApplied?: boolean;
  details: ReactNode;
}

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
  info: (area: string) => ReactNode;
  /** The operator's own report time, where it publishes one. */
  updated?: string;
  /** Only for an operator whose terms require a mention; it must stay readable without opening the (i). */
  credit?: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [area, setArea] = useState(areas[0].id);
  const [kind, setKind] = useState<StatusReportRow['kind']>('lift');
  const [infoOpen, setInfoOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const shown = rows?.filter(row => row.area === area && row.kind === kind).sort(byReportOrder);
  const detail = shown?.find(row => row.id === detailId);
  const label = (row: StatusReportRow) => [row.ref, row.name].filter(Boolean).join(' \u00b7 ');
  const closeDetail = () => setDetailId(null);
  return (
    <Box aria-busy={busy} sx={{ display: 'grid', gap: 1 }}>
      {warning && <Alert severity="warning" sx={{
        py: 0.875, px: 1.125, borderRadius: '9px', fontSize: '0.75rem', lineHeight: 1.45,
        '& .MuiAlert-icon': { p: 0, mr: 1, fontSize: 18 },
        '& .MuiAlert-message': { p: 0, minWidth: 0 },
      }}>{warning}</Alert>}
      {!rows && placeholder && <Typography role="status" variant="body2">{placeholder}</Typography>}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pt: 0.5 }}>
        {rows && <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: 1 }}>
          <TextField select size="small" label={t('statusReport.area')} value={area}
            onChange={event => { setArea(event.target.value); closeDetail(); }}>
            {areas.map(entry => <MenuItem key={entry.id} value={entry.id}><bdi>{entry.name}</bdi></MenuItem>)}
          </TextField>
          <TextField select size="small" label={t('statusReport.terrain')} value={kind}
            onChange={event => { setKind(event.target.value === 'piste' ? 'piste' : 'lift'); closeDetail(); }}>
            <MenuItem value="lift">{t('closed.groupLifts')}</MenuItem>
            <MenuItem value="piste">{t('statusReport.pistes')}</MenuItem>
          </TextField>
        </Box>}
        <IconButton aria-label={t('statusReport.info')} title={t('statusReport.info')}
          aria-expanded={infoOpen} aria-controls={`${id}-info`} onClick={() => setInfoOpen(open => !open)}
          sx={theme => ({ width: 44, height: 44, flexShrink: 0, color: optionBPanelPalette[theme.palette.mode].accent })}>
          {infoOpen ? <InfoIcon fontSize="small" /> : <InfoOutlinedIcon fontSize="small" />}
        </IconButton>
      </Box>
      <Collapse id={`${id}-info`} in={infoOpen} sx={{ mt: infoOpen ? 0 : -1 }}>
        <Box sx={theme => ({
          display: 'grid', gap: 0.75, p: 1.25, borderRadius: '12px', bgcolor: optionBPanelPalette[theme.palette.mode].tint,
          fontSize: '0.75rem', lineHeight: 1.45, color: 'text.secondary', overflowWrap: 'anywhere',
        })}>{info(area)}</Box>
      </Collapse>
      {shown && (shown.length ? <PlanRows>
        {shown.map(row => (
          <PlanRow compact key={row.id} opensDialog onClick={() => setDetailId(row.id)} label={<bdi>{label(row)}</bdi>}
            detail={row.notApplied ? t('statusReport.notApplied') : undefined}
            trailing={<><StatusChip row={row} /><PlanChevron direction="forward" /></>} />
        ))}
      </PlanRows> : <Typography variant="body2" color="text.secondary">{t('statusReport.noRows')}</Typography>)}
      {rows && credit && <Typography variant="caption" color="text.secondary">{credit}</Typography>}
      {detail && (
        <PlanDialog open compact id={`${id}-detail`} onClose={closeDetail} title={t('statusReport.terrainDetails')}>
          <DialogContent aria-label={t('statusReport.itemDetails', { name: bidiName(label(detail)) })}
            sx={{ display: 'grid', gap: 1, px: 1.75, pt: 0.5, overflowWrap: 'anywhere' }}>
            <PlanFeature compact label={t('liveStatus.operatorReport')} title={<bdi>{label(detail)}</bdi>}
              hint={<bdi>{areas.find(entry => entry.id === detail.area)?.name}</bdi>} />
            <PlanRows>
              <PlanRow label={t('statusReport.reportedStatus')} trailing={<StatusChip row={detail} />} />
              <PlanRow label={updated ?? t('statusReport.updateTimeUnknown')} />
            </PlanRows>
            <Box sx={{ display: 'grid', gap: 0.5, fontSize: '0.75rem', lineHeight: 1.45, color: 'text.secondary' }}>{detail.details}</Box>
          </DialogContent>
          <DialogActions sx={{ justifyContent: 'flex-start', px: 1.75 }}>
            <Button onClick={closeDetail}>{t('statusReport.back')}</Button>
          </DialogActions>
        </PlanDialog>
      )}
    </Box>
  );
}
