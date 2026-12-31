import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { DisplayStep, TextRef } from '../types/domain';
import type { LivePosition } from '../hooks/useLiveLocation';
import type { NavigationVoiceStatus } from '../hooks/useNavigationVoice';
import { posAtS, type RoutePath, type Snap, type TurnDir } from '../routing/navigation';
import { nextPreviewSkip } from '../routing/previewPlayback';
import type { PreviewCommand } from '../routing/lockedPreview';
import { tr, SHIELD_SLOT } from '../utils/text';
import { fmtClock } from '../utils/format';
import { COLOR_HEX as NAV_COLOR_HEX } from './navChip';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Slider from '@mui/material/Slider';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import ScienceIcon from '@mui/icons-material/Science';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import ReplayIcon from '@mui/icons-material/Replay';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import TurnSlightLeftIcon from '@mui/icons-material/TurnSlightLeft';
import TurnSlightRightIcon from '@mui/icons-material/TurnSlightRight';
import StraightIcon from '@mui/icons-material/Straight';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import CloseIcon from '@mui/icons-material/Close';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ScheduleIcon from '@mui/icons-material/Schedule';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import GpsNotFixedIcon from '@mui/icons-material/GpsNotFixed';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import { GondolaIcon } from './GondolaIcon';
import CircularProgress from '@mui/material/CircularProgress';

interface StepInfo {
  current?: DisplayStep;
  next?: DisplayStep;
  distToNextM: number;
  turn?: TurnDir;
}

export interface SimulatedPosition extends LivePosition {
  path: RoutePath;
  snap: Snap;
  advanceMps: number;
  previewJump?: boolean;
}

function simulatedPosition(path: RoutePath, s: number, speed: number, advanceMps: number): SimulatedPosition | null {
  const snap = posAtS(path, s);
  return snap && { path, snap, advanceMps, lon: snap.lon, lat: snap.lat, accuracy: 5, heading: snap.bearing, speed, ts: Date.now() };
}

interface Props {
  step?: StepInfo;
  /** Actual snapped leg, since the display step can group a lift with its ski-out connector. */
  legKind?: DisplayStep['kind'];
  remaining?: { distM: number; timeS: number };
  etaClock?: string;
  speedMps?: number | null;
  offRoute: boolean;
  waiting: boolean;
  /** A confirmed live arrival for this route; a missing next turn is not confirmation. */
  arrived?: boolean;
  destinationLabel?: string;
  voice?: {
    status: NavigationVoiceStatus;
    menuId: string;
    menuOpen: boolean;
    openMenu: (anchor: HTMLElement) => void;
    restartPreview: () => void;
  };
  /** A lift ahead the skier may miss. */
  closing?: { title: string; detail?: string; missed: boolean; onDismiss: () => void };
  onExit: () => void;
  onReviewRoute?: () => void;
  onReroute: () => void;
  routeWarning?: TextRef;
  rerouting?: boolean;
  canReroute?: boolean;
  rerouteUnavailable?: string;
  nativePreview?: { s: number; skipBoundary?: number; playing: boolean; busy: boolean; control: (command: PreviewCommand, factor?: number) => void };
  /**
   * GPS simulator. Shown to end users only in Preview mode (`preview: true`), which App offers when
   * navigation cannot work for real — no fix, or a fix far from the resort. In DEV it is always
   * available with the raw scrub controls, because that is what it was built for.
   */
  sim?: {
    path: RoutePath | null;
    onSim: (p: SimulatedPosition | null) => void;
    preview?: boolean;
    /** Modelled pace for the leg being played: see App's `simPace`. */
    pace?: { advanceMps: number; displayMps: number };
    /** Step boundaries, for "skip to next turn". See `stepTransitions`. */
    transitions?: { s: number; lenM: number }[];
  };
}

function fmtDist(m: number, t: TFunction): string {
  return m >= 1000
    ? t('units.km', { value: (m / 1000).toFixed(1) })
    : t('units.m', { value: Math.round(m / 10) * 10 });
}
/**
 * Distance to the next manoeuvre, split into number and unit so the banner can set them at
 * different sizes - the Waze idiom, where the number is the biggest thing on screen and the unit
 * is a small tag under it. Rounded exactly like `fmtDist` so the two never disagree.
 */
