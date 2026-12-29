import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { PisteColor, Preferences, SkillLevel, RouteType } from '../types/domain';
import { ALL_LIFT_TYPES } from '../config/defaults';
import { trueSpeedMps } from '../config/speedModel';
import {
  Alert, Box, Button, Chip, DialogContent, Stack, Typography,
} from '@mui/material';
import { PanelBackButton, PlanDialog, PlanRow, PlanRows, PlanRowValue } from './PlanSurfaces';
import { FilterColorDot, FilterDisclosure, FilterToggleRow, FilterValue } from './FilterControls';
import { GondolaIcon } from './GondolaIcon';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import DownhillSkiingIcon from '@mui/icons-material/DownhillSkiing';
import InsightsIcon from '@mui/icons-material/Insights';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import SpeedIcon from '@mui/icons-material/Speed';

const ROUTE_TYPES: RouteType[] = ['balanced', 'fastest', 'fewest_lifts', 'preferred', 'longest'];
const COLORS = ['green', 'blue', 'red', 'black'] as const;
type Color = (typeof COLORS)[number];
const SKILL_LEVELS: SkillLevel[] = ['cautious', 'average', 'advanced', 'expert'];
type Screen = 'overview' | 'route' | 'lifts' | 'speeds' | 'avoided';
type Picker = 'difficulty' | 'pace' | 'objective' | 'preferred';
const groupHeadingSx = {
  '&&': { m: 0, mb: 0.875, fontSize: '0.6875rem' },
  fontWeight: 760, lineHeight: 1.45, color: 'text.secondary',
} as const;
const rowIconSx = { fontSize: 18, flexShrink: 0 } as const;

interface Props {
  prefs: Preferences;
  onChange: (p: Preferences) => void;
  titleInShell?: boolean;
  onLiveStatusSettings?: () => void;
  avoidedTerrain?: { items: { key: string; label: string }[]; onRemove: (key: string) => void; canRemove: boolean };
  renderSpeeds?: (openByDefault: boolean) => ReactNode;
}

