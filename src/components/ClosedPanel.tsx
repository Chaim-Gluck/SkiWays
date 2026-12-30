import { useId, useMemo, useRef, useState } from 'react';
import type { Theme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { closureLabel, closureRows, type ClosableItem } from '../routing/closures';
import { tr } from '../utils/text';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Checkbox from '@mui/material/Checkbox';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RefreshIcon from '@mui/icons-material/Refresh';
import CircularProgress from '@mui/material/CircularProgress';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Chip from '@mui/material/Chip';
import { GondolaIcon } from './GondolaIcon';
import DownhillSkiingIcon from '@mui/icons-material/DownhillSkiing';
import { bidiName } from '../utils/format';
import type { ReactNode } from 'react';
import { PisteDot } from './PisteColorMix';
import { ClosureLeading } from './ClosureSign';
import { ReportInfoSlot } from './reportInfoSlot';
import { PlanDialog, PlanFeature, PlanRow, PlanRows } from './PlanSurfaces';
import { optionBPanelPalette } from '../themeStyles';
import { panelTabsSx } from './panelStyles';

const textActionSx = (theme: Theme) => ({
  color: optionBPanelPalette[theme.palette.mode].accent, fontSize: '0.75rem',
  fontWeight: 730, borderRadius: '9px', minHeight: 38, px: 0.75,
});

interface Props {
  closedKeys: string[];
  resortName?: string;
  /** Every named lift and run in the resort, so anything can be closed without routing over it. */
  closable: ClosableItem[];
  onClose: (item: ClosableItem) => void;
  /** Closed pieces of a piste, by their closure key. */
  parts?: ReadonlyMap<string, ClosableItem>;
  /** Pieces of reported closures the skier marked open. */
  openedKeys?: readonly string[];
  openedParts?: ReadonlyMap<string, ClosableItem>;
  /** Closure keys of pistes that still have something closed beside the opened part. */
  partlyOpened?: ReadonlySet<string>;
  onRemoveOpened?: (keys: readonly string[]) => void;
  onReopen: (keys: readonly string[]) => void;
  onReopenAll: () => void;
  onLocate: (keys: readonly string[]) => void;
  liveStatusRefresh?: { refresh: () => void; busy: boolean };
  operatorReport?: ReactNode;
  /** The phone's card header, for the report's (i). Without it the (i) sits in the tab row. */
  infoSlot?: HTMLElement | null;
  reportedClosures?: readonly { id: string; name: string; kind: 'lift' | 'piste'; state?: string }[];
  localStatusTrial?: boolean;
  liveStatusApplied?: boolean;
  waitingForLiveStatus?: boolean;
}

const NO_PARTS: ReadonlyMap<string, ClosableItem> = new Map();
const NO_KEYS: readonly string[] = [];

function ClosureItemLabel({ item }: { item: ClosableItem }) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={{ display: 'block', minWidth: 0, overflowWrap: 'anywhere' }}>
      <Typography component="span" variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontWeight: 700 }}>
        {item.kind === 'piste' && <PisteDot color={item.color ?? 'unknown'} />}<bdi>{item.label}</bdi>
      </Typography>
      <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}>
        {item.kind === 'piste' ? t(`color.${item.color ?? 'unknown'}`)
          : item.liftType ? t(`liftType.${item.liftType}`) : t('closed.groupLifts')}
      </Typography>
    </Box>
  );
}