function splitDist(m: number, t: TFunction): { value: string; unit: string } {
  return m >= 1000
    ? { value: (m / 1000).toFixed(1), unit: t('units.short.km') }
    : { value: String(Math.round(m / 10) * 10), unit: t('units.short.metre') };
}
function fmtTime(s: number, t: TFunction): string {
  const min = Math.round(s / 60);
  return min >= 60
    ? t('units.hourMin', { hours: Math.floor(min / 60), minutes: min % 60 })
    : t('units.min', { value: min });
}
/**
 * Banner text for a step, with the piste shield rendered INSIDE the sentence.
 *
 * Uses `labelBadge`, which drops the colour and puts `SHIELD_SLOT` where the slope number belongs
 * — so "Ski [89] Nambino" instead of an "89" shield sitting outside "Ski 89 · Nambino", which said
 * the number twice. The split is on the sentinel, never on a fixed offset or a word: the catalogue
 * owns the word order, and stripping display prose with a regex has bitten this file before.
 *
 * Lift steps use the same slot for the gondola. A step with no slot falls back to badge-then-text.
 */
function stepNodes(t: TFunction, st: DisplayStep | undefined, big?: boolean): ReactNode {
  if (!st) return '—';
  const text = tr(t, st.labelBadge);
  const i = text.indexOf(SHIELD_SLOT);
  if (i < 0) return <><StepBadge step={st} big={big} /> {text}</>;
  // Trim the catalogue's spaces around the slot and let the badge's own symmetric margins do the
  // spacing. A literal space on one side plus `margin-inline-end` on the other made the shield hug
  // the verb it follows instead of sitting between two words.
  const before = text.slice(0, i).replace(/\s+$/, '');
  const after = text.slice(i + SHIELD_SLOT.length).replace(/^\s+/, '');
  return <>{before}<StepBadge step={st} big={big} inline />{after}</>;
}

/**
 * Banner font size for a label of this length.
 *
 * A mapped name is data, not copy, and some of them are long ("Tapis Roulant Grostè Express -
 * Fortini"). Clamping to a fixed size and ellipsing hides the one fact the banner exists to
 * carry, so the type shrinks instead - the instruction stays whole and the card stays one height.
 */
function bannerFont(len: number): number {
  if (len > 46) return 14;
  if (len > 32) return 16;
  return 18;
}

const COLOR_HEX = NAV_COLOR_HEX;
/**
 * Background for the WHOLE nav overlay - manoeuvre banner, ETA card and speed dial alike. Fixed,
 * not a theme token: these read over the map tiles, which do not change with the theme, so tying
 * them to the light panel colour would make them unreadable in exactly the conditions (bright snow)
 * they are most needed. The overlay was previously half-converted - the banner fixed, the card and
 * the dial following `background.paper` - which in light mode left one dark card beside a white one.
 * Defined in App.css so the CSS-styled dial shares the one definition.
 */
const NAV_BAR_BG = 'var(--nav-bar)';
/** Secondary text on the same background. Replaces `text.secondary`, which inverts with the theme. */
const NAV_BAR_MUTED = 'rgba(255,255,255,0.72)';
const NAV_BAR_LINE = '1px solid rgba(255,255,255,0.28)';
const NAV_ICON_SX = {
  color: 'inherit',
  '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.15)' },
  '&.Mui-disabled': { color: 'rgba(255,255,255,0.35)' },
} as const;

/**
 * Which way the route swings at the upcoming transition, drawn as a Waze-style manoeuvre arrow.
 *
 * This is the one element that says "this is ahead of you, not around you" without words, which is
 * why it leads the banner rather than the run's colour shield.
 *
 * Only three glyphs, and the turning pair are the *slight* ones - an arrow that goes up and then
 * bends. A square 90-degree glyph reads as an instruction to turn at a junction, which is not what
 * a piste does; the run simply bends, and the arrow only has to say which side.
 */