export function PreferencesPanel({ prefs, onChange, titleInShell = false, renderSpeeds, onLiveStatusSettings, avoidedTerrain }: Props) {
  const { t, i18n } = useTranslation();
  const [screen, setScreen] = useState<Screen>('overview');
  const [speedHelp, setSpeedHelp] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const moveFocus = useRef(false);
  const pickerTitleId = useId();
  const skierHeadingId = useId();
  const routingHeadingId = useId();
  const speedHelpId = useId();
  const difficulty = COLORS.indexOf(prefs.maxDifficulty as Color);
  const allowedColors = COLORS.slice(0, difficulty === -1 ? COLORS.length : difficulty + 1);
  const preferredColors = COLORS.filter(c => prefs.preferredColors.includes(c));
  const route = prefs.routeType ?? 'balanced';
  const liftCount = ALL_LIFT_TYPES.filter(type => prefs.allowedLiftTypes.includes(type)).length;
  const formatColors = (colors: readonly PisteColor[]) => new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language)
    .format(colors.map(c => t(`color.${c}`)));

  const change = <K extends keyof Preferences>(key: K, value: Preferences[K]) => onChange({ ...prefs, [key]: value });
  const setMaxDifficulty = (max: Color) => {
    const ceiling = COLORS.indexOf(max);
    const selected = COLORS.flatMap((c, i) => prefs.preferredColors.includes(c) ? [i] : []);
    // Lowering the ceiling clamps the band. Raising it extends the band only for a skier who already
    // preferred every colour allowed so far; a narrower taste stays as it was.
    const likedAll = allowedColors.every(color => prefs.preferredColors.includes(color));
    const last = likedAll && ceiling > difficulty ? ceiling : Math.min(selected[selected.length - 1], ceiling);
    const band = selected.length
      ? COLORS.slice(Math.min(selected[0], ceiling), last + 1)
      : prefs.preferredColors;
    onChange({ ...prefs, maxDifficulty: max, preferredColors: band });
  };
  const toggleColor = (color: Color) => {
    const index = allowedColors.indexOf(color);
    const selected = allowedColors.flatMap((c, i) => prefs.preferredColors.includes(c) ? [i] : []);
    if (!selected.length) return change('preferredColors', [color]);
    const first = selected[0];
    const last = selected[selected.length - 1];
    // Extend through any gap, or shrink from the nearer end. Keep at least one preferred color.
    if (index < first) change('preferredColors', allowedColors.slice(index, last + 1));
    else if (index > last) change('preferredColors', allowedColors.slice(first, index + 1));
    else if (first !== last) change('preferredColors', index - first <= last - index
      ? allowedColors.slice(index + 1, last + 1) : allowedColors.slice(first, index));
  };
  const setAllLifts = (enabled: boolean) => {
    // Bulk operations only affect the lift types exposed here, not legacy/non-ski lift entries.
    const other = prefs.allowedLiftTypes.filter(type => !ALL_LIFT_TYPES.includes(type));
    change('allowedLiftTypes', enabled ? [...ALL_LIFT_TYPES, ...other] : other);
  };
  const goTo = (next: Screen) => {
    moveFocus.current = true;
    setScreen(next);
  };
  const choose = (apply: () => void) => { apply(); setPicker(null); };
  const maxLabel = t(`color.${prefs.maxDifficulty}`);
  const speedLabel = t(`prefs.skill.${prefs.skillLevel}`);
  const liftTotals = { used: liftCount, total: ALL_LIFT_TYPES.length };
  const liftSummary = liftCount === ALL_LIFT_TYPES.length ? t('prefs.filters.allLifts')
    : t('prefs.liftTypes', liftTotals);
  const compactLiftSummary = t(liftCount === ALL_LIFT_TYPES.length ? 'prefs.filters.allShort' : 'prefs.filters.liftCount', liftTotals);
  const pickerLabel = picker && t({
    difficulty: 'prefs.filters.difficulty', pace: 'prefs.filters.pace', objective: 'prefs.filters.objective',
    preferred: 'prefs.filters.colors',
  }[picker]);
  const titles: Record<Screen, string> = {
    overview: t('prefs.chooseFilters'), route: t('prefs.filters.route'),
    lifts: t('prefs.filters.lifts'), speeds: t('speeds.title'), avoided: t('terrain.avoidedTitle'),
  };
  const previousScreen = screen === 'avoided' ? 'route' : 'overview';
  const backLabel = t('prefs.filters.backTo', { screen: titles[previousScreen] });
  const shellOverview = titleInShell && screen === 'overview';
  const focusScreen = (node: HTMLElement | null) => {
    if (node && moveFocus.current) { moveFocus.current = false; node.focus(); }
  };
  const selected = t('app.routes.selected');
  const pickItem = (label: string, active: boolean, onClick: () => void, leading?: ReactNode) => (
    <PlanRow key={label} label={label} leading={leading} pressed={active}
      trailing={active ? <FilterValue>{selected}</FilterValue> : false}
      onClick={onClick} />
  );

  return (
    <Stack spacing={1} ref={shellOverview ? focusScreen : undefined} tabIndex={shellOverview ? -1 : undefined}>
      {!shellOverview && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, borderBottom: 1, borderColor: 'divider', minHeight: 41 }}>
        {screen !== 'overview' && <PanelBackButton label={backLabel} onClick={() => goTo(previousScreen)} />}
        <Typography key={screen} component="h3" variant="subtitle1" tabIndex={-1} ref={focusScreen}
          sx={{ fontWeight: 700, fontSize: '1.0625rem', lineHeight: 1.2, letterSpacing: '-.025em' }}>{titles[screen]}</Typography>
      </Box>}
      {screen === 'overview' && (
        <Stack spacing={1.5} sx={{ pt: titleInShell ? 1.125 : 0 }}>
          <Box component="section" aria-labelledby={skierHeadingId}>
            <Box id={skierHeadingId} component="h3" sx={groupHeadingSx}>{t('prefs.filters.skier')}</Box>
            <PlanRows>
              <PlanRow compact leading={<DownhillSkiingIcon aria-hidden sx={rowIconSx} />} label={t('prefs.filters.difficulty')}
                trailing={<PlanRowValue chevron><Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <FilterColorDot color={prefs.maxDifficulty} />{maxLabel}
              </Box></PlanRowValue>} opensDialog onClick={() => setPicker('difficulty')} />
              <PlanRow compact leading={<SpeedIcon aria-hidden sx={rowIconSx} />} label={t('prefs.filters.pace')} trailing={<PlanRowValue chevron>{speedLabel}</PlanRowValue>}
                opensDialog onClick={() => setPicker('pace')} />
              {renderSpeeds && <PlanRow compact leading={<InsightsIcon aria-hidden sx={rowIconSx} />} label={t('speeds.title')} onClick={() => goTo('speeds')} />}
            </PlanRows>
          </Box>
          <Box component="section" aria-labelledby={routingHeadingId}>
            <Box id={routingHeadingId} component="h3" sx={groupHeadingSx}>{t('prefs.filters.routing')}</Box>
            <PlanRows>
              <PlanRow compact leading={<AltRouteIcon aria-hidden sx={rowIconSx} />} label={t('prefs.filters.routeShort')} onClick={() => goTo('route')} />
              <PlanRow compact leading={<PaletteOutlinedIcon aria-hidden sx={rowIconSx} />} label={t('prefs.filters.colors')}
                trailing={<PlanRowValue chevron><Box component="span" role="img" aria-label={formatColors(preferredColors)}
                  sx={{ display: 'inline-flex', alignItems: 'center', verticalAlign: 'middle', gap: 0.625 }}>
                  {preferredColors.map(c => <FilterColorDot key={c} color={c} size={12} />)}
                </Box></PlanRowValue>} opensDialog onClick={() => setPicker('preferred')} />
              <PlanRow compact label={t('prefs.filters.liftsShort')} leading={<GondolaIcon sx={rowIconSx} />}
                trailing={<PlanRowValue chevron>{compactLiftSummary}</PlanRowValue>} onClick={() => goTo('lifts')} />
            </PlanRows>
          </Box>
        </Stack>
      )}
      {screen === 'route' && (
        <>
          <PlanRows>
            <PlanRow label={t('prefs.filters.objective')} detail={`${t(`prefs.routeTypeLabel.${route}`)} · ${t(`prefs.routeTypeHelp.${route}`)}`}
              opensDialog onClick={() => setPicker('objective')} />
            <FilterToggleRow toggle label={t('prefs.preferSkiing')} checked={prefs.preferSkiing} onChange={v => change('preferSkiing', v)} />
            <FilterToggleRow toggle label={t('prefs.avoidBridges')} checked={prefs.avoidSyntheticBridges} onChange={v => change('avoidSyntheticBridges', v)} />
            {avoidedTerrain && <PlanRow label={t('terrain.avoidedTitle')} onClick={() => goTo('avoided')} />}
            {onLiveStatusSettings && <PlanRow label={t(prefs.useLiveStatus ? 'liveStatus.shortcutOn' : 'liveStatus.shortcutOff')}
              opensDialog onClick={onLiveStatusSettings} />}
          </PlanRows>
          <Alert severity="warning" sx={{ borderRadius: '9px', py: 0, px: 1.25 }}>
            {!prefs.allowOffPiste && <>{t('prefs.filters.offPisteDisabled', { defaultValue: 'Off-piste routes are disabled.' })} </>}
            {t('prefs.filters.offPisteWarning')}
          </Alert>
          <PlanRows>
            <FilterToggleRow toggle label={t('prefs.allowOffPiste')} checked={prefs.allowOffPiste} onChange={v => change('allowOffPiste', v)} />
          </PlanRows>
        </>
      )}
      {screen === 'lifts' && (
        <>
          <Typography variant="caption" color="text.secondary" aria-live="polite">{liftSummary}</Typography>
          <PlanRows>
            {ALL_LIFT_TYPES.map(type => (
                <FilterToggleRow key={type} label={t(`liftType.${type}`)} checked={prefs.allowedLiftTypes.includes(type)}
                  onChange={checked => change('allowedLiftTypes', checked
                    ? [...prefs.allowedLiftTypes, type] : prefs.allowedLiftTypes.filter(value => value !== type))} />
            ))}
          </PlanRows>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Button variant="outlined" size="small" onClick={() => setAllLifts(true)}>{t('prefs.filters.selectAll')}</Button>
            <Button variant="outlined" color="inherit" size="small" onClick={() => setAllLifts(false)}>{t('prefs.filters.clearSelection')}</Button>
          </Box>
        </>
      )}
      {screen === 'speeds' && renderSpeeds?.(true)}
      {screen === 'avoided' && avoidedTerrain && <>
        <Typography variant="caption" color="text.secondary">{t('terrain.avoidedHelp')}</Typography>
        {avoidedTerrain.items.length ? <PlanRows>{avoidedTerrain.items.map(item => (
          <PlanRow compact key={item.key} label={<bdi>{item.label}</bdi>} tools={
            <Button size="small" disabled={!avoidedTerrain.canRemove} sx={{ minHeight: 44 }} aria-label={t('terrain.removeNamed', { name: item.label })}
              onClick={() => avoidedTerrain.onRemove(item.key)}>{t('terrain.remove')}</Button>
          } />
        ))}</PlanRows> : <Typography variant="body2">{t('terrain.empty')}</Typography>}
      </>}
      <PlanDialog open={picker !== null} onClose={() => setPicker(null)} id={pickerTitleId} title={pickerLabel ?? ''}>
        <DialogContent dividers sx={{ px: 1.75, py: 1.5 }}>
          {picker === 'preferred' && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>{t('prefs.filters.colorHelp')}</Typography>
          )}
          <PlanRows>
            {picker === 'difficulty' && COLORS.map(c => pickItem(t(`color.${c}`), c === prefs.maxDifficulty,
              () => choose(() => setMaxDifficulty(c)), <FilterColorDot color={c} />))}
            {picker === 'pace' && SKILL_LEVELS.map(skill => pickItem(t(`prefs.skill.${skill}`), skill === prefs.skillLevel,
              () => choose(() => change('skillLevel', skill))))}
            {picker === 'objective' && ROUTE_TYPES.map(type => pickItem(t(`prefs.routeTypeLabel.${type}`), type === route,
              () => choose(() => change('routeType', type))))}
            {picker === 'preferred' && allowedColors.map(c => (
                <FilterToggleRow key={c} label={t(`color.${c}`)} leading={<FilterColorDot color={c} />}
                  checked={prefs.preferredColors.includes(c)} onChange={() => toggleColor(c)} />
            ))}
          </PlanRows>
          {picker === 'pace' && <Box sx={{ mt: 1 }}>
            <FilterDisclosure compact label={t('prefs.speedHelpLink')} open={speedHelp} id={speedHelpId} onToggle={() => setSpeedHelp(v => !v)}>
              <Typography variant="caption" color="text.secondary">{t('prefs.speedHelpBody')}</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.75 }}>
                {COLORS.map(c => <Chip key={c} size="small" variant="outlined"
                  label={t('prefs.speedChip', { color: t(`color.${c}`), value: Math.round(trueSpeedMps(c, prefs.skillLevel) * 3.6) })} />)}
              </Box>
              {prefs.useMeasuredSpeeds && <Typography variant="caption" color="text.secondary">{t('prefs.usingMeasured')}</Typography>}
            </FilterDisclosure>
          </Box>}
        </DialogContent>
      </PlanDialog>
    </Stack>
  );
}