function ClosurePickerDialog({
  kind, items, closed, onPick, onUnpick, onDone,
}: {
  kind: 'lift' | 'piste';
  items: ClosableItem[];
  closed: Set<string>;
  onPick: (i: ClosableItem) => void;
  onUnpick: (key: string) => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const [search, setSearch] = useState('');
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(i18n.resolvedLanguage);
  const terms = normalize(search).trim().split(/\s+/);
  const matching = items.filter(item => terms.every(term => normalize(item.label).includes(term)));
  return (
    <PlanDialog open id={titleId} title={t(kind === 'lift' ? 'closed.addLift' : 'closed.addRun')} onClose={onDone}>
      <Box sx={{ px: 1.75, pb: 1, pt: 0.5 }}>
        <TextField size="small" fullWidth type="search" autoComplete="off" value={search}
          onChange={event => setSearch(event.target.value)} label={kind === 'lift'
            ? t('closed.searchLifts', { defaultValue: 'Search lifts' })
            : t('closed.searchRuns', { defaultValue: 'Search pistes' })} />
      </Box>
      <DialogContent dividers sx={{ px: 1.75, py: 0.75 }}>
        {matching.length ? (
          <List dense disablePadding sx={{ bgcolor: 'var(--panel2, var(--mui-palette-action-hover))', borderRadius: '12px', overflow: 'hidden' }}>
            {/* Search is the only filter; ticking never changes the order or closes the picker. */}
            {matching.map(item => (
              <ListItem key={item.key} disablePadding divider>
                <FormControlLabel labelPlacement="start" label={<ClosureItemLabel item={item} />}
                  control={<Checkbox checked={closed.has(item.key)}
                    onChange={(_, checked) => checked ? onPick(item) : onUnpick(item.key)} />}
                  sx={{ width: '100%', m: 0, paddingInlineStart: 1.25, gap: 0.5, minHeight: 48, justifyContent: 'space-between' }} />
              </ListItem>
            ))}
          </List>
        ) : <Typography role="status" variant="body2" sx={{ py: 1.5 }}>{t('closed.noneLeft')}</Typography>}
      </DialogContent>
    </PlanDialog>
  );
}

/** Groups the closed list by kind. Keys carry their own prefix, so no lookup into `closable`. */
function groupOf(key: string): 'lift' | 'piste' | 'other' {
  if (key.startsWith('lift:')) return 'lift';
  if (key.startsWith('piste:')) return 'piste';
  return 'other';
}

/** Switches between the resort report and the user's manual closures when live status is enabled. */
export function ClosedPanel({
  closedKeys, resortName, closable, parts = NO_PARTS, openedKeys = NO_KEYS, openedParts = NO_PARTS, partlyOpened, onRemoveOpened, onClose, onReopen, onReopenAll, onLocate,
  liveStatusRefresh, operatorReport, infoSlot,
  reportedClosures = [], localStatusTrial = false, liveStatusApplied = false, waitingForLiveStatus = false,
}: Props) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<'report' | 'manual'>('report');
  const [operatorSummaryOpen, setOperatorSummaryOpen] = useState(false);
  const [picker, setPicker] = useState<'lift' | 'piste' | null>(null);
  const operatorSummaryId = useId();
  const tabsId = useId();
  const tabsStart = useRef<HTMLDivElement>(null);
  const [rowSlot, setRowSlot] = useState<HTMLElement | null>(null);
  const manualActive = !operatorReport || view === 'manual';
  const manualPanelId = `${tabsId}-manual-panel`;
  const reportPanelId = `${tabsId}-report-panel`;
  const collapsibleOperatorSummary = !!liveStatusRefresh && reportedClosures.length > 0;
  const closed = useMemo(() => new Set(closedKeys), [closedKeys]);
  const lifts = useMemo(() => closable.filter((i) => i.kind === 'lift'), [closable]);
  const runs = useMemo(() => closable.filter((i) => i.kind === 'piste'), [closable]);
  const itemsByKey = useMemo(() => new Map(closable.map(item => [item.key, item])), [closable]);
  const statusTitle = liveStatusApplied ? t('liveStatus.reportScope')
    : waitingForLiveStatus ? t('closed.checkingReport')
    : liveStatusRefresh ? t('liveStatus.outageHeading') : t('closed.manualOnly');
  const resortLabel = resortName && <bdi>{resortName}</bdi>;
  const statusHint = liveStatusApplied ? resortLabel
    : waitingForLiveStatus ? t('liveStatus.pendingIntro')
    : liveStatusRefresh ? t('liveStatus.outageManualOnly')
    : closedKeys.length ? t('app.statusNotice.text') : resortLabel;
  const refreshButton = liveStatusRefresh && (
    <Button size="small" sx={[textActionSx, { minHeight: 44 }]} startIcon={<RefreshIcon />} loading={liveStatusRefresh.busy}
      onClick={liveStatusRefresh.refresh}>{t('statusPilot.refresh')}</Button>
  );
  const reportedList = (
    <List dense disablePadding>
      {reportedClosures.map(item => (
        <ListItem key={item.id} disableGutters sx={{ gap: 1 }}>
          <ListItemText primary={<bdi>{item.name}</bdi>} slotProps={{ primary: { variant: 'body2' } }} />
          <Chip size="small" variant="outlined" color={item.state === 'partial' || item.state === 'shared' || item.state === 'preparation' ? 'warning' : 'error'}
            label={t(item.state === 'shared' ? 'statusReport.partlyClosed' : item.state === 'partial' ? 'madonnaPilot.partialOpen'
              : item.state === 'preparation' ? 'statusReport.preparation' : 'statusPilot.state.closed')} />
        </ListItem>
      ))}
    </List>
  );

  const rows = useMemo(() => closureRows(closedKeys, parts), [closedKeys, parts]);
  const openedRows = useMemo(() => closureRows(openedKeys, openedParts), [openedKeys, openedParts]);
  // One list, each row with the map's own sign: marks to open first, then closed lifts and pistes.
  const changes = useMemo(() => {
    const order = ['lift', 'piste', 'other'];
    const closures = rows.map(({ key, keys, part }) => ({ key, keys, item: part ?? itemsByKey.get(key), part: !!part, opened: false }));
    closures.sort((a, b) => order.indexOf(a.item?.kind ?? groupOf(a.key)) - order.indexOf(b.item?.kind ?? groupOf(b.key)));
    return [...openedRows.map(({ key, keys, part }) => ({ key, keys, item: part, part: !!part && !!partlyOpened?.has(part.key), opened: true })), ...closures];
  }, [rows, openedRows, itemsByKey, partlyOpened]);
  const manualTotal = changes.length.toLocaleString(i18n.resolvedLanguage);
  // The resort's own report already opens on what is closed.
  const appliedClosures = localStatusTrial && !waitingForLiveStatus && !operatorReport && (
        <Box sx={{ mb: 0.75 }}>
          {collapsibleOperatorSummary ? (
            <Button
              size="small" color="inherit"
              aria-expanded={operatorSummaryOpen} aria-controls={operatorSummaryId}
              endIcon={operatorSummaryOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              onClick={() => setOperatorSummaryOpen(open => !open)}
              sx={{ textTransform: 'none', px: 0.5, minHeight: 44 }}
            >
              {t('liveStatus.appliedClosuresSummary', { count: reportedClosures.length })}
            </Button>
          ) : (
            <Typography variant="subtitle2">{t('statusTrial.operatorClosures')}</Typography>
          )}
          <Collapse id={operatorSummaryId} in={!collapsibleOperatorSummary || operatorSummaryOpen}>
            <Typography variant="caption" color="text.secondary">{t('statusTrial.manualPrecedence')}</Typography>
            {reportedList}
            {!reportedClosures.length && (
              <Typography variant="body2" color="text.secondary">{t('statusTrial.noOperatorClosures')}</Typography>
            )}
          </Collapse>
        </Box>
  );

  return (
    <Box>
      {operatorReport ? (
        <>
          <div ref={tabsStart} />
          <Box sx={{
            position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper', pb: 0.75,
            // The mobile sheet pads its scroller, and rows would show in that gap above the strip.
            '@media (max-width: 820px)': { top: '-10px', mt: '-10px', pt: '10px' },
            display: 'flex', alignItems: 'center', gap: 0.5,
          }}>
            <Tabs aria-label={t('app.closed.title')} value={view} variant="fullWidth"
              onChange={(_, next: 'report' | 'manual') => {
                setView(next);
                tabsStart.current?.scrollIntoView({ block: 'nearest' });
              }}
              sx={[panelTabsSx, { flex: 1, minWidth: 0, mb: 0 }]}>
              <Tab id={`${tabsId}-report`} aria-controls={reportPanelId} value="report" label={t('liveStatus.reportTab')} />
              <Tab id={`${tabsId}-manual`} aria-controls={manualPanelId} value="manual"
                label={t(changes.length ? 'closed.manualCount' : 'closed.manualTab', { total: manualTotal })} />
            </Tabs>
            {liveStatusRefresh && (
              <IconButton aria-label={t('statusPilot.refresh')} title={t('statusPilot.refresh')} disabled={liveStatusRefresh.busy}
                sx={{ width: 44, height: 44, flexShrink: 0, color: 'text.secondary' }}
                onClick={liveStatusRefresh.refresh}>
                {liveStatusRefresh.busy ? <CircularProgress size={16} color="inherit" aria-hidden /> : <RefreshIcon fontSize="small" />}
              </IconButton>
            )}
            {/* Keeps its width on the other tab, so the tabs don't move. */}
            {infoSlot === undefined && <Box ref={setRowSlot} sx={{ width: 44, flexShrink: 0 }} />}
          </Box>
          <Box id={reportPanelId} role="tabpanel" aria-labelledby={`${tabsId}-report`} hidden={manualActive} tabIndex={0}>
            <ReportInfoSlot value={manualActive ? null : infoSlot === undefined ? rowSlot : infoSlot}>{operatorReport}</ReportInfoSlot>
            <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.5 }}>
              {t('liveStatus.reportReadOnly')}
            </Typography>
          </Box>
        </>
      ) : (
        <>
          <PlanFeature compact label={t('closed.operatorStatus')} title={statusTitle} hint={statusHint} />
          {refreshButton}
          {appliedClosures}
        </>
      )}
      <Box hidden={!manualActive} {...(operatorReport && { id: manualPanelId, role: 'tabpanel', 'aria-labelledby': `${tabsId}-manual` })}>
      <Box sx={{ mt: operatorReport ? 0 : 1, mb: 1.25 }}>
        {!operatorReport && <Typography component="h3" variant="caption"
          sx={{ display: 'block', fontWeight: 700, color: 'text.secondary' }}>
          {t('closed.manualCount', { total: manualTotal })}
        </Typography>}
        <Box sx={theme => ({
          display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 0.75, mt: 0.75,
          '& .MuiButton-root': {
            minWidth: 0, minHeight: 44, lineHeight: 1.25, px: 0.75, fontWeight: 730, fontSize: '0.75rem',
            borderRadius: '9px', borderColor: 'divider', bgcolor: optionBPanelPalette[theme.palette.mode].soft,
            '&:not(.Mui-disabled)': { color: 'text.primary' },
            '&:hover': { bgcolor: optionBPanelPalette[theme.palette.mode].tint },
            '& .MuiButton-startIcon': { marginInline: '0 4px', color: optionBPanelPalette[theme.palette.mode].accent,
              '& > svg': { fontSize: 16 } },
          },
        })}>
          <Button size="small" variant="outlined" startIcon={<GondolaIcon />} disabled={!lifts.length} aria-haspopup="dialog"
            onClick={() => setPicker('lift')}>{t('closed.addLift')}</Button>
          <Button size="small" variant="outlined" startIcon={<DownhillSkiingIcon />} disabled={!runs.length} aria-haspopup="dialog"
            onClick={() => setPicker('piste')}>{t('closed.addRun')}</Button>
        </Box>
      </Box>
      {manualActive && picker && <ClosurePickerDialog key={picker} kind={picker} items={picker === 'lift' ? lifts : runs}
        closed={closed} onPick={onClose} onUnpick={key => onReopen([key])} onDone={() => setPicker(null)} />}

      {changes.length === 0 ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('closed.manualEmpty')}</Typography>
      ) : (
        <>
          <PlanRows>{changes.map(({ key, keys, item, part, opened }) => {
            const name = item?.label ?? tr(t, closureLabel(key));
            const kind = !item ? undefined : item.kind === 'piste' ? t(`color.${item.color ?? 'unknown'}`)
              : item.liftType ? t(`liftType.${item.liftType}`) : t('closed.groupLifts');
            return (
              <PlanRow compact key={key} leading={<ClosureLeading kind={(item?.kind ?? groupOf(key)) === 'lift' ? 'lift' : 'piste'} sign={opened ? 'opened' : 'closed'} />} label={<bdi>{name}</bdi>} trailing={false}
                detail={[t(opened ? 'closed.stateOpened' : 'closed.stateClosed'), part && t('closed.partOnly'), kind].filter(Boolean).join(' \u00b7 ')}
                onClick={() => onLocate(keys)}
                tools={<Button size="small" sx={[textActionSx, { minHeight: 44, me: 0.5, flexShrink: 0 }]}
                  onClick={() => opened ? onRemoveOpened?.(keys) : onReopen(keys)} aria-label={t('closed.undoItem', { name: bidiName(name) })}>
                  {t('closed.undo')}</Button>} />
            );
          })}</PlanRows>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mt: 0.5, minHeight: 38 }}>
            <Typography variant="caption" color="text.secondary">{t('terrain.dailyHelp')}</Typography>
            {changes.length > 1 && <Button size="small" sx={[textActionSx, { flexShrink: 0, me: 0.5 }]} onClick={onReopenAll}>{t('closed.undoAll')}</Button>}
          </Box>
        </>
      )}
      </Box>
    </Box>
  );
}