function TurnArrow({ turn }: { turn?: TurnDir }) {
  const sx = { fontSize: 28 } as const;
  if (turn === 'left') return <TurnSlightLeftIcon sx={sx} />;
  if (turn === 'right') return <TurnSlightRightIcon sx={sx} />;
  return <StraightIcon sx={sx} />;
}
/** First slope number in a run's mapped name ("50 · Ruggenhof" -> "50"), or null. */
function pisteNumber(name?: string): string | null {
  const m = name?.match(/(\d+)/);
  return m ? m[1] : null;
}
/** Waze-style piste "shield": colored badge with the slope number, a colored difficulty dot
 * when the piste has no number (common — many resorts don't number pistes), or a lift glyph. */
function StepBadge({ step, big, inline }: { step?: DisplayStep; big?: boolean; inline?: boolean }) {
  const { t } = useTranslation();
  if (!step) return null;
  const cls = `pbadge${big ? ' big' : ''}${inline ? ' inline' : ''}`;
  if (step.kind === 'lift') return <span className={`${cls} lift`} title={t('nav.liftBadge')}><GondolaIcon sx={{ width: '1em', height: '1em' }} /></span>;
  if (step.kind === 'connector') return null;
  const bg = COLOR_HEX[step.color ?? 'unknown'] ?? COLOR_HEX.unknown;
  const num = step.ref ?? pisteNumber(step.name);
  if (num) return <span className={cls} style={{ background: bg }}>{num}</span>;
  return <span className={`${big ? 'pdot big' : 'pdot'}${inline ? ' inline' : ''}`} style={{ background: bg }} title={step.color ? t(`color.${step.color}`) : t('nav.runBadge')} />;
}

