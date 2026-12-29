import { useId, useMemo, useRef, useState } from 'react';
import type { Theme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { closureLabel, type ClosableItem } from '../routing/closures';
import { tr } from '../utils/text';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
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
import { PlanDialog, PlanFeature } from './PlanSurfaces';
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
  onReopen: (key: string) => void;
  onReopenAll: () => void;
  onLocate: (key: string) => void;
  liveStatusRefresh?: { refresh: () => void; busy: boolean };
  operatorReport?: ReactNode;
  reportedClosures?: readonly { id: string; name: string; kind: 'lift' | 'piste'; state?: string }[];
  localStatusTrial?: boolean;
  liveStatusApplied?: boolean;
  waitingForLiveStatus?: boolean;
}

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
  const helpId = useId();
  const [search, setSearch] = useState('');
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(i18n.resolvedLanguage);
  const terms = normalize(search).trim().split(/\s+/);
  const matching = items.filter(item => terms.every(term => normalize(item.label).includes(term)));
  return (
    <PlanDialog open id={titleId} title={t(kind === 'lift' ? 'closed.addLift' : 'closed.addRun')} onClose={onDone} descriptionId={helpId}>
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
      <DialogActions disableSpacing sx={{ display: 'grid', px: 1.75, gap: 0.75 }}>
        <Typography id={helpId} variant="caption" color="text.secondary">
          {t('closed.pickerHelp')}
        </Typography>
        <Button variant="contained" fullWidth onClick={onDone}>{t('common.done')}</Button>
      </DialogActions>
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
  closedKeys, resortName, closable, onClose, onReopen, onReopenAll, onLocate,
  liveStatusRefresh, operatorReport,
  reportedClosures = [], localStatusTrial = false, liveStatusApplied = false, waitingForLiveStatus = false,
}: Props) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<'report' | 'manual'>('report');
  const [operatorSummaryOpen, setOperatorSummaryOpen] = useState(false);
  const [picker, setPicker] = useState<'lift' | 'piste' | null>(null);
  const operatorSummaryId = useId();
  const tabsId = useId();
  const tabsStart = useRef<HTMLDivElement>(null);
  const manualActive = !operatorReport || view === 'manual';
  const manualPanelId = `${tabsId}-manual-panel`;
  const reportPanelId = `${tabsId}-report-panel`;
  const collapsibleOperatorSummary = !!(operatorReport || liveStatusRefresh) && reportedClosures.length > 0;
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
          <Chip size="small" variant="outlined" color={item.state === 'partial' || item.state === 'preparation' ? 'warning' : 'error'}
            label={t(item.state === 'partial' ? 'madonnaPilot.partialOpen'
              : item.state === 'preparation' ? 'statusReport.preparation' : 'statusPilot.state.closed')} />
        </ListItem>
      ))}
    </List>
  );

  // Keep the manual closures together, rather than separating lifts and pistes into their own tabs.
  const groups = useMemo(() => ([
    { id: 'lift' as const, title: t('closed.groupLifts'), keys: closedKeys.filter((k) => groupOf(k) === 'lift') },
    { id: 'piste' as const, title: t('closed.groupRuns'), keys: closedKeys.filter((k) => groupOf(k) === 'piste') },
    { id: 'other' as const, title: t('closed.groupOther'), keys: closedKeys.filter((k) => groupOf(k) === 'other') },
  ].filter((g) => g.keys.length)), [closedKeys, t]);
  const manualTotal = closedKeys.length.toLocaleString(i18n.resolvedLanguage);
  const appliedClosures = localStatusTrial && !waitingForLiveStatus && (!operatorReport || liveStatusApplied) && (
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
                label={t(closedKeys.length ? 'closed.manualCount' : 'closed.manualTab', { total: manualTotal })} />
            </Tabs>
            {liveStatusRefresh && (
              <IconButton aria-label={t('statusPilot.refresh')} title={t('statusPilot.refresh')} disabled={liveStatusRefresh.busy || manualActive}
                sx={{ width: 44, height: 44, flexShrink: 0, color: 'text.secondary', visibility: manualActive ? 'hidden' : 'visible' }}
                onClick={liveStatusRefresh.refresh}>
                {liveStatusRefresh.busy ? <CircularProgress size={16} color="inherit" aria-hidden /> : <RefreshIcon fontSize="small" />}
              </IconButton>
            )}
          </Box>
          <Box id={reportPanelId} role="tabpanel" aria-labelledby={`${tabsId}-report`} hidden={manualActive} tabIndex={0}>
            {operatorReport}
            {appliedClosures}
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
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
          {t('terrain.dailyHelp')}
        </Typography>
      </Box>
      {manualActive && picker && <ClosurePickerDialog key={picker} kind={picker} items={picker === 'lift' ? lifts : runs}
        closed={closed} onPick={onClose} onUnpick={onReopen} onDone={() => setPicker(null)} />}

      {closedKeys.length === 0 ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('closed.manualEmpty', {
          defaultValue: 'No manual closures. This does not confirm that terrain is open.',
        })}</Typography>
      ) : (
        <>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 0.5 }}>
            <Button size="small" sx={textActionSx} onClick={onReopenAll}>{t(localStatusTrial ? 'statusTrial.clearManual' : 'closed.reopenAll')}</Button>
          </Box>
          <List dense disablePadding sx={{ bgcolor: 'var(--panel2, var(--mui-palette-action-hover))', borderRadius: '12px', overflow: 'hidden' }}>
            {groups.map((g) => [
              // A lone group would be a header stating what the only section is - pure noise.
              groups.length > 1 ? (
                <ListSubheader
                  key={`h-${g.id}`}
                  disableGutters
                  disableSticky
                  sx={{ bgcolor: 'transparent', px: 1.25, pt: 0.5, lineHeight: 1.8, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '.04em' }}
                >
                  {g.title}
                </ListSubheader>
              ) : null,
              ...g.keys.map((key) => {
                const item = itemsByKey.get(key);
                return (
                  <ListItem key={key} disablePadding divider sx={{ gap: 0.25, pe: 0.5 }}>
                    <ListItemButton component="button" type="button" sx={{
                      borderRadius: 1, minWidth: 0, textAlign: 'start', py: 1, px: 1.25,
                      '& .MuiTypography-body2': { fontSize: '0.8125rem', fontWeight: 710, lineHeight: 1.45 },
                      '& .MuiTypography-caption': { fontSize: '0.6875rem', lineHeight: 1.45, color: 'text.secondary' },
                    }}
                      onClick={() => onLocate(key)} title={t('common.showOnMap')}>
                      {item ? <ClosureItemLabel item={item} /> : (
                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{tr(t, closureLabel(key))}</Typography>
                      )}
                    </ListItemButton>
                    <Button size="small" sx={[textActionSx, { minHeight: 44 }]} onClick={() => onReopen(key)}
                      title={t('closed.reopen')} aria-label={t('closed.reopenItem', {
                        name: bidiName(item?.label ?? tr(t, closureLabel(key))), defaultValue: 'Reopen {{name}}',
                      })}>{t('closed.reopenAction', { defaultValue: 'Reopen' })}</Button>
                  </ListItem>
                );
              }),
            ])}
          </List>
        </>
      )}
      </Box>
    </Box>
  );
}