export function NavOverlay({
  step, legKind, remaining, etaClock, speedMps, offRoute, waiting, voice, onExit, onReroute, sim, nativePreview,
  arrived, destinationLabel, routeWarning, rerouting = false, canReroute = true, rerouteUnavailable, onReviewRoute, closing,
}: Props) {
  const { t, i18n } = useTranslation();
  // The bottom bar is pinned to the physical corners in EVERY language (see the split-corner
  // comment below), so the two elements need a direction-aware `flexDirection` rather than the
  // inherited RTL row order. `direction: 'ltr'` is NOT an option: stylis-plugin-rtl rewrites it
  // to `rtl` and produces the exact opposite of what it says.
  const rtl = i18n.dir() === 'rtl';
  const preview = !!sim?.preview;
  const voiceNotice = voice?.status === 'retry' ? t('nav.voice.needsRetry')
    : voice?.status === 'starting' ? t('nav.voice.starting') : undefined;
  // Simulator state. DEV picks an absolute speed in metres per second from a slider, because that
  // is what the tool was built for. Preview instead picks a MULTIPLE of the skier's own modelled
  // pace, so "Normal" plays the route back at the speed the planner costed it at and the speed
  // circle shows the number a real run would show. A fixed 12 m/s dial is what made a red run
  // read 43 km/h for a skier whose model says 33.
  const [webProgress, setWebProgress] = useState<{ path: RoutePath; preview: boolean; s: number }>();
  const [webSkipBoundary, setWebSkipBoundary] = useState<number>();
  const [webPlaying, setPlaying] = useState(false);
  const path = sim?.path;
  const webS = webProgress && webProgress.path === path && webProgress.preview === preview ? webProgress.s : 0;
  const simS = nativePreview?.s ?? webS;
  const playing = nativePreview?.playing ?? webPlaying;
  const reviewRequired = !!routeWarning;
  const nativePlayback = !!nativePreview;
  const totalM = path?.totalM ?? 0;
  const atPlaybackEnd = totalM > 0 && Number.isFinite(simS) && simS >= totalM;
  const previewFinished = preview && !playing && !nativePreview?.busy && atPlaybackEnd;
  // A blocked/off-route state takes precedence even if a playback or arrival signal is present.
  const completion = reviewRequired || offRoute || rerouting ? null : previewFinished ? 'preview' : !preview && arrived ? 'live' : null;
  const active = !reviewRequired && !offRoute && !rerouting && !waiting && !completion;
  // Use the planned lift action: a snap at a boarding point is not proof of being aboard.
  const lift = active && (legKind ?? step?.current?.kind) === 'lift' ? step?.current : undefined;
  const maneuver = lift ?? step?.next;
  const distance = active && step && step.distToNextM > 5 ? splitDist(step.distToNextM, t) : null;
  useEffect(() => { if (reviewRequired || rerouting) setPlaying(false); }, [reviewRequired, rerouting]);
  const [speed, setSpeed] = useState(12); // m/s (DEV)
  const [factor, setFactor] = useState(1); // x modelled pace (Preview)
  const pace = sim?.pace;
  const advanceMps = preview && pace ? pace.advanceMps * factor : speed;
  const displayMps = preview && pace ? pace.displayMps * factor : speed;

  // For short Preview steps land inside the approach, not on its opening boundary, where
  // posAtS would resolve to the previous leg and give the voice the wrong turn.
  const lastSkipBoundary = nativePreview ? nativePreview.skipBoundary : webSkipBoundary;
  const nextSkip = useMemo(() => nextPreviewSkip(sim?.transitions ?? [], simS, preview, lastSkipBoundary),
    [sim?.transitions, simS, preview, lastSkipBoundary]);
  const skipTurn = () => {
    if (!nextSkip || !sim?.path || reviewRequired || rerouting || nativePreview?.busy) return;
    if (nativePreview) { nativePreview.control('skip', factor); return; }
    setWebProgress({ path: sim.path, preview, s: nextSkip.target });
    setWebSkipBoundary(nextSkip.boundary);
    const p = simulatedPosition(sim.path, nextSkip.target, playing ? displayMps : 0, playing ? advanceMps : 0);
    if (p) sim.onSim({ ...p, previewJump: preview });
  };
  const resetPlayback = () => {
    if (!sim) return;
    if (nativePreview) { nativePreview.control('reset'); return; }
    setPlaying(false);
    setWebProgress(undefined);
    setWebSkipBoundary(undefined);
    if (preview) voice?.restartPreview();
    // Keep the simulated fix at the start rather than returning to "Waiting for location".
    sim.onSim(preview && path ? simulatedPosition(path, 0, 0, 0) : null);
  };

  // Publish where the manoeuvre card ENDS, so the map's own controls (Layers, Legend) can sit level
  // with the simulation chip beside it rather than below the whole overlay.
  //
  // Two things are deliberate. It is measured, not assumed: the card is one to three lines depending
  // on how long the run's name is, so a constant would be wrong most of the time. And it publishes
  // the card's BOTTOM EDGE relative to its offset parent, not its height - reconstructing the edge
  // from a height means adding back the overlay's own top inset, which is an assumption about a
  // layout constant living in another component, and it is silently wrong the moment either side is
  // repadded. `.map-shell` and `.map-wrap` are both `position: relative` and coincide, so the
  // resulting y is in the same frame the map's controls are positioned in.
  const bannerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = bannerRef.current;
    const root = document.documentElement;
    if (!el) return;
    const publish = () => {
      const parent = el.offsetParent as HTMLElement | null;
      const top = parent ? parent.getBoundingClientRect().top : 0;
      root.style.setProperty('--nav-banner-h', `${Math.round(el.getBoundingClientRect().bottom - top)}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    window.addEventListener('resize', publish);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', publish);
      root.style.removeProperty('--nav-banner-h');
    };
  }, []);


  // Seed Preview at the route start so guidance doesn't wait for playback.
  useEffect(() => {
    setPlaying(false);
    setWebProgress(undefined);
    setWebSkipBoundary(undefined);
    if (!preview || !sim?.path) return;
    sim.onSim(simulatedPosition(sim.path, 0, 0, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, sim?.path]);

  useEffect(() => {
    if (!playing || !sim || !path || reviewRequired || nativePlayback) return;
    const dt = 0.5;
    const id = window.setInterval(() => {
      const ns = Math.min(path.totalM, simS + advanceMps * dt);
      setWebProgress({ path, preview, s: ns });
      const p = simulatedPosition(path, ns, displayMps, advanceMps);
      if (p) sim.onSim(p);
      if (ns >= path.totalM) setPlaying(false);
    }, dt * 1000);
    return () => window.clearInterval(id);
  }, [playing, advanceMps, displayMps, sim, path, preview, simS, reviewRequired, nativePlayback]);

  return (
    <>
      <Box
        sx={{
          position: 'absolute', left: 0, right: 0, top: 0, zIndex: 5,
          display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none',
          px: 1, pt: 1,
          // On desktop there is width to spare, so the card gives it back to the map's own controls
          // rather than displacing them: it is capped narrower and the gutters are SYMMETRIC, both
          // sized to clear the wider of the two columns (Layers/Legend at left, the Fab column at
          // right). Reserving only what each side actually needs would centre the card in the free
          // space rather than on the map, and it read as visibly off-centre. Phones have no such
          // room, which is why the controls drop below the card there instead (see MapView).
          '@media (min-width: 821px)': { px: '260px' },
        }}
      >
        {/* Measured as one block, so the map's own buttons also clear the closing notice. */}
        <Box ref={bannerRef} sx={{ width: '100%', maxWidth: 620, '@media (min-width: 821px)': { maxWidth: 460 } }}>
        <Paper
          elevation={8}
          sx={{
            pointerEvents: 'auto', width: '100%',
            borderRadius: 3, overflow: 'hidden', border: NAV_BAR_LINE,
            bgcolor: reviewRequired || (offRoute && !rerouting) ? '#8d252c' : NAV_BAR_BG,
            color: '#fff',
          }}
        >
          <Box sx={{ px: 1.25, py: 0.875, minHeight: 62, display: 'flex', alignItems: 'center', gap: 1.25 }}>
            {active && (!lift || distance) && (
              // The row mirrors with the text, but the SVG turn path remains physical.
              <Box sx={{
                display: 'grid', justifyItems: 'center', alignContent: 'center', minWidth: 68, flexShrink: 0,
                borderInlineEnd: '1px solid rgba(255,255,255,0.24)', paddingInlineEnd: 0.75,
              }}>
                {!lift && <TurnArrow turn={step?.turn} />}
                {distance && (
                  <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.4, whiteSpace: 'nowrap' }}>
                    <Typography className="num-hero" sx={{ fontWeight: 900, fontSize: 24, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
                      {distance.value}
                    </Typography>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: NAV_BAR_MUTED }}>{distance.unit}</Typography>
                  </Box>
                )}
              </Box>
            )}
            {!active && (
              <Box aria-hidden="true" sx={{
                display: 'grid', placeItems: 'center', width: 36, height: 36, flexShrink: 0,
                bgcolor: 'rgba(255,255,255,0.13)', borderRadius: 2,
                color: completion === 'preview' ? 'var(--sim)' : 'inherit',
              }}>
                {reviewRequired ? <WarningAmberIcon fontSize="small" />
                  : rerouting ? <CircularProgress color="inherit" size={19} />
                  : offRoute ? <WarningAmberIcon fontSize="small" />
                  : completion === 'preview' ? <ScienceIcon fontSize="small" />
                  : completion ? <FlagOutlinedIcon fontSize="small" /> : <GpsNotFixedIcon fontSize="small" />}
              </Box>
            )}
            <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
              role={reviewRequired || (offRoute && !rerouting) ? 'alert' : !active ? 'status' : undefined}
            >
              <Typography sx={{
                fontWeight: 800, lineHeight: 1.25, textAlign: 'center',
                fontSize: active && maneuver ? bannerFont(tr(t, maneuver.labelBadge).length) : 18,
              }}>
                {routeWarning ? t('statusTrial.navReviewShort')
                  : rerouting ? t('nav.rerouting')
                  : offRoute ? t('nav.offRoute')
                  : completion === 'live' ? t('nav.android.notification.arrived')
                  : completion === 'preview' ? t('preview.finished')
                  : waiting ? t('nav.waitingLocation')
                  : maneuver ? stepNodes(t, maneuver, true) : t('nav.arriveAtDestination')}
              </Typography>
              {!active && (completion !== 'live' || destinationLabel) && (
                <Typography component="div" variant="body2" sx={{ color: NAV_BAR_MUTED, fontWeight: 600, mt: 0.25 }}>
                  {routeWarning ? tr(t, routeWarning)
                    : rerouting ? t('nav.reroutingHint')
                    : offRoute ? t('nav.offRouteHint')
                    : completion === 'live' ? destinationLabel && <bdi>{destinationLabel}</bdi>
                    : completion === 'preview' ? t('preview.simulationNotice')
                    : waiting ? t('nav.waitingLocationHint')
                    : null}
                </Typography>
              )}
            </Box>
            {voice && (
              <Tooltip title={voiceNotice ?? t('nav.voice.settings')}>
                <IconButton
                  aria-label={t('nav.voice.settings')}
                  aria-description={voiceNotice}
                  aria-haspopup="menu"
                  aria-expanded={voice.menuOpen}
                  aria-controls={voice.menuOpen ? voice.menuId : undefined}
                  onClick={(e) => voice.openMenu(e.currentTarget)}
                  sx={{ ...NAV_ICON_SX, width: 44, height: 44, flexShrink: 0, color: voice.status !== 'off' || offRoute ? '#fff' : NAV_BAR_MUTED }}
                >
                  {voice.status === 'starting' ? <HourglassEmptyIcon />
                    : voice.status === 'ready' ? <VolumeUpIcon /> : <VolumeOffIcon />}
                </IconButton>
              </Tooltip>
            )}
          </Box>
        </Paper>
        {closing && active && (
          <Paper elevation={6} role="status" sx={{
            pointerEvents: 'auto', mt: 0.75, display: 'flex', alignItems: 'center', gap: 1, borderRadius: 2.5,
            paddingInlineStart: 1.25, bgcolor: closing.missed ? '#431d22' : '#3a2e14', color: '#fff',
            border: `1px solid ${closing.missed ? '#a3434b' : '#8a6a1f'}`,
            '& .closing-title, & > svg:first-of-type': { color: closing.missed ? '#ffb3b3' : '#ffd166' },
          }}>
            <ScheduleIcon aria-hidden sx={{ fontSize: 18, flexShrink: 0 }} />
            <Typography component="div" variant="body2" sx={{ flex: 1, minWidth: 0, py: 0.75, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
              <Box component="span" className="closing-title" sx={{ fontWeight: 800 }}>{closing.title}</Box>
              {closing.detail && <Box component="span"> · {closing.detail}</Box>}
            </Typography>
            <IconButton aria-label={t('common.dismiss')} onClick={closing.onDismiss} sx={{ ...NAV_ICON_SX, width: 40, height: 40, flexShrink: 0 }}>
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Paper>
        )}
        </Box>

        {/* Non-dismissable: a simulated position must never be mistakable for a real one. */}
        {preview && (
          <Paper
            elevation={6}
            sx={{
              pointerEvents: 'none', mt: 0.75, px: 0.9, py: 0.15, borderRadius: 5,
              bgcolor: 'var(--sim)', color: '#1a1200', display: 'flex', alignItems: 'center', gap: 0.4,
            }}
          >
            <ScienceIcon sx={{ fontSize: 13 }} />
            <Typography sx={{ fontWeight: 700, fontSize: 10.5, letterSpacing: 0.1, lineHeight: 1.4 }}>
              {t('preview.banner')}
            </Typography>
          </Paper>
        )}
      </Box>

      {/* Bottom: ETA + speed + actions bar (plus the dev simulator strip above it). */}
      <Box
        sx={{
          position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 6,
          px: 1.25, pt: 1.25, pb: 'calc(10px + env(safe-area-inset-bottom, 0px))',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, pointerEvents: 'none',
        }}
      >
        {sim && (
          <Paper
            elevation={4}
            sx={{
              pointerEvents: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center',
              // Tighter than the cards around it: this is a transient control surface, not a
              // reading, so it should take the least width it can and give the map back.
              flexWrap: 'wrap', rowGap: 0.25, columnGap: 0.25, px: 0.5, py: 0.25,
              maxWidth: '100%', borderRadius: 2,
              border: preview ? '1px solid var(--sim)' : '1px solid var(--line)',
              ...(preview && { bgcolor: NAV_BAR_BG, color: '#fff' }),
            }}
          >
            {/* No "Preview" caption here: the amber chip under the banner already says it, and the
                word was the single widest item in a strip that has to fit a phone. DEV keeps its
                label, because there is no chip in that path. */}
            {!preview && (
              <Typography variant="caption" sx={{ fontWeight: 700 }}>{t('nav.devSim')}</Typography>
            )}
            <IconButton size="small" disabled={reviewRequired || rerouting || nativePreview?.busy
              || (preview && (!totalM || atPlaybackEnd)) || (nativePlayback && simS >= totalM)} onClick={() => {
              if (nativePreview) nativePreview.control(playing ? 'pause' : 'play', factor);
              else setPlaying(!playing);
            }} aria-label={playing ? t('nav.pause') : t('nav.play')}
            sx={preview ? {
              ...NAV_ICON_SX, width: 44, height: 44, touchAction: 'manipulation',
              bgcolor: 'rgba(255,255,255,0.12)', borderRadius: 1.5,
            } : undefined}>
              {playing ? <PauseIcon fontSize="small" /> : <PlayArrowIcon fontSize="small" />}
            </IconButton>
            <IconButton
              size="small"
              aria-label={t(preview ? 'preview.restart' : 'nav.resetSim')}
              title={t(preview ? 'preview.restart' : 'nav.resetSim')}
              disabled={rerouting || nativePreview?.busy}
              onClick={resetPlayback}
              sx={preview ? { ...NAV_ICON_SX, width: 44, height: 44, touchAction: 'manipulation' } : undefined}
            >
              <ReplayIcon fontSize="small" />
            </IconButton>
            {/* Land before the manoeuvre so it's still ahead when playback resumes. */}
            {(nativePreview || !!sim.transitions?.length) && (
              <Tooltip title={t('preview.skipTurn')}>
                <span>
                  <IconButton
                    size="small"
                    aria-label={t('preview.skipTurn')}
                    disabled={nextSkip == null || reviewRequired || rerouting || nativePreview?.busy}
                    onClick={skipTurn}
                    sx={preview ? { ...NAV_ICON_SX, width: 44, height: 44, touchAction: 'manipulation' } : undefined}
                  >
                    <SkipNextIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            )}
            {preview ? (
              // Named presets rather than a metres-per-second slider: an end user is choosing a
              // playback pace, not calibrating a skier's speed.
              <ToggleButtonGroup
                size="small"
                exclusive
                value={factor}
                disabled={rerouting || nativePreview?.busy}
                onChange={(_, v: number | null) => {
                  if (v == null) return;
                  setFactor(v);
                  nativePreview?.control('pace', v);
                }}
                sx={{
                  '& .MuiToggleButton-root': {
                    color: NAV_BAR_MUTED, textTransform: 'none', fontWeight: 700, minHeight: 38, px: 0.9, fontSize: 12,
                    borderColor: 'rgba(255,255,255,0.25)',
                    '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.16)', color: '#fff' },
                    '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.24)' },
                    '&.Mui-disabled': { color: 'rgba(255,255,255,0.42)' },
                  },
                }}
              >
                <ToggleButton value={0.6}>{t('preview.slow')}</ToggleButton>
                <ToggleButton value={1}>{t('preview.normal')}</ToggleButton>
                <ToggleButton value={1.8}>{t('preview.fast')}</ToggleButton>
              </ToggleButtonGroup>
            ) : (
              <>
                <Typography variant="caption" sx={{ whiteSpace: 'nowrap' }}>{t('units.mps', { value: speed })}</Typography>
                <Slider size="small" min={3} max={25} value={speed} onChange={(_, v) => setSpeed(v as number)} sx={{ width: 110 }} />
              </>
            )}
            {preview && totalM > 0 && Number.isFinite(simS) && (
              <Typography variant="caption" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', minWidth: 34, textAlign: 'center', color: NAV_BAR_MUTED }}>
                <bdi dir="ltr">{atPlaybackEnd ? 100 : Math.min(99, Math.max(0, Math.floor((simS / totalM) * 100)))}%</bdi>
              </Typography>
            )}
          </Paper>
        )}
        {/* Equal flanks (the 54px dial width in App.css) keep ETA centred and speed physically left in RTL. */}
        <Box
          sx={{
            width: '100%', display: 'flex', flexDirection: rtl ? 'row-reverse' : 'row',
            alignItems: 'flex-end', justifyContent: 'space-between', gap: 1,
          }}
        >
          {active && speedMps != null && speedMps >= 0 ? (
            <div className="nav-speed-circle standalone">
              <span className="ns-num">{Math.round(speedMps * 3.6)}</span>
              <span className="ns-unit">{t('units.kmhShort')}</span>
            </div>
          ) : (
            <Box sx={{ width: 54, flexShrink: 0 }} />
          )}
          <Paper elevation={8} sx={{
            pointerEvents: 'auto', minWidth: 0, borderRadius: 3, border: NAV_BAR_LINE,
            px: 1, py: 0.5, bgcolor: NAV_BAR_BG, color: '#fff',
          }}>
            {completion || rerouting ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {rerouting
                  ? reviewRequired && <Typography variant="body2" role="status" sx={{ px: 1, color: NAV_BAR_MUTED }}>{t('nav.rerouting')}</Typography>
                  : <Button onClick={onExit} sx={{ ...NAV_ICON_SX, minHeight: 44, px: 2.5, textTransform: 'none', fontWeight: 800 }}>
                    {t('common.done')}
                  </Button>}
                <IconButton aria-label={t('nav.exit')} onClick={onExit} sx={{ ...NAV_ICON_SX, width: 40, height: 42 }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Box>
            ) : (
              <>
                <Box sx={{ display: 'flex', flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 0.5 }}>
                  <Box sx={{ paddingInlineStart: rtl ? 0 : 0.75, paddingInlineEnd: rtl ? 0.75 : 0, minWidth: 0, flex: 1 }}>
                    {reviewRequired || offRoute ? (
                      <Button
                        variant="contained"
                        startIcon={<AltRouteIcon />}
                        onClick={onReroute}
                        disabled={!canReroute}
                        sx={{
                          borderRadius: 2, textTransform: 'none', fontWeight: 700, minHeight: 40, boxShadow: 'none',
                          '&.Mui-disabled': { bgcolor: 'rgba(255,255,255,0.10)', color: NAV_BAR_MUTED },
                        }}
                      >
                        {t('nav.reroute')}
                      </Button>
                    ) : remaining && active ? (
                      <>
                        <Typography sx={{ fontWeight: 700, fontSize: 19, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
                          {t('preview.eta', { time: etaClock ? `\u2066${etaClock}\u2069` : fmtClock(new Date(Date.now() + remaining.timeS * 1000).toISOString()) })}
                        </Typography>
                        <Typography variant="caption" sx={{ display: 'block', fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: NAV_BAR_MUTED }}>
                          {t('nav.remaining', { distance: fmtDist(remaining.distM, t), time: fmtTime(remaining.timeS, t) })}
                        </Typography>
                      </>
                    ) : (
                      <Typography variant="body2" sx={{ color: NAV_BAR_MUTED }}>
                        {waiting ? t('nav.acquiringGps') : t('nav.enRoute')}
                      </Typography>
                    )}
                  </Box>
                  <Tooltip title={t('nav.exit')}>
                    <IconButton size="small" aria-label={t('nav.exit')} onClick={onExit}
                      sx={{ ...NAV_ICON_SX, color: NAV_BAR_MUTED, width: 40, height: 42, flexShrink: 0 }}>
                      <CloseIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
                {(offRoute || reviewRequired) && !canReroute && (
                  <Typography variant="caption" sx={{ display: 'block', px: 0.75, pb: 0.25, color: NAV_BAR_MUTED }}>
                    {rerouteUnavailable ?? t('statusTrial.rerouteNeedsFix')}
                  </Typography>
                )}
                {reviewRequired && onReviewRoute && (
                  <Button size="small" onClick={onReviewRoute} sx={{ ...NAV_ICON_SX, width: '100%', minHeight: 36 }}>
                    {t('nav.reviewRoute')}
                  </Button>
                )}
              </>
            )}
          </Paper>
          <Box sx={{ width: 54, flexShrink: 0 }} />
        </Box>
      </Box>
    </>
  );
}
