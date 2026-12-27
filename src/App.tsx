import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from './i18n/language-context';
import { tr } from './utils/text';
import { bidiName, fmtClock } from './utils/format';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import SearchIcon from '@mui/icons-material/Search';
import FilterHdrIcon from '@mui/icons-material/FilterHdr';
import LinkIcon from '@mui/icons-material/Link';
import DoNotDisturbOnIcon from '@mui/icons-material/DoNotDisturbOn';
import TuneIcon from '@mui/icons-material/Tune';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import IconButton from '@mui/material/IconButton';
import Select from '@mui/material/Select';
import InputLabel from '@mui/material/InputLabel';
import ListSubheader from '@mui/material/ListSubheader';
import FormControl from '@mui/material/FormControl';
import Menu from '@mui/material/Menu';
import IosShareIcon from '@mui/icons-material/IosShare';
import Tooltip from '@mui/material/Tooltip';
import Alert from '@mui/material/Alert';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Snackbar from '@mui/material/Snackbar';
import Link from '@mui/material/Link';
import AlertTitle from '@mui/material/AlertTitle';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import Badge from '@mui/material/Badge';
import useMediaQuery from '@mui/material/useMediaQuery';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import { PanelShell } from './components/PanelShell';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Fab from '@mui/material/Fab';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import StarIcon from '@mui/icons-material/Star';
import BarChartIcon from '@mui/icons-material/BarChart';
import Collapse from '@mui/material/Collapse';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import LocationSearchingIcon from '@mui/icons-material/LocationSearching';
import { useThemeMode } from './theme-context';
import Typography from '@mui/material/Typography';
import type {
  GraphEdge,
  GraphNode,
  GeoPoint,
  Preferences,
  ResortGraph,
  Route,
  RouteStats,
  TimingMode,
  TextRef,
} from './types/domain';
import type { GeoFeatureCollection, ResortIndexEntry } from './data/resortData';
import { loadResortGeo, loadResortGraph, loadResortIndex } from './data/resortData';
import { getResort, RESORTS } from './config/resorts';
import { countryCode, flagDataUrl } from './utils/flags';
import { loadPreferences, savePreferences } from './state/preferences';
import { loadVoiceGuidance, saveVoiceGuidance } from './state/voiceGuidance';
import { SavedDataDialog } from './components/SavedDataDialog';
import { SavedPlacesDialog } from './components/SavedPlacesDialog';
import BookmarkAddOutlinedIcon from '@mui/icons-material/BookmarkAddOutlined';
import { loadSavedPlaces, MAX_SAVED_PLACES, savePlaces, type SavedPlace, type SavedPlaceAnchor } from './state/savedPlaces';
import { matchSavedPlacePin, resolveSavedPlace } from './routing/savedPlace';
import {
  clearSavedNavigation, isNavigationRecent, loadSavedNavigation, saveNavigation, saveNavigationPoint, type SavedNavigation,
} from './state/navigationRecovery';
import { shouldShowStatusNotice } from './state/statusNotice';
import { loadCustomEdges, saveCustomEdges } from './state/customEdges';
import { loadCustomNodes, saveCustomNodes, type CustomNode } from './state/customNodes';
import { buildEffectiveGraph } from './routing/customGraph';
import { loadClosures, saveClosures } from './state/closures';
import { closableItems, closedGeometries, geometryForClosure, resolveClosedEdgeIds, type ClosableItem } from './routing/closures';
import { mapCenteredSx } from './utils/mapCentered';
import { nearestNode, nearestResort } from './utils/nearest';
import { PreviewPrompt, type PreviewReason } from './components/PreviewPrompt';
import { distance3dM, haversineM, projectOnPolyline } from './utils/geo';
import { findLongestRuns, routeForEdges, routeForNavigation, type PlanResult, type LongestRun } from './routing/plan';
import { graphWithPisteStops, planItinerary } from './routing/itinerary';
import { planWithApproach, resolveApproachCandidate, resolveApproachOrigin } from './routing/approach';
import { planIconicRoute, planNearestIconicRoute } from './routing/iconicRoute';
import { descentPlanSections, descentPlanStops, unchangedDescentSections } from './routing/descentPlanStops';
import { findRouteStart, graphWithRouteStart, type EdgeStart, type StartCandidate, type TapDistancePx } from './routing/routeStart';
import { planResumedNavigation, resumeFixIssue } from './routing/resumeNavigation';
import { closedRemainingEdges, heldClosureEdges } from './routing/routeAvailability';
import { mergeCurrentClosures } from './routing/closurePolicy';
import { useCerviniaRoutingTrial } from './dev/useCerviniaRoutingTrial';
import { useMadonnaRoutingTrial } from './dev/useMadonnaRoutingTrial';
import { trialOpenEvidence, trialProvenance } from './dev/statusTrial';
import { MADONNA_STATUS_RESORT } from './dev/madonnaStatus';
import { reviewedLocalResort } from './dev/reviewedLocalResort';
import { buildRoutePath, snapToRoute, sliceAt, remainingStats, nextStep, stepTransitions, type RoutePath } from './routing/navigation';
import { previewPace } from './routing/previewPlayback';
import type { PreviewCommand } from './routing/lockedPreview';
import { useLiveLocation, type LivePosition } from './hooks/useLiveLocation';
import { useMeasuredSkiing } from './hooks/useMeasuredSkiing';
import { useNavigationVoice } from './hooks/useNavigationVoice';
import { useAndroidTrip } from './hooks/useAndroidTrip';
import { AndroidNavigation, androidWebOrigin, isAndroidApp } from './native/android';
import { createLockedTrip } from './native/lockedTrip';
import type { VoiceSample } from './routing/navigationVoice';
import { NavOverlay, type SimulatedPosition } from './components/NavOverlay';
import { LiveStatusNotice } from './components/LiveStatusNotice';
import { navRunChip } from './components/navChip';
import type { NavRender } from './components/MapView';
import { MeasuredSpeedsPanel } from './components/MeasuredSpeedsPanel';
import {
  measuredAverages, type SpeedColor,
} from './state/measuredSpeeds';
import { progressSpeedMps, measuredTrueToProgressMps, SNAKE_FACTOR } from './config/speedModel';
import { MapView, type LonLat, type RouteFeatureCollection } from './components/MapView';
import { PointPicker } from './components/PointPicker';
import { ArriveTimePicker } from './components/ArriveTimePicker';
import { AccordionSection } from './components/AccordionSection';
import { PreferencesPanel } from './components/PreferencesPanel';
import { RouteOptions } from './components/RouteOptions';
import { CustomLinkPanel, type LinkColor, type LinkDirection } from './components/CustomLinkPanel';
import { ClosedPanel } from './components/ClosedPanel';
import { LongestRunPanel } from './components/LongestRunPanel';
import { ResortStatsPanel } from './components/ResortStatsPanel';
import { IconicRoutesPanel } from './components/IconicRoutesPanel';
import type { IconicRouteOverview } from './data/iconicRoutes';

type ResortTab = 'longest' | 'iconic' | 'stats' | 'statusPilot';
const EMPTY_ROUTE_FEATURES: RouteFeatureCollection = { type: 'FeatureCollection', features: [] };
import { RoutePreview } from './components/RoutePreview';
import { LongestPreview } from './components/LongestPreview';
import { Logo } from './components/Logo';
import { LanguagePicker } from './components/LanguagePicker';
import { AppBarOverflow } from './components/AppBarOverflow';
import { AboutDialog } from './components/AboutDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LiveStatusSettingsDialog } from './components/LiveStatusSettingsDialog';
import MadonnaStatusPilot from './dev/MadonnaStatusPilot';
import './App.css';

const DEFAULT_RESORT_ID = 'madonna-di-campiglio';
const CerviniaStatusPilot = import.meta.env.DEV
  ? lazy(() => import('./dev/CerviniaStatusPilot'))
  : null;
// Load the panel with the app so an open session never needs a separate code fetch to show a report.
const MADONNA_STATUS_AVAILABLE = import.meta.env.DEV || import.meta.env.VITE_MADONNA_STATUS === 'true';
const liveStatusResorts = MADONNA_STATUS_AVAILABLE ? RESORTS.filter(resort => resort.id === MADONNA_STATUS_RESORT) : [];
const otherStatusResorts = MADONNA_STATUS_AVAILABLE ? RESORTS.filter(resort => resort.id !== MADONNA_STATUS_RESORT) : [];

/** A custom-link endpoint: an existing graph node, or an arbitrary map point. */
type PointTarget = 'from' | 'to' | `via-${number}`;
interface ViaStop {
  id: `via-${number}`;
  nodeId: string | null;
  label?: string;
  anchor?: EdgeStart;
}

type LinkEnd =
  | { kind: 'node'; nodeId: string; label: string }
  | { kind: 'point'; lon: number; lat: number; label: string };

const LINK_NODE_SNAP_M = 15;
const LINK_EDGE_SNAP_M = 40;

function nowLocalDatetime(offsetMinutes = 60): string {
  const d = new Date(Date.now() + offsetMinutes * 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Optional map deep-link from the URL, e.g. `?resort=cervinia-zermatt&at=45.897,7.658&z=18`.
 * `at` is "lat,lon". Used to jump the map straight to a spot (e.g. to verify a slope's arrow).
 *
 * A shared-location link additionally carries `to=lat,lon` (a destination to navigate to) and an
 * optional `name` label, e.g. `?resort=cervinia-zermatt&to=45.897,7.658&name=Meet%20here`.
 */
function parseDeepLink(): {
  resortId?: string;
  lon?: number;
  lat?: number;
  zoom?: number;
  toLat?: number;
  toLon?: number;
  toName?: string;
} {
  const parseLatLon = (v: string | null): [number, number] | undefined => {
    if (!v) return undefined;
    const [a, b] = v.split(',').map((s) => parseFloat(s.trim()));
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : undefined;
  };
  try {
    const q = new URLSearchParams(window.location.search);
    const resortId = q.get('resort') ?? undefined;
    let lon: number | undefined;
    let lat: number | undefined;
    const at = parseLatLon(q.get('at'));
    if (at) [lat, lon] = at;
    let toLat: number | undefined;
    let toLon: number | undefined;
    const to = parseLatLon(q.get('to'));
    if (to) {
      [toLat, toLon] = to;
      // A shared destination also centres the map there when no explicit `at` was given.
      if (lat == null) [lat, lon] = to;
    }
    const toName = q.get('name') ?? undefined;
    const z = q.get('z');
    const zoom = z != null && Number.isFinite(parseFloat(z)) ? parseFloat(z) : undefined;
    return { resortId, lon, lat, zoom, toLat, toLon, toName };
  } catch {
    return {};
  }
}

/** One selectable picker row: a resort under a single country (multi-country resorts yield one per country). */
interface ResortOption {
  id: string;
  name: string;
  country: string;
}

/**
 * A transient bottom notice: primary text, optional title, a trailing link, and a tip line.
 * `severity` is carried explicitly — it used to be sniffed by regex-matching English words in
 * `text`, which silently degrades to "info" the moment the copy is translated.
 */
interface PopupNotice {
  text: string;
  severity?: 'warning' | 'success' | 'info';
  title?: string;
  href?: string;
  hrefLabel?: string;
  tip?: string;
  assumedOpenResortId?: string;
}

/** Loading/error banner state. See the `status` state for why this isn't a plain string. */
type StatusState =
  | null
  | { kind: 'loadingResorts' | 'loadingResort' }
  | { kind: 'errorResorts' | 'errorResort'; detail: string };

export default function App() {
  const { t } = useTranslation();
  // The map shell is pinned LTR (see the <main> comment), so prose drawn over it has to be handed
  // the document direction back explicitly.
  const { rtl, language } = useLanguage();
  const dir = rtl ? 'rtl' : 'ltr';
  const [deepLink] = useState(parseDeepLink);
  const [resumeOffer, setResumeOffer] = useState(() => {
    const saved = loadSavedNavigation();
    return deepLink.resortId && deepLink.resortId !== saved?.resortId ? null : saved;
  });
  const [resumeRequestedAt, setResumeRequestedAt] = useState<number | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const recovery = useRef<{ trip: SavedNavigation; route: Route; offset: number; stored: boolean } | null>(null);
  const [index, setIndex] = useState<ResortIndexEntry[] | null>(null);
  const [resortId, setResortId] = useState<string>(deepLink.resortId ?? resumeOffer?.resortId ?? DEFAULT_RESORT_ID);
  const [deepLinkActive, setDeepLinkActive] = useState(deepLink.lat != null && deepLink.lon != null);
  /** Map is showing the whole-of-Europe flags view; only picking a resort leaves it. */
  const [globalView, setGlobalView] = useState(false);
  /** Bumped on every resort selection so the map re-frames even when the id is unchanged. */
  const [resortFrameSeq, setResortFrameSeq] = useState(0);
  const [graph, setGraph] = useState<ResortGraph | null>(null);
  const [geo, setGeo] = useState<GeoFeatureCollection | null>(null);
  const [prefs, setPrefs] = useState<Preferences>(() => loadPreferences());
  const [storedVoiceGuidance, setVoiceGuidance] = useState(() => loadVoiceGuidance());
  const voiceGuidance = storedVoiceGuidance === true;
  const [customEdges, setCustomEdges] = useState<GraphEdge[]>([]);
  const [customNodes, setCustomNodes] = useState<CustomNode[]>([]);
  const [linkFrom, setLinkFrom] = useState<LinkEnd | null>(null);
  const [linkTo, setLinkTo] = useState<LinkEnd | null>(null);
  const [linkPinMode, setLinkPinMode] = useState<'from' | 'to' | null>(null);
  const [closedKeys, setClosedKeys] = useState<string[]>([]);
  const closedRef = useRef<string[]>([]);

  const [fromNodeId, setFromNodeId] = useState<string | null>(null);
  const [toNodeId, setToNodeId] = useState<string | null>(null);
  const [fromCustom, setFromCustom] = useState<string | null>(null);
  const [toCustom, setToCustom] = useState<string | null>(null);
  const [finishAnchor, setFinishAnchor] = useState<EdgeStart | null>(null);
  const [viaStops, setViaStops] = useState<ViaStop[]>([]);
  const descentSections = useRef(new Map<string, ReadonlySet<string>>());
  const [pinMode, setPinMode] = useState<PointTarget | null>(null);
  const [edgeStart, setEdgeStart] = useState<EdgeStart | null>(null);
  const [startChoices, setStartChoices] = useState<StartCandidate[]>([]);
  const [choiceTarget, setChoiceTarget] = useState<PointTarget>('from');
  const startSequence = useRef(0);
  const startRequest = useRef(0);
  const [previewDismissed, setPreviewDismissed] = useState(false);
  const [longestDismissed, setLongestDismissed] = useState(false);
  const isMobile = useMediaQuery('(max-width:820px)');
  // Narrower than the tablet breakpoint: this is the width at which the AppBar itself runs out of
  // room, which is a different question from whether the controls become a bottom sheet.
  // 480px is where the measured content (brand 213 + picker 96 + two 40px buttons + 48 of padding
  // and gaps = 445) stops fitting, so below it language and theme collapse into one menu.
  const isNarrow = useMediaQuery('(max-width:479px)');

  const [timingMode, setTimingMode] = useState<'now' | 'arrive_by'>('now');
  const [arriveTime, setArriveTime] = useState<string>(() => nowLocalDatetime());
  const [showWhen, setShowWhen] = useState(false);
  const [resortTab, setResortTab] = useState<ResortTab>('longest');
  const showStatusPilot = resortId === 'cervinia-zermatt' && import.meta.env.DEV;
  const wantsLiveStatus = prefs.useLiveStatus && MADONNA_STATUS_AVAILABLE && resortId === MADONNA_STATUS_RESORT;
  const visibleResortTab = resortTab === 'statusPilot' && !showStatusPilot ? 'longest' : resortTab;
  // Custom links and About are once-a-session actions, so they live in the AppBar overflow menu as
  // dialogs rather than each claiming a panel card and a bottom-nav slot.
  const [linksOpen, setLinksOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [savedDataOpen, setSavedDataOpen] = useState(false);
  const [placesMode, setPlacesMode] = useState<PointTarget | 'manage' | null>(null);
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [placePin, setPlacePin] = useState<SavedPlaceAnchor | null>(null);
  const [pickingPlacePin, setPickingPlacePin] = useState(false);
  const placePinRestorePanel = useRef(false);
  const [liveStatusSettingsOpen, setLiveStatusSettingsOpen] = useState(false);
  const openLiveStatusSettings = MADONNA_STATUS_AVAILABLE ? () => setLiveStatusSettingsOpen(true) : undefined;
  const overflowMenuId = useId();
  const [overflowMenu, setOverflowMenu] = useState<{ anchor: HTMLElement; source: 'appBar' | 'speaker' } | null>(null);

  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [planTimingMode, setPlanTimingMode] = useState<TimingMode>('now');
  const planStatusSignature = useRef<string | null>(null);
  const longestStatusSignature = useRef<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState(0);
  const [selectedRange, setSelectedRange] = useState<[number, number] | null>(null);
  const [popup, setPopup] = useState<string | PopupNotice | null>(null);
  /** Show a transient notice. Severity is passed explicitly so it survives translation. */
  const notify = useCallback(
    (text: string, severity: 'warning' | 'success' | 'info' = 'info') => setPopup({ text, severity }),
    [],
  );
  useEffect(() => {
    const onFailure = () => notify(t('savedData.writeError'), 'warning');
    window.addEventListener('skiways:saved-data-error', onFailure);
    return () => window.removeEventListener('skiways:saved-data-error', onFailure);
  }, [notify, t]);
  /**
   * Held as a key + optional detail rather than a finished sentence, so a language switch
   * re-renders it in the new language instead of freezing whatever was current when it was set.
   */
  const [status, setStatus] = useState<StatusState>({ kind: 'loadingResorts' });
  const [focusGeometry, setFocusGeometry] = useState<[number, number][] | null>(null);
  const [iconicSelection, setIconicSelection] = useState<{ resortId: string; name: string; route: IconicRouteOverview } | null>(null);
  const [iconicStart, setIconicStart] = useState<{
    route: IconicRouteOverview;
    entry: string | null;
    locating?: boolean;
    error?: string;
  } | null>(null);
  const [approachPin, setApproachPin] = useState<{
    owner: 'iconic' | 'longest';
    restorePanel: boolean;
    choices?: StartCandidate[];
  } | null>(null);
  const [fitRequest, setFitRequest] = useState<{ coords: [number, number][]; seq: number } | null>(null);
  const fitSeq = useRef(0);
  const [longestRuns, setLongestRuns] = useState<(LongestRun & { startName: string; endName: string })[] | null>(null);
  const [longestIdx, setLongestIdx] = useState(0);
  const [longestApproach, setLongestApproach] = useState<'offer' | 'locating' | 'noFix' | 'noMatch' | 'noRoute' | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [openSection, setOpenSection] = useState<string>('plan');

  // Live location + turn-by-turn navigation (Phase 1 + 2).
  const live = useLiveLocation();
  const stopLiveLocation = live.stop;
  const [simPos, setSimPos] = useState<SimulatedPosition | null>(null);
  /**
   * Preview mode: navigation played from a simulated position, offered only when the real thing
   * cannot work (no fix, or a fix far from the resort). See `PreviewPrompt` for why it is a prompt
   * rather than a setting, and `App.css` for why the signalling is a frame rather than a colour.
   */
  const [previewMode, setPreviewMode] = useState(false);
  const [previewPrompt, setPreviewPrompt] = useState<PreviewReason | null>(null);
  // One offer per navigation session — re-asking after a decline would be nagging.
  const previewAsked = useRef(false);
  const [following, setFollowing] = useState(true);
  const [navRoute, setNavRoute] = useState<Route | null>(null);
  const { id: androidTripId, preview: androidTripPreview, state: androidState, start: startAndroidTrip,
    stop: stopAndroidTrip, update: updateAndroidTrip, acceptSnapshot: acceptAndroidSnapshot } = useAndroidTrip(navRoute);
  const androidLive = isAndroidApp && !!navRoute && !previewMode && !simPos && !androidTripPreview;
  const nativePreview = isAndroidApp && previewMode;
  const previewReading = nativePreview && androidTripPreview ? androidState : null;
  const previewPlaying = !!previewReading?.playback?.playing;
  const previewBusy = previewReading?.active === false && !!previewReading.starting;
  const androidReading = androidLive && androidState?.active ? androidState : null;
  const navigationPosition = androidReading ? androidReading.position : live.position;
  const userPos = previewReading?.position ?? simPos ?? navigationPosition;
  const [navClosureHold, setNavClosureHold] = useState<{ route: Route; edgeIds: string[] } | null>(null);
  const navProgress = useRef<{ route: Route; leg: number } | null>(null);
  const waypointProgress = useRef<{ route: Route; passed: number } | null>(null);
  const MIN_SAMPLES = 15;
  const toggleSection = (id: string) => setOpenSection((cur) => (cur === id ? '' : id));

  const geolocated = useRef(false);
  const [shareAnchor, setShareAnchor] = useState<null | HTMLElement>(null);
  const [sharePrompt, setSharePrompt] = useState(false);
  const sharedApplied = useRef(false);

  useEffect(() => savePreferences(prefs), [prefs]);

  // Load resort index + pick default (by geolocation, else Madonna).
  useEffect(() => {
    loadResortIndex()
      .then((entries) => {
        setIndex(entries);
        const hasDefault = entries.some((e) => e.id === DEFAULT_RESORT_ID);
        const linked = deepLink.resortId && entries.some((e) => e.id === deepLink.resortId);
        const savedResort = resumeOffer && entries.some(e => e.id === resumeOffer.resortId) ? resumeOffer.resortId : null;
        if (resumeOffer && !savedResort) {
          setResumeOffer(null);
          clearSavedNavigation();
        }
        setResortId(
          linked ? deepLink.resortId! : savedResort ?? (hasDefault ? DEFAULT_RESORT_ID : entries[0]?.id ?? DEFAULT_RESORT_ID),
        );
        setStatus(null);
        if (!linked && !savedResort && !geolocated.current && 'geolocation' in navigator) {
          geolocated.current = true;
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              // Only switch if the user is actually near a resort (within ~50 km — covers a
              // large ski area's extent + a nearby town); otherwise keep the default (Madonna)
              // instead of jumping to the nearest Alp from afar.
              const near = nearestResort(entries, pos.coords.longitude, pos.coords.latitude, 50_000);
              if (near) setResortId(near.id);
            },
            () => {},
            { timeout: 5000 },
          );
        }
      })
      .catch((e) => setStatus({ kind: 'errorResorts', detail: String(e) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load graph + geo + custom edges when resort changes.
  useEffect(() => {
    if (!resortId) return;
    setGraph(null);
    setGeo(null);
    setPlan(null);
    setNavRoute(null);
    setNavClosureHold(null);
    setSimPos(null);
    setPreviewMode(false);
    setPreviewPrompt(null);
    navProgress.current = null;
    setSelectedRange(null);
    setLongestRuns(null);
    setLongestIdx(0);
    setFocusGeometry(null);
    setIconicSelection(null);
    setIconicStart(null);
    setApproachPin(null);
    setFromNodeId(null);
    setEdgeStart(null);
    setStartChoices([]);
    startRequest.current++;
    setToNodeId(null);
    setFinishAnchor(null);
    setViaStops([]);
    descentSections.current.clear();
    setPinMode(null);
    setCustomEdges(loadCustomEdges(resortId));
    setCustomNodes(loadCustomNodes(resortId));
    setLinkFrom(null);
    setLinkTo(null);
    setLinkPinMode(null);
    setPlacesMode(null);
    setPlacePin(null);
    setPickingPlacePin(false);
    const cl = loadClosures(resortId);
    setClosedKeys(cl);
    closedRef.current = cl;
    setStatus({ kind: 'loadingResort' });
    Promise.all([loadResortGraph(resortId), loadResortGeo(resortId)])
      .then(([g, ge]) => {
        setGraph(g);
        setGeo(ge);
        setStatus(null);
      })
      .catch((e) => setStatus({ kind: 'errorResort', detail: String(e) }));
  }, [resortId]);

  const [routingGraph, routingGeo] = useMemo(() => (
    MADONNA_STATUS_AVAILABLE && graph && geo
      ? reviewedLocalResort(graph, geo, import.meta.env.DEV || wantsLiveStatus)
      : [graph, geo] as const
  ), [graph, geo, wantsLiveStatus]);
  const { measured, reset: resetMeasuredSamples } = useMeasuredSkiing(
    routingGraph?.resortId === resortId ? routingGraph : null,
    androidReading ? { ...live, position: androidReading.position, tracking: true } : live,
    previewMode || !!simPos,
  );
  // Graph + geo including any user-added custom nodes/links.
  const effectiveGraph = useMemo<ResortGraph | null>(() => {
    if (!routingGraph) return null;
    return buildEffectiveGraph(routingGraph, customNodes, customEdges);
  }, [routingGraph, customNodes, customEdges]);
  const graphForStart = useRef(effectiveGraph);
  graphForStart.current = effectiveGraph;
  const activeEdgeStart = edgeStart?.nodeId === fromNodeId ? edgeStart : null;
  const startingOnLift = activeEdgeStart?.candidate.edge.kind === 'lift';
  const plannerGraph = useMemo(() => {
    if (!effectiveGraph) return null;
    const anchors = viaStops.flatMap(stop => stop.anchor ? [stop.anchor] : []);
    if (finishAnchor?.nodeId === toNodeId) anchors.push(finishAnchor);
    if (!anchors.length && activeEdgeStart?.nodeId !== 'resume-start') {
      return activeEdgeStart ? graphWithRouteStart(effectiveGraph, activeEdgeStart) : effectiveGraph;
    }
    if (activeEdgeStart?.candidate.edge.kind === 'piste' && !anchors.some(anchor => anchor.nodeId === activeEdgeStart.nodeId)) {
      anchors.push(activeEdgeStart);
    }
    const graph = graphWithPisteStops(effectiveGraph, anchors);
    return graph && activeEdgeStart?.candidate.edge.kind === 'lift' ? graphWithRouteStart(graph, activeEdgeStart) : graph;
  }, [effectiveGraph, activeEdgeStart, viaStops, finishAnchor, toNodeId]);
  const cerviniaTrial = useCerviniaRoutingTrial(resortId, effectiveGraph);
  const madonnaTrial = useMadonnaRoutingTrial(resortId, effectiveGraph, wantsLiveStatus);
  const statusTrial = wantsLiveStatus ? madonnaTrial : cerviniaTrial;
  const liveStatusApplied = wantsLiveStatus && madonnaTrial.usableReport;
  const openEvidence = useMemo(() => trialOpenEvidence(madonnaTrial.assessment, liveStatusApplied),
    [madonnaTrial.assessment, liveStatusApplied]);
  const waitingForLiveStatus = wantsLiveStatus && !madonnaTrial.error
    && ((!madonnaTrial.snapshot) || (madonnaTrial.preview.assessment.reason === 'ready'
      && !effectiveGraph && status?.kind === 'loadingResort'));
  const liveStatusUnavailable = wantsLiveStatus && !liveStatusApplied && !waitingForLiveStatus;
  // A retry clears the request error while it runs, but doesn't end the outage.
  const [hadLiveStatusOutage, setHadLiveStatusOutage] = useState(false);
  const liveStatusOutage = liveStatusUnavailable || (wantsLiveStatus && !liveStatusApplied && hadLiveStatusOutage);
  if (liveStatusOutage !== hadLiveStatusOutage) setHadLiveStatusOutage(liveStatusOutage);
  const currentClosedKeys = useMemo(
    () => mergeCurrentClosures(closedKeys, {
      enabled: statusTrial.enabled, eligible: statusTrial.usableReport,
      validUntil: statusTrial.assessment.validUntil, keys: statusTrial.keys,
    }, 'now', statusTrial.now),
    [closedKeys, statusTrial.keys, statusTrial.enabled, statusTrial.usableReport, statusTrial.assessment.validUntil, statusTrial.now],
  );
  const currentClosedEdgeIds = useMemo(
    () => plannerGraph ? resolveClosedEdgeIds(plannerGraph, currentClosedKeys) : new Set<string>(),
    [plannerGraph, currentClosedKeys],
  );
  const reportedClosures = statusTrial.enabled && statusTrial.usableReport
    ? statusTrial.assessment.reviewedItems.filter(item => item.state === 'closed' || item.state === 'partial')
      .map(item => {
        const name = 'mappedSectionsOnly' in item && item.mappedSectionsOnly
          ? t('madonnaPilot.mappedClosureName', { name: item.name }) : item.name;
        return { id: item.sourceId, name: item.state === 'partial'
          ? t('madonnaPilot.partialClosureName', { name })
          : name, kind: item.kind, partial: item.state === 'partial' };
      })
    : [];
  const previousStatusSignature = useRef(statusTrial.signature);
  useEffect(() => {
    if (previousStatusSignature.current === statusTrial.signature) return;
    previousStatusSignature.current = statusTrial.signature;
    const invalidatePlan = planTimingMode === 'now' && planStatusSignature.current !== statusTrial.signature;
    const invalidateLongest = longestStatusSignature.current !== statusTrial.signature;
    const hadResults = (invalidatePlan && !!plan) || (invalidateLongest && !!longestRuns);
    if (invalidatePlan) {
      setPlan(null);
      setSelectedRange(null);
    }
    if (invalidateLongest) {
      setLongestRuns(null);
      setFocusGeometry(null);
    }
    if (hadResults) notify(t('statusTrial.resultsChanged'), 'warning');
  }, [statusTrial.signature, plan, planTimingMode, longestRuns, notify, t]);

  const planningContext = (mode: TimingMode) => {
    const at = Date.now();
    const current = statusTrial.current(mode, at);
    const assessment = current.assessment;
    const operatingStatus = trialProvenance(current, at);
    return {
      at, operatingStatus, openEvidence: trialOpenEvidence(assessment, current.applied),
      signature: current.signature, hasOperatorClosures: current.keys.length > 0,
      closedKeys: mergeCurrentClosures(closedRef.current, {
        enabled: current.enabled, eligible: current.applied,
        validUntil: assessment.validUntil, keys: current.keys,
      }, mode, at),
    };
  };
  const routeStatus = (
    edgeIds: readonly string[], context: ReturnType<typeof planningContext>, edges = edgeMap,
  ): RouteStats['operatingStatus'] => {
    if (!context.operatingStatus) return undefined;
    const liveOpeningEdgeIds = [...new Set(edgeIds.map(id => edges.get(id)?.routeStartParentId ?? id)
      .filter(id => context.openEvidence.partial.has(id) || context.openEvidence.skiOuts.has(id)
        || context.openEvidence.pisteAccess.has(id)))];
    return liveOpeningEdgeIds.length ? {
      ...context.operatingStatus, liveOpeningEdgeIds,
      notice: { key: liveOpeningEdgeIds.some(id => context.openEvidence.pisteAccess.has(id))
        ? 'madonnaPilot.inferredPisteAccessRoute' : liveOpeningEdgeIds.some(id => context.openEvidence.skiOuts.has(id))
          ? 'madonnaPilot.inferredSkiOutRoute' : 'madonnaPilot.reportedRunOutRoute' },
    } : context.operatingStatus;
  };
  const stampRoute = (route: Route, context: ReturnType<typeof planningContext>, edges = edgeMap): Route => {
    const operatingStatus = routeStatus(route.legs.map(leg => leg.edgeId), context, edges);
    return operatingStatus ? { ...route, stats: { ...route.stats, operatingStatus } } : route;
  };

  const effectiveGeo = useMemo<GeoFeatureCollection | null>(() => {
    if (!routingGeo) return null;
    if (customEdges.length === 0) return routingGeo;
    const extra = customEdges.map((e) => ({
      type: 'Feature' as const,
      properties: {
        kind: e.kind,
        color: e.color ?? null,
        liftType: null,
        name: e.pisteName ?? 'Custom link',
        connectorKind: e.connectorKind ?? null,
        synthetic: true,
        custom: true,
      },
      geometry: { type: 'LineString' as const, coordinates: e.geometry.map((p) => [p.lon, p.lat] as [number, number]) },
    }));
    return { type: 'FeatureCollection', features: [...routingGeo.features, ...extra] };
  }, [routingGeo, customEdges]);

  const resortEntry = index?.find((e) => e.id === resortId);
  // Build picker rows grouped by country; a resort whose country lists several (e.g. "Italy /
  // Switzerland") appears once under EACH country, sorted country-then-name for grouped headers.
  const resortOptions = useMemo<ResortOption[]>(() => {
    const opts = (index ?? []).flatMap((r) =>
      r.country.split('/').map((c) => ({ id: r.id, name: r.name, country: c.trim() })),
    );
    return opts.sort((a, b) => a.country.localeCompare(b.country) || a.name.localeCompare(b.name));
  }, [index]);
  // Flatten into <ListSubheader> country headers + <MenuItem> rows for the grouped Select.
  const resortMenuItems = useMemo(() => {
    const items: ReactNode[] = [];
    let lastCountry: string | null = null;
    for (const o of resortOptions) {
      if (o.country !== lastCountry) {
        items.push(
          <ListSubheader
            key={`country-${o.country}`}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.75,
              bgcolor: 'background.default',
              color: 'primary.main',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              lineHeight: '32px',
              borderBottom: 1,
              borderColor: 'divider',
              pointerEvents: 'none',
            }}
          >
            <Box
              component="img"
              src={flagDataUrl(countryCode(o.country))}
              alt=""
              sx={{ width: 18, height: 12, borderRadius: '2px', flexShrink: 0 }}
            />
            <bdi>{o.country}</bdi>
          </ListSubheader>,
        );
        lastCountry = o.country;
      }
      // Indent via inline style, not `sx`: the RTL emotion plugin rewrites padding-left to
      // padding-right, which would indent from the wrong side inside this LTR-pinned menu.
      items.push(
        <MenuItem key={`${o.country}-${o.id}`} value={o.id} style={{ paddingLeft: 24 }}>
          <bdi>{o.name}</bdi>
        </MenuItem>,
      );
    }
    return items;
  }, [resortOptions]);
  // Shared resort selection (used by both the picker and the map's overview dots). The "assumed
  // open" status notice itself is driven by the resortId effect below (gated once per resort/day).
  // Selecting is also the ONLY way out of the map's global (flags) view — hence the seq bump, so
  // re-picking the resort you are already on still re-frames it instead of doing nothing.
  const selectResort = useCallback((id: string) => {
    if (id !== resortId) {
      recovery.current = null;
      clearSavedNavigation();
      stopAndroidTrip();
    }
    setResortId(id);
    setDeepLinkActive(false);
    setGlobalView(false);
    setResortFrameSeq((n) => n + 1);
  }, [resortId, stopAndroidTrip]);
  const handleEnterGlobalView = useCallback(() => setGlobalView(true), []);
  // Only spend the daily notice once we know a usable live report is not being applied.
  useEffect(() => {
    if (resumeOffer || wantsLiveStatus) {
      setPopup(existing => typeof existing === 'object' && existing?.assumedOpenResortId ? null : existing);
      return;
    }
    if (!resortId || !shouldShowStatusNotice(resortId)) {
      setPopup(existing => typeof existing === 'object' && existing?.assumedOpenResortId
        && existing.assumedOpenResortId !== resortId ? null : existing);
      return;
    }
    setPopup({
      assumedOpenResortId: resortId,
      title: t('app.statusNotice.title'),
      text: t('app.statusNotice.text'),
      href: getResort(resortId)?.infoUrl,
      hrefLabel: t('app.statusNotice.hrefLabel'),
      tip: t('app.statusNotice.tip'),
    });
  }, [resortId, wantsLiveStatus, resumeOffer, t]);
  const center: LonLat =
    deepLinkActive && deepLink.lon != null && deepLink.lat != null
      ? { lon: deepLink.lon, lat: deepLink.lat }
      : resortEntry
        ? { lon: resortEntry.center.lon, lat: resortEntry.center.lat }
        : { lon: 10.826, lat: 46.23 };

  const nodeMap = useMemo(() => {
    const m = new Map<string, GraphNode>();
    plannerGraph?.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [plannerGraph]);

  const edgeMap = useMemo(() => {
    const m = new Map<string, GraphEdge>();
    plannerGraph?.edges.forEach((e) => m.set(e.id, e));
    return m;
  }, [plannerGraph]);

  const pointFor = (nodeId: string | null): LonLat | null => {
    if (!nodeId) return null;
    const n = nodeMap.get(nodeId);
    return n ? { lon: n.point.lon, lat: n.point.lat } : null;
  };

  const linkEndPos = (end: LinkEnd | null): LonLat | null => {
    if (!end) return null;
    if (end.kind === 'point') return { lon: end.lon, lat: end.lat };
    return pointFor(end.nodeId);
  };

  const selected: Route | undefined = plan?.routes[selectedRoute];
  const iconicMapPreview = !navRoute && !globalView && openSection === 'longest' && visibleResortTab === 'iconic'
    && iconicSelection?.resortId === resortId ? iconicSelection : null;
  const iconicMarkers = useMemo(() => iconicMapPreview?.route.waypoints.map(({ lon, lat, name }, index) => ({
    lon, lat, number: index + 1, iconic: { name, direction: iconicMapPreview.route.direction },
  })), [iconicMapPreview]);

  const selectIconicPreview = (name: string, route: IconicRouteOverview, revealMap: boolean) => {
    setIconicSelection({ resortId, name, route });
    setGlobalView(false);
    setFollowing(false);
    setFitRequest({ seq: ++fitSeq.current, coords: route.waypoints.map(({ lon, lat }) => [lon, lat]) });
    if (revealMap && isMobile) setPanelOpen(false);
  };

  const routeFC: RouteFeatureCollection = useMemo(() => {
    if (!selected) return EMPTY_ROUTE_FEATURES;
    return {
      type: 'FeatureCollection',
      features: selected.legs
        .map((l, i) => {
          const edge = edgeMap.get(l.edgeId);
          if (!edge) return null;
          return {
            type: 'Feature' as const,
            properties: {
              color: l.color ?? null,
              kind: l.kind,
              stepIndex: i,
              synthetic: edge.synthetic ?? false,
              custom: edge.custom ?? false,
            },
            geometry: {
              type: 'LineString' as const,
              coordinates: edge.geometry.map((p) => [p.lon, p.lat] as [number, number]),
            },
          };
        })
        .filter((f): f is NonNullable<typeof f> => f !== null),
    };
  }, [selected, edgeMap]);

  const geomOf = useCallback(
    (edgeId: string): [number, number][] | undefined =>
      edgeMap.get(edgeId)?.geometry.map((p) => [p.lon, p.lat] as [number, number]),
    [edgeMap],
  );

  const navPath = useMemo<RoutePath | null>(
    () => (navRoute ? buildRoutePath(navRoute, geomOf) : null),
    [navRoute, geomOf],
  );

  /** Step boundaries along the route; only the Preview simulator's "skip to next turn" reads them. */
  const navTransitions = useMemo(
    () => (navRoute && navPath ? stepTransitions(navRoute, navPath) : undefined),
    [navRoute, navPath],
  );

  const androidRouteExpiry = (route: Route) => {
    const expires = Date.parse(route.stats.operatingStatus?.validUntil ?? '');
    return route.stats.operatingStatus?.applied && Number.isFinite(expires) ? expires : null;
  };
  const beginAndroidNavigation = (
    route: Route, routeEdges = edgeMap, routeNodes = nodeMap, fromPreview = false,
  ) => {
    if (!isAndroidApp || (!fromPreview && (previewMode || simPos))) return;
    const trip = createLockedTrip(route, routeEdges, routeNodes, language, voiceGuidance, androidRouteExpiry(route));
    if (trip) startAndroidTrip(route, trip);
    else {
      stopAndroidTrip();
      notify(t('nav.android.startFailed'), 'warning');
    }
  };

  /**
   * "Is this position at the resort?" measured against the nearest graph node, NOT the resort
   * centre. A centre-distance test lies on sprawling multi-valley resorts — at Sella Ronda you can
   * be on a piste and still be 10 km from the centroid — whereas the nearest node is by definition
   * the closest bit of mapped terrain. Generous threshold on purpose: a false "far" merely offers
   * Preview to someone who is really there (a shrug), while a false "near" would withhold it.
   */
  const PREVIEW_FAR_M = 10_000;
  const isFarFromResort = useCallback(
    (p: LivePosition | null): boolean => {
      if (!p || !effectiveGraph) return false;
      const n = nearestNode(effectiveGraph, p.lon, p.lat);
      return !!n && haversineM({ lon: p.lon, lat: p.lat, ele: 0 }, n.point) > PREVIEW_FAR_M;
    },
    [effectiveGraph],
  );

  const navData = useMemo(() => {
    if (!navRoute || !navPath || !userPos) return null;
    // A fix that is nowhere near the mountain cannot produce guidance, only the appearance of it:
    // snapping it onto the route yields a nearest point and from there a distance-to-turn and an
    // ETA that are pure fiction. Refusing here leaves the overlay in its honest "waiting" state
    // while the Preview offer decides what happens next. A simulated position is at the resort by
    // construction, so Preview is unaffected.
    if (!simPos && isFarFromResort(userPos)) return null;
    const waypoints = navRoute.waypoints ?? [];
    let passed = waypointProgress.current?.route === navRoute ? waypointProgress.current.passed : 0;
    const snap = androidReading ? androidReading.snap : previewMode
      ? previewReading?.snap ?? (simPos?.path === navPath ? simPos.snap : null)
      : snapToRoute(navPath, userPos.lon, userPos.lat,
        passed ? waypoints[passed - 1].afterLeg + 1 : 0, waypoints[passed]?.afterLeg);
    if (!snap) return null;
    if (androidReading) {
      passed = androidReading.passed;
    } else if (previewMode) {
      passed = waypoints.filter(point => snap.s >= navPath.legEndS[point.afterLeg]).length;
    } else {
      const next = waypoints[passed];
      const point = next && nodeMap.get(next.nodeId)?.point;
      if (next && point && userPos.accuracy > 0 && userPos.accuracy <= 25
        && Date.now() - userPos.ts <= 10_000 && snap.leg === next.afterLeg
        && haversineM({ ...userPos, ele: null }, point) <= Math.max(12, userPos.accuracy)) passed++;
    }
    const { traveled, remaining } = sliceAt(navPath, snap.s);
    const render: NavRender = { lon: snap.lon, lat: snap.lat, bearing: snap.bearing, traveled, remaining };
    const curLeg = navRoute.legs[snap.leg];
    return {
      snap,
      render,
      rem: remainingStats(navRoute, navPath, snap),
      step: nextStep(navRoute, navPath, snap),
      // "Off route" means *you* strayed, and it is only ever a true statement about a fix that is
      // actually on the mountain - the far case never reaches here (it returns null above), which
      // is what stops a red off-route alarm from naming the same fact twice and telling the user to
      // ski back to a line they are nowhere near.
      offRoute: snap.offM > Math.max(30, (userPos.accuracy || 0) + 20),
      legKind: curLeg?.kind,
      legColor: curLeg?.color,
      legIndex: snap.leg,
      passed,
    };
  }, [navRoute, navPath, userPos, simPos, previewMode, androidReading, previewReading, isFarFromResort, nodeMap]);
  if (navRoute && androidReading) waypointProgress.current = { route: navRoute, passed: androidReading.passed };
  if (navRoute && navData && !previewMode) waypointProgress.current = { route: navRoute, passed: navData.passed };
  if (navRoute && navData && !previewMode && !navData.offRoute) navProgress.current = { route: navRoute, leg: navData.legIndex };
  const firstRemainingLeg = navData && !navData.offRoute ? navData.legIndex
    : navProgress.current?.route === navRoute ? navProgress.current.leg : 0;
  const newlyBlocked = useMemo(
    () => navRoute ? closedRemainingEdges(navRoute, currentClosedEdgeIds, firstRemainingLeg) : [],
    [navRoute, currentClosedEdgeIds, firstRemainingLeg],
  );
  const unsupportedOpenings = useCallback((confirmed: ReadonlySet<string>) => {
    const ids = navRoute?.stats.operatingStatus?.liveOpeningEdgeIds;
    if (!navRoute || !ids?.length) return [];
    return navRoute.legs.slice(firstRemainingLeg).flatMap(leg => {
      const id = edgeMap.get(leg.edgeId)?.routeStartParentId ?? leg.edgeId;
      return ids.includes(id) && !confirmed.has(id) ? [id] : [];
    });
  }, [navRoute, firstRemainingLeg, edgeMap]);
  const lostOpenings = useMemo(() => {
    const unsupported = new Set(unsupportedOpenings(openEvidence.open));
    return navRoute?.legs.slice(firstRemainingLeg)
      .filter(leg => unsupported.has(edgeMap.get(leg.edgeId)?.routeStartParentId ?? leg.edgeId))
      .map(leg => leg.edgeId) ?? [];
  }, [navRoute, firstRemainingLeg, edgeMap, unsupportedOpenings, openEvidence.open]);
  useEffect(() => {
    setNavClosureHold(previous => {
      if (!navRoute) return null;
      const held = previous?.route === navRoute ? previous.edgeIds : [];
      const remaining = heldClosureEdges(navRoute, held, [...newlyBlocked, ...lostOpenings], firstRemainingLeg);
      if (!remaining.length) return null;
      if (previous?.route === navRoute && JSON.stringify(previous.edgeIds) === JSON.stringify(remaining)) return previous;
      return { route: navRoute, edgeIds: remaining };
    });
  }, [navRoute, newlyBlocked, lostOpenings, firstRemainingLeg]);
  const heldRemaining = navRoute && navClosureHold?.route === navRoute
    ? closedRemainingEdges(navRoute, new Set(navClosureHold.edgeIds), firstRemainingLeg) : [];
  const navNeedsReview = newlyBlocked.length > 0 || heldRemaining.length > 0 || lostOpenings.length > 0;
  const upcomingLeg = navRoute?.legs[firstRemainingLeg];
  const onStartingLift = startingOnLift && upcomingLeg?.kind === 'lift'
    && !!edgeMap.get(upcomingLeg.edgeId)?.routeStartParentId;
  const navRestrictionNotice: TextRef | undefined = navNeedsReview
    ? { key: newlyBlocked.length ? 'statusTrial.navClosed' : lostOpenings.length ? 'madonnaPilot.openingUnverified' : 'statusTrial.navReview' }
    : androidReading?.reason === 'needsReview' ? { key: 'nav.android.needsReview' } : undefined;
  const routeOpeningNotice = navRoute && !navRestrictionNotice && navRoute.stats.operatingStatus?.liveOpeningEdgeIds?.length
    ? navRoute.stats.operatingStatus.notice : undefined;
  const statusNotice = liveStatusOutage ? { key: 'liveStatus.mapUnavailable' }
    : navRoute && statusTrial.enabled
      ? routeOpeningNotice ?? ((statusTrial.usableReport && statusTrial.assessment.refreshRecommended)
        || (!wantsLiveStatus && !statusTrial.usableReport) || navRestrictionNotice ? statusTrial.navNotice : undefined)
      : undefined;
  const androidExpiresAt = navRoute ? androidRouteExpiry(navRoute) : null;
  const androidBlocked = navNeedsReview || (androidExpiresAt !== null && !statusTrial.usableReport);
  useEffect(() => {
    if (androidLive && androidTripId) updateAndroidTrip(androidTripId, androidBlocked, androidExpiresAt, voiceGuidance);
    if (nativePreview && androidTripId) updateAndroidTrip(androidTripId, navNeedsReview, null, voiceGuidance);
  }, [androidLive, androidTripId, androidBlocked, androidExpiresAt, voiceGuidance, updateAndroidTrip, nativePreview, navNeedsReview]);
  const previewHasRealFix = previewMode && !!live.position && !isFarFromResort(live.position);
  const voicePath = navPath?.totalM && (previewMode ? !previewHasRealFix && !nativePreview : !simPos) ? navPath : null;
  const voiceShortcutAvailable = !!navPath?.totalM;
  const voiceMenuOpen = voiceShortcutAvailable && overflowMenu?.source === 'speaker';
  const voiceSample = useMemo<VoiceSample | null>(() => {
    const position = previewMode
      ? (simPos ? { ...simPos, speed: simPos.advanceMps } : null)
      : live.tracking ? live.position : null;
    // Use the map's review gate, including closures held for review after the feed expires.
    if (!voicePath || navNeedsReview || !navRoute || !navData || navData.offRoute || !position) return null;
    const { snap, step, rem } = navData;
    const uncertain = (leg: number) => {
      const edge = edgeMap.get(navRoute.legs[leg]?.edgeId);
      return !edge || !!(edge.synthetic || edge.custom || edge.offPiste)
        || openEvidence.skiOuts.has(edge.routeStartParentId ?? edge.id)
        || openEvidence.pisteAccess.has(edge.routeStartParentId ?? edge.id);
    };
    return {
      position, snap, step, remainingM: rem.distM,
      uncertainApproach: uncertain(snap.leg) || (step.next != null && uncertain(step.current?.toLeg ?? snap.leg)),
      uncertainNext: step.next != null && uncertain(step.next.fromLeg),
      previewJump: previewMode && simPos?.previewJump,
    };
  }, [navData, navRoute, voicePath, navNeedsReview, previewMode, simPos, live.tracking, live.position, edgeMap,
    openEvidence.skiOuts, openEvidence.pisteAccess]);
  const navVoice = useNavigationVoice(voicePath, voiceSample, previewMode ? 'preview' : 'live',
    voiceGuidance && !androidLive && !nativePreview, language, t, notify);
  const voiceStatus = nativePreview
    ? !voiceGuidance ? 'off' : previewReading?.active ? previewReading.voiceStatus : 'ready'
    : androidLive ? voiceGuidance ? androidReading?.voiceStatus ?? 'starting' : 'off' : navVoice.status;
  const retryNavigationVoice = () => {
    if (androidLive && androidTripId) updateAndroidTrip(androidTripId, androidBlocked, androidExpiresAt, voiceGuidance, true);
    else if (nativePreview && androidTripId) updateAndroidTrip(androidTripId, navNeedsReview, null, voiceGuidance, true);
    else if (!androidLive && !nativePreview) navVoice.activate();
  };
  useEffect(() => {
    if (storedVoiceGuidance === null) notify(t('nav.voice.notLoaded'), 'warning');
  }, [storedVoiceGuidance, notify, t]);
  const onVoiceChange = (enabled: boolean) => {
    setVoiceGuidance(enabled);
    if (!saveVoiceGuidance(enabled)) notify(t('nav.voice.notSaved'), 'warning');
    if (!enabled) navVoice.disable();
    else if (voicePath && !androidLive) navVoice.activate();
  };

  const warnAndroidPreview = useEffectEvent(() => notify(t('nav.android.previewUnavailable'), 'warning'));
  useEffect(() => {
    if (previewReading && !previewReading.active && previewReading.failed) warnAndroidPreview();
  }, [previewReading]);
  const previewSkipBoundary = previewReading?.playback?.skipBoundary;

  /**
   * Is there a position the follow camera may legitimately fly to?
   *
   * The camera used to follow whatever `userPos` held, which is wrong the moment the real fix is
   * nowhere near the mountain: leaving Preview clears `simPos` while `following` is still true, so
   * the map eased straight from Madonna to the user's real position in another country. A
   * simulated position is at the resort by construction; a real one has to earn it.
   */
  const posAtResort = !!simPos || (!!navigationPosition && !isFarFromResort(navigationPosition));

  // Offer Preview when navigation cannot work for real. Three ways in: the location was refused or
  // errored; a good fix arrived but it is nowhere near the mountain; or nothing arrived at all
  // within a grace period (permission dialog left unanswered, indoors with no fix).
  useEffect(() => {
    if (!navRoute || previewMode || simPos || previewAsked.current) return;
    if (live.error && !androidReading) {
      previewAsked.current = true;
      setPreviewPrompt('noFix');
      return;
    }
    if (navigationPosition && isFarFromResort(navigationPosition)) {
      previewAsked.current = true;
      setPreviewPrompt('far');
      return;
    }
    if (navigationPosition) return;
    const id = window.setTimeout(() => {
      if (previewAsked.current) return;
      previewAsked.current = true;
      setPreviewPrompt('noFix');
    }, 12_000);
    return () => window.clearTimeout(id);
  }, [navRoute, previewMode, simPos, live.error, navigationPosition, androidReading, isFarFromResort]);

  // Self-cancelling: the instant a real fix places the user at the resort, Preview must stand down.
  // A simulated position while someone is actually skiing is the one genuinely dangerous state.
  const leavePreviewForRealFix = useEffectEvent(() => {
    if (androidTripPreview) stopAndroidTrip();
    setPreviewMode(false);
    setSimPos(null);
    notify(t('preview.endedRealFix'), 'info');
    if (navRoute) beginAndroidNavigation(navRoute, edgeMap, nodeMap, true);
  });
  useEffect(() => {
    if (previewHasRealFix) leavePreviewForRealFix();
  }, [previewHasRealFix]);

  const onLocateToggle = () => {
    // In Preview there is no real location to fall back to, so the FAB only
    // toggles camera-follow. Clearing simPos here would drop the overlay back
    // to "waiting for location" — the exact dead end Preview exists to escape.
    if (previewMode || androidLive) {
      setFollowing((f) => !f);
      notify(t(following ? 'app.notice.followingOff' : 'app.notice.followingOn'), 'info');
      return;
    }
    if (!live.tracking && !simPos) {
      live.start();
      setFollowing(true);
      notify(t('app.notice.followingOn'), 'info');
    } else if (!following) {
      setFollowing(true);
      // Be honest rather than appear broken: follow is on, but the camera will stay on the mountain
      // until there is a fix here, so say so instead of leaving a lit FAB and a motionless map.
      notify(
        posAtResort ? t('app.notice.followingRecentered') : t('app.notice.followingFar'),
        posAtResort ? 'info' : 'warning',
      );
    } else {
      live.stop();
      setSimPos(null);
      setFollowing(false);
      notify(t('app.notice.followingOff'), 'info');
    }
  };

  const startNav = () => {
    if (!selected || !plannerGraph) {
      notify(t('app.notice.navNoRoute'), 'warning');
      return;
    }
    const context = planningContext('now');
    const openingUnverified = selected.stats.operatingStatus?.liveOpeningEdgeIds?.some(id => !context.openEvidence.open.has(id));
    const closedKeys = selected.fixedDescentStart !== undefined || selected.signedCircuit
      ? [...context.closedKeys, ...unsupportedOpenings(context.openEvidence.open).map(id => `edge:${id}`)]
      : context.closedKeys;
    const current = openingUnverified ? null
      : routeForNavigation(plannerGraph, prefs, selected, closedKeys, new Date(context.at));
    if (!current) {
      notify(t('statusTrial.routeChanged'), 'warning');
      setPlan(null);
      setPanelOpen(true);
      setOpenSection('plan');
      return;
    }
    const route = stampRoute(current, context);
    rememberNavigation(route);
    setNavClosureHold(null);
    setNavRoute(route);
    setFollowing(true);
    setPanelOpen(false);
    previewAsked.current = false;
    if (isAndroidApp) beginAndroidNavigation(route);
    else {
      if (!live.tracking && !simPos) live.start();
      if (voiceGuidance && current.legs.length) navVoice.activate('live');
    }
  };
  /**
   * Tear down navigation itself - the route being followed, the simulation, and the follow camera -
   * without touching what was computed. Shared by `exitNav` (which additionally drops the plan) and
   * by any action that starts showing something else on the map: navigation is a full-screen mode,
   * so leaving it running underneath a different answer gives the user two of them at once.
   */
  const stopNavigation = () => {
    stopAndroidTrip();
    recovery.current = null;
    clearSavedNavigation();
    navVoice.disable();
    if (overflowMenu?.source === 'speaker') setOverflowMenu(null);
    setNavRoute(null);
    setNavClosureHold(null);
    navProgress.current = null;
    waypointProgress.current = null;
    setSimPos(null);
    setPreviewMode(false);
    setPreviewPrompt(null);
    // Once the simulation stops there may be nothing worth following: leaving follow mode on would
    // light the locate FAB while the camera deliberately ignores a fix that isn't at the resort.
    if (!live.position || isFarFromResort(live.position)) {
      setFollowing(false);
      live.stop();
    }
    setPreviewDismissed(false);
  };
  /**
   * "Not now" on the Preview offer.
   *
   * Declining has to LEAVE navigation, not sit in it. The offer only ever appears when we cannot
   * see the skier on the mountain, and a nav overlay in that state is not merely useless - it
   * snaps a fix from another country onto the route and prints a distance-to-turn and an ETA off
   * it, which are fabricated numbers wearing the costume of live guidance.
   *
   * Unlike `exitNav` this keeps the computed plan: the route, its options and its step list are
   * exactly what is still worth reading without a position, so the panel is opened on them.
   */
  const declinePreview = () => {
    stopNavigation();
    setOpenSection('routes');
    setPanelOpen(true);
    notify(t('preview.declined'), 'info');
  };
  const exitNav = () => {
    stopNavigation();
    // Return to a clean map: drop the computed routes (options list, drawn line, preview card),
    // but keep the From/To selections so re-planning is one tap.
    setPlan(null);
    setSelectedRoute(0);
    setSelectedRange(null);
    setFocusGeometry(null);
  };
  const finishAndroidNavigation = useEffectEvent((failed: boolean) => {
    if (failed) notify(t('nav.android.startFailed'), 'warning');
    else exitNav();
  });
  useEffect(() => {
    if (androidLive && androidState && !androidState.active && !androidState.starting) finishAndroidNavigation(!!androidState.failed);
  }, [androidLive, androidState]);
  useEffect(() => {
    if (simPos && androidTripId && !androidTripPreview) stopAndroidTrip();
  }, [simPos, androidTripId, androidTripPreview, stopAndroidTrip]);
  /**
   * Start over: drop both the inputs and everything computed from them in one action.
   *
   * `exitNav` above does the *outputs* half and deliberately keeps From/To so re-planning is one
   * tap; this is the other intent — clear the form too. It stops at plan-owned state: the map
   * highlight (`focusGeometry`) belongs to the Longest-runs section, and planning already nulls it,
   * so there is never a stale route highlight left behind for this to clean up.
   */
  const clearPlan = () => {
    descentSections.current.clear();
    setFromNodeId(null);
    setEdgeStart(null);
    setStartChoices([]);
    startRequest.current++;
    setToNodeId(null);
    setFinishAnchor(null);
    setViaStops([]);
    setFromCustom(null);
    setToCustom(null);
    setPinMode(null);
    setPlan(null);
    setSelectedRoute(0);
    setSelectedRange(null);
    setPreviewDismissed(false);
  };
  // On mobile the bottom sheet must never overlap the navigation overlay.
  useEffect(() => { if (navRoute) setPanelOpen(false); }, [navRoute]);
  // Closing or reopening a run changes the question the Longest card answers, so a previously
  // computed answer is stale — same reasoning as the "allow poling" checkbox, which clears it too.
  useEffect(() => {
    setLongestRuns(null);
    setFocusGeometry(null);
  }, [closedKeys]);
  const rerouteFromHere = () => {
    if (navRoute?.signedCircuit) {
      notify(t('app.resort.iconicNoReroute'), 'warning');
      return;
    }
    if (navRoute?.fixedDescentStart !== undefined) {
      notify(t('longest.rerouteUnavailable'), 'warning');
      return;
    }
    if (onStartingLift) {
      notify(t('app.startPoint.waitForStation'), 'warning');
      return;
    }
    const destination = navRoute?.legs.at(-1)?.toNodeId ?? toNodeId;
    if (!effectiveGraph || !plannerGraph || !userPos || !destination || (!simPos && isFarFromResort(userPos))) {
      notify(t('statusTrial.rerouteNeedsFix'), 'warning');
      return;
    }
    const near = nearestNode(effectiveGraph, userPos.lon, userPos.lat);
    if (!near) { notify(t('statusTrial.rerouteNeedsFix'), 'warning'); return; }
    const context = planningContext('now');
    const passed = previewMode ? navData?.passed ?? 0
      : waypointProgress.current?.route === navRoute ? waypointProgress.current.passed : 0;
    const result = planItinerary(plannerGraph, {
      resortId,
      fromNodeId: near.id,
      toNodeId: destination,
      timing: { mode: 'now' },
      prefs,
      closedKeys: [...context.closedKeys, ...unsupportedOpenings(context.openEvidence.open).map(id => `edge:${id}`)],
    }, navRoute?.waypoints?.slice(passed).map(stop => stop.nodeId) ?? []);
    if (result.error || !result.routes.length) {
      notify(context.hasOperatorClosures ? t('statusTrial.noRoute')
        : result.error ? tr(t, result.error) : t('app.notice.navNoRouteHere'), 'warning');
      return;
    }
    const routes = result.routes.map(route => stampRoute(route, context));
    planStatusSignature.current = context.signature;
    setPlan({ ...result, routes });
    setPlanTimingMode('now');
    setSelectedRoute(0);
    setNavClosureHold(null);
    const saved = recovery.current;
    if (saved && saved.route === navRoute) {
      const offset = saved.trip.stops.length - (routes[0].waypoints?.length ?? 0);
      const trip = { ...saved.trip, savedAt: context.at, passed: offset };
      const stored = saved.stored && !previewMode && !simPos && saveNavigation(trip);
      recovery.current = { trip, offset, route: routes[0], stored };
    }
    if (nativePreview) stopAndroidTrip();
    setNavRoute(routes[0]);
    beginAndroidNavigation(routes[0]);
  };

  const rememberNavigation = (route: Route) => {
    if (route.signedCircuit) {
      // Generic recovery would re-plan the remaining waypoints without the signposted ways.
      recovery.current = null;
      clearSavedNavigation();
      return;
    }
    const first = route.legs[0];
    const last = route.legs.at(-1);
    if (!first || !last) return;
    const savedPoint = (id: string, label?: string, anchor?: EdgeStart) => {
      const point = nodeMap.get(id)?.point;
      const name = label ?? effectiveGraph?.points.find(item => item.nodeId === id)?.name ?? nodeMap.get(id)?.name;
      return point ? saveNavigationPoint(id, point, name, anchor?.nodeId === id ? anchor : undefined) : null;
    };
    const from = savedPoint(first.fromNodeId, fromCustom ?? undefined, activeEdgeStart ?? undefined);
    const to = savedPoint(last.toNodeId, toCustom ?? undefined, finishAnchor ?? undefined);
    const stops = (route.waypoints ?? []).map(waypoint => {
      const stop = viaStops.find(item => item.nodeId === waypoint.nodeId);
      return savedPoint(waypoint.nodeId, stop?.label, stop?.anchor);
    });
    if (!from || !to || stops.some(stop => !stop)) {
      recovery.current = null;
      clearSavedNavigation();
      notify(t('app.resume.notSaved'), 'warning');
      return;
    }
    const trip: SavedNavigation = {
      resortId, savedAt: Date.now(), from, to, stops: stops.filter(stop => stop !== null), passed: 0,
      requiresLiveReport: statusTrial.enabled,
      ...(route.fixedDescentStart !== undefined && effectiveGraph ? { fixedDescent: {
        graphVersion: effectiveGraph.generatedAt,
        edgeIds: route.legs.slice(route.fixedDescentStart).map(leg => leg.edgeId),
      } } : {}),
    };
    const stored = saveNavigation(trip);
    recovery.current = { trip, route, offset: 0, stored };
    if (!stored) notify(t('app.resume.notSaved'), 'warning');
  };

  const simulatedNavigation = previewMode || !!simPos;
  const passedLiveStops = androidReading?.passed ?? navData?.passed;
  useEffect(() => {
    const saved = recovery.current;
    if (!saved || saved.route !== navRoute) return;
    if (simulatedNavigation) {
      if (saved.stored) clearSavedNavigation();
      saved.stored = false;
      return;
    }
    const passed = Math.max(saved.trip.passed, saved.offset + (passedLiveStops ?? 0));
    if (saved.stored && passed === saved.trip.passed) return;
    saved.trip = { ...saved.trip, savedAt: Date.now(), passed };
    saved.stored = saveNavigation(saved.trip);
  }, [navRoute, passedLiveStops, simulatedNavigation]);

  const discardResume = () => {
    stopAndroidTrip();
    if (resumeRequestedAt !== null) live.stop();
    setResumeRequestedAt(null);
    setResumeOffer(null);
    setResumeError(null);
    clearSavedNavigation();
  };

  const requiresResumeReport = !!resumeOffer && (resumeOffer.requiresLiveReport || statusTrial.enabled);
  const resumeReportReady = !requiresResumeReport || (statusTrial.enabled && statusTrial.usableReport);
  const resumeMapReady = !!effectiveGraph && effectiveGraph.resortId === resumeOffer?.resortId;
  const requestResume = () => {
    if (!resumeOffer || !resumeMapReady || !resumeReportReady || resumeRequestedAt !== null) return;
    if (!isNavigationRecent(resumeOffer, Date.now())) {
      discardResume();
      notify(t('app.resume.expired'), 'warning');
      return;
    }
    setResumeError(null);
    setResumeRequestedAt(Date.now());
    live.start('fresh');
  };
  const resumeFromFix = useEffectEvent((position: LivePosition) => {
    if (!resumeOffer || !effectiveGraph || effectiveGraph.resortId !== resumeOffer.resortId) return;
    if (!isNavigationRecent(resumeOffer, Date.now())) {
      discardResume();
      notify(t('app.resume.expired'), 'warning');
      return;
    }
    const context = planningContext('now');
    setResumeRequestedAt(null);
    if (requiresResumeReport && !context.operatingStatus?.applied) {
      live.stop();
      setResumeError('liveUnavailable');
      return;
    }
    const safeClosedKeys = resumeOffer.fixedDescent
      ? [...context.closedKeys, ...unsupportedOpenings(context.openEvidence.open).map(id => `edge:${id}`)]
      : context.closedKeys;
    const resumed = planResumedNavigation(effectiveGraph, resumeOffer, position, prefs, safeClosedKeys, new Date(context.at));
    if (resumed.error) {
      live.stop();
      setResumeError(resumed.error);
      return;
    }
    const edges = new Map(resumed.graph.edges.map(edge => [edge.id, edge]));
    const routes = resumed.result.routes.map(route => stampRoute(route, context, edges));
    const route = routes[0];
    descentSections.current.clear();
    const offset = resumeOffer.stops.length - (route.waypoints?.length ?? 0);
    const trip = { ...resumeOffer, savedAt: context.at, passed: offset };
    const stored = saveNavigation(trip);
    recovery.current = { trip, route, offset, stored };
    setFromNodeId(resumed.from);
    setFromCustom(t('app.point.myLocation'));
    setEdgeStart(resumed.start ?? null);
    setToNodeId(resumed.to.nodeId);
    setToCustom(resumed.to.label ?? null);
    setFinishAnchor(resumed.to.anchor ?? null);
    setViaStops(resumed.remaining.slice(Math.max(0, offset - resumeOffer.passed))
      .map(point => ({ ...point, id: `via-${++startSequence.current}` })));
    setResumeOffer(null);
    setResumeError(null);
    setSharePrompt(false);
    sharedApplied.current = true;
    setPopup(null);
    setFocusGeometry(null);
    setPlan({ routes });
    planStatusSignature.current = context.signature;
    setPlanTimingMode('now');
    setSelectedRoute(0);
    setNavClosureHold(null);
    setFollowing(true);
    setPanelOpen(false);
    previewAsked.current = false;
    setNavRoute(route);
    if (isAndroidApp) {
      live.stop();
      beginAndroidNavigation(route, edges, new Map(resumed.graph.nodes.map(node => [node.id, node])));
    } else live.start();
    if (!stored) notify(t('app.resume.notSaved'), 'warning');
    if (voiceGuidance && !isAndroidApp) navVoice.activate('live');
  });
  useEffect(() => {
    if (resumeRequestedAt === null) return;
    const position = live.position;
    if (position && live.tracking && !resumeFixIssue(position, resumeRequestedAt, Date.now())) resumeFromFix(position);
    else if (!live.tracking && live.error) {
      setResumeRequestedAt(null);
      setResumeError(live.errorCode === 1 ? 'locationDenied' : 'locationUnavailable');
    }
  }, [resumeRequestedAt, live.position, live.tracking, live.error, live.errorCode]);
  const resumeTimedOut = useEffectEvent((requestedAt: number) => {
    const issue = resumeFixIssue(live.position, requestedAt, Date.now());
    stopLiveLocation();
    setResumeRequestedAt(null);
    setResumeError(issue ?? 'locationUnavailable');
  });
  useEffect(() => {
    if (resumeRequestedAt === null) return;
    const timer = window.setTimeout(() => resumeTimedOut(resumeRequestedAt), 15_000);
    return () => window.clearTimeout(timer);
  }, [resumeRequestedAt]);

  // Keep the screen awake while navigating, including after returning to a visible tab.
  const navigating = !!navRoute;
  useEffect(() => {
    if (!navigating || isAndroidApp || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let disposed = false;
    let pending = false;
    const req = async () => {
      if (disposed || pending || (lock && !lock.released) || document.visibilityState !== 'visible') return;
      pending = true;
      try {
        const granted = await navigator.wakeLock.request('screen');
        if (disposed) void granted.release();
        else lock = granted;
      } catch (error) {
        // The OS can deny a lock (e.g. low battery). Navigation still works while visible.
        console.debug('Navigation could not keep the screen awake.', error);
      } finally {
        pending = false;
      }
    };
    void req();
    const onVis = () => { void req(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVis);
      if (lock && !lock.released) void lock.release();
    };
  }, [navigating]);

  const applyMeasured = () => {
    const avg = measuredAverages(measured, MIN_SAMPLES);
    const colors = Object.keys(avg) as SpeedColor[];
    if (!colors.length) {
      notify(t('app.notice.speedsNotEnough'), 'warning');
      return;
    }
    setPrefs((p) => {
      // Measured GPS speeds are TRUE move speeds — divide out the per-colour snake factor to get
      // the PROGRESS speed the router needs, and flag that overrides are in use.
      const skiSpeedByColor = { ...p.speeds.skiSpeedByColor };
      for (const c of colors) if (avg[c] != null) skiSpeedByColor[c] = measuredTrueToProgressMps(avg[c] as number, c);
      return { ...p, useMeasuredSpeeds: true, speeds: { ...p.speeds, skiSpeedByColor } };
    });
    notify(t('app.notice.speedsOn'), 'success');
  };
  const resetMeasured = () => {
    resetMeasuredSamples();
    setPrefs((p) => ({ ...p, useMeasuredSpeeds: false, speeds: { ...p.speeds, skiSpeedByColor: {} } }));
  };
  // TRUE move speed per colour for display (progress × snake factor): the override when the user
  // opted into measured speeds, otherwise the model's derived progress speed.
  const estimatedByColor: Record<SpeedColor, number> = {
    green: (prefs.speeds.skiSpeedByColor.green ?? progressSpeedMps('green', prefs.skillLevel)) * SNAKE_FACTOR.green,
    blue: (prefs.speeds.skiSpeedByColor.blue ?? progressSpeedMps('blue', prefs.skillLevel)) * SNAKE_FACTOR.blue,
    red: (prefs.speeds.skiSpeedByColor.red ?? progressSpeedMps('red', prefs.skillLevel)) * SNAKE_FACTOR.red,
    black: (prefs.speeds.skiSpeedByColor.black ?? progressSpeedMps('black', prefs.skillLevel)) * SNAKE_FACTOR.black,
  };

  const invalidateItinerary = useCallback(() => {
    setPlan(null);
    setSelectedRange(null);
    setFocusGeometry(null);
  }, []);

  const chooseDestination = useCallback((target: Exclude<PointTarget, 'from'>, nodeId: string, label?: string, anchor?: EdgeStart) => {
    startRequest.current++;
    setStartChoices([]);
    if (target === 'to') {
      setToNodeId(nodeId);
      setToCustom(label ?? null);
      setFinishAnchor(anchor ?? null);
    } else {
      setViaStops(stops => stops.map(stop => stop.id === target ? { id: target, nodeId, label, anchor } : stop));
    }
    invalidateItinerary();
  }, [invalidateItinerary]);

  const chooseEdgePoint = useCallback((candidate: StartCandidate, target: PointTarget, savedLabel?: string) => {
    const nodeId = `route-start-${++startSequence.current}`;
    if (target !== 'from') {
      const pisteLabel = [candidate.edge.pisteRef, candidate.edge.pisteName].filter(Boolean).join(' · ');
      chooseDestination(target, nodeId, savedLabel ?? (pisteLabel || t('app.startPoint.pinned')), { candidate, nodeId });
      return;
    }
    setEdgeStart({ candidate, nodeId });
    setFromNodeId(nodeId);
    setFromCustom(savedLabel ?? null);
    setStartChoices([]);
    setPlan(null);
    setSelectedRange(null);
    setFocusGeometry(null);
    if (candidate.edge.kind === 'lift') setTimingMode('now');
  }, [chooseDestination, t]);

  const chooseStartNode = useCallback((id: string | null, label: string | null) => {
    startRequest.current++;
    setStartChoices([]);
    if (activeEdgeStart) {
      setEdgeStart(null);
    }
    invalidateItinerary();
    setFromNodeId(id);
    setFromCustom(label);
  }, [activeEdgeStart, invalidateItinerary]);

  const openSavedPlaces = (mode: PointTarget | 'manage') => {
    try {
      setPlaces(loadSavedPlaces());
      setPlacePin(null);
      setPinMode(null);
      startRequest.current++;
      setPlacesMode(mode);
    } catch (error) {
      console.warn('Could not read saved places.', error);
      notify(t('savedPlaces.readError'), 'warning');
    }
  };
  const savePlaceList = async (next: SavedPlace[]) => {
    try {
      await savePlaces(next);
      setPlaces(next);
      return true;
    } catch (error) {
      console.warn('Could not update saved places.', error);
      notify(t('savedData.writeError'), 'warning');
      return false;
    }
  };
  const useSavedPlace = (place: SavedPlace) => {
    if (!placesMode || placesMode === 'manage' || navRoute) return;
    const match = effectiveGraph?.resortId === resortId ? resolveSavedPlace(effectiveGraph, place) : null;
    if (!match) {
      notify(t('savedPlaces.noMatch'), 'warning');
      return;
    }
    if (match.kind === 'piste') chooseEdgePoint(match.candidate, placesMode, place.name);
    else if (placesMode === 'from') chooseStartNode(match.node.id, place.name);
    else chooseDestination(placesMode, match.node.id, place.name);
    setPlacesMode(null);
  };
  const finishPlacePin = () => {
    setPickingPlacePin(false);
    if (placePinRestorePanel.current) setPanelOpen(true);
    placePinRestorePanel.current = false;
  };

  const pickPointAt = useCallback((target: PointTarget, point: LonLat, radiusM: number,
    options?: { locationLabel?: string; tapDistancePx?: TapDistancePx }) => {
    if (!effectiveGraph) return;
    const { node, candidates } = findRouteStart(effectiveGraph, { ...point, ele: null }, radiusM, target === 'from', options?.tapDistancePx);
    if (node) {
      const label = options?.locationLabel ?? node.name ?? t('app.startPoint.pinned');
      if (target === 'from') chooseStartNode(node.id, label);
      else chooseDestination(target, node.id, label);
    } else if (candidates.length === 1 && candidates[0].edge.kind === 'piste') chooseEdgePoint(candidates[0], target);
    else if (candidates.length) {
      setChoiceTarget(target);
      setStartChoices(candidates);
    }
    else notify(t('app.startPoint.noMatch'), 'warning');
  }, [effectiveGraph, chooseEdgePoint, chooseStartNode, chooseDestination, notify, t]);

  // Enter map-pin mode; on mobile also minimise the sheet so the map is tappable.
  const enterPinMode = (which: PointTarget) => {
    startRequest.current++;
    setPinMode((cur) => {
      const next = cur === which ? null : which;
      if (next && isMobile) setPanelOpen(false);
      return next;
    });
  };
  const enterLinkPinMode = (which: 'from' | 'to') => {
    setLinkPinMode((cur) => {
      const next = cur === which ? null : which;
      // Picking an endpoint means clicking the map, which nothing covering the map can allow. The
      // sheet already yielded on mobile; the links dialog now yields at every width, and both are
      // restored below the moment the point lands.
      if (next) { setLinksOpen(false); if (isMobile) setPanelOpen(false); }
      return next;
    });
  };

  const pickLocationFor = (which: PointTarget) => {
    if (!effectiveGraph || !('geolocation' in navigator)) {
      notify(t('app.notice.geoUnavailable'), 'warning');
      return;
    }
    const request = ++startRequest.current;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (graphForStart.current !== effectiveGraph || startRequest.current !== request) return;
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        if (!(accuracy > 0 && accuracy <= 40)) {
          notify(t('app.startPoint.inaccurate'), 'warning');
          return;
        }
        pickPointAt(which, { lat, lon }, Math.max(20, accuracy), { locationLabel: t('app.point.myLocation') });
      },
      () => notify(t('app.notice.geoFailedPick'), 'warning'),
      { timeout: 5000, enableHighAccuracy: true },
    );
  };

  const doPlan = (fromId: string | null = fromNodeId, toId: string | null = toNodeId, stops = viaStops) => {
    if (selected?.signedCircuit) {
      notify(t('app.resort.iconicUsePreset'), 'info');
      return;
    }
    if (!fromId || !toId) {
      notify(t('app.notice.pickBoth'), 'warning');
      return;
    }
    if (!plannerGraph) {
      notify(t('app.startPoint.noMatch'), 'warning');
      return;
    }
    const mode = startingOnLift ? 'now' : timingMode;
    const context = planningContext(mode);
    const via = stops.flatMap(stop => stop.nodeId ? [stop.nodeId] : []);
    if (via.length !== stops.length) {
      notify(t('app.waypoints.pickEvery'), 'warning');
      return;
    }
    const now = new Date(context.at);
    const exact = mode === 'now' && selected?.fixedDescentStart !== undefined
      && selected.legs[0]?.fromNodeId === fromId && selected.legs.at(-1)?.toNodeId === toId
      && stops === viaStops ? selected : undefined;
    const constraints = unchangedDescentSections(descentSections.current, [fromId, ...via, toId]);
    const closedKeys = exact || constraints ? [...context.closedKeys,
      ...unsupportedOpenings(context.openEvidence.open).map(id => `edge:${id}`)] : context.closedKeys;
    const replay = exact && routeForNavigation(plannerGraph, prefs, exact, closedKeys, now);
    const result: PlanResult = exact
      ? replay ? { routes: [replay] } : { routes: [], error: { key: 'longest.runUnavailable' } }
      : planItinerary(plannerGraph, {
        resortId,
        fromNodeId: fromId,
        toNodeId: toId,
        timing: mode === 'arrive_by'
          ? { mode: 'arrive_by', time: new Date(arriveTime).toISOString() }
          : { mode: 'now' },
        prefs,
        closedKeys,
      }, via, now, constraints);
    result.routes = result.routes.map(route => stampRoute(route, context));
    planStatusSignature.current = context.signature;
    if (context.hasOperatorClosures && result.error?.key === 'plan.error.noneClosures') {
      result.error = { key: 'statusTrial.noRoute' };
    }
    setPlan(result);
    setPlanTimingMode(mode);
    setSelectedRoute(0);
    setSelectedRange(null);
    setFocusGeometry(null);
    setPanelOpen(false);
    // Bring the results into view: on mobile this selects the Plan tab (which carries the results);
    // on desktop the form and results are pinned open, so this only closes any secondary section.
    setOpenSection('routes');
    setPreviewDismissed(false);
    if (result.error) {
      notify(tr(t, result.error), 'warning');
      return;
    }
    // Frame the route we're about to show, the way the longest-run finder does. Without this the
    // camera stays wherever the user last left it, which after picking A and B is often nowhere
    // near the route.
    const first = result.routes[0];
    if (first) {
      const coords = first.legs.flatMap((l) => {
        const edge = edgeMap.get(l.edgeId);
        return edge ? edge.geometry.map((p) => [p.lon, p.lat] as [number, number]) : [];
      });
      if (coords.length >= 2) {
        fitSeq.current += 1;
        setFitRequest({ coords, seq: fitSeq.current });
      }
    }
    const codes = new Set(result.routes.flatMap((r) => r.warnings.map((w) => w.code)));
    const notes: string[] = [];
    if (codes.has('missing_opening_hours')) notes.push(t('app.notes.missingHours'));
    if (codes.has('using_default_wait')) notes.push(t('app.notes.defaultWait'));
    if (codes.has('using_default_speed')) notes.push(t('app.notes.defaultSpeed'));
    if (notes.length) notify(notes.join('\n'));
  };

  // ---- Share a location ------------------------------------------------------------------
  // Build a deep-link that opens SkiWays at this resort with `coord` as the destination.
  const buildShareUrl = (coord: LonLat, name?: string): string => {
    const url = new URL(androidWebOrigin ?? window.location.origin + window.location.pathname);
    url.searchParams.set('resort', resortId);
    url.searchParams.set('to', `${coord.lat.toFixed(5)},${coord.lon.toFixed(5)}`);
    if (name) url.searchParams.set('name', name);
    return url.toString();
  };

  const shareCoord = async (coord: LonLat, name: string | undefined, message: string) => {
    const url = buildShareUrl(coord, name);
    if (navigator.share) {
      try { await navigator.share({ title: 'SkiWays', text: message, url }); }
      catch { /* user cancelled the share sheet */ }
    } else if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(`${message}\n${url}`); notify(t('app.notice.shareCopied'), 'success'); }
      catch { setPopup(`${message}\n${url}`); }
    } else {
      setPopup(`${message}\n${url}`);
    }
  };

  const shareMyLocation = () => {
    setShareAnchor(null);
    const msg = t('app.share.msgMe');
    const me = t('app.point.myLocation');
    if (userPos) { void shareCoord({ lon: userPos.lon, lat: userPos.lat }, me, msg); return; }
    if (!('geolocation' in navigator)) { notify(t('app.notice.geoUnavailable'), 'warning'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => void shareCoord({ lon: p.coords.longitude, lat: p.coords.latitude }, me, msg),
      () => notify(t('app.notice.geoFailedShare'), 'warning'),
      { timeout: 5000 },
    );
  };

  // Recipient side: once the graph for the shared resort is ready, snap the shared point to the
  // nearest routable node and prefill it as the destination, then prompt the recipient. Getting
  // their current location + running the route happens when they tap "Navigate" (a user gesture),
  // handled by navigateToShared().
  useEffect(() => {
    if (sharedApplied.current || resumeOffer) return;
    if (deepLink.toLat == null || deepLink.toLon == null || !effectiveGraph) return;
    if (deepLink.resortId && resortId !== deepLink.resortId) return;
    sharedApplied.current = true;
    const dest = nearestNode(effectiveGraph, deepLink.toLon, deepLink.toLat);
    if (!dest) { notify(t('app.notice.sharePlaceFailed'), 'warning'); return; }
    setToNodeId(dest.id);
    setToCustom(deepLink.toName ? `📍 ${deepLink.toName}` : '📍 Shared location');
    setOpenSection('plan');
    setSharePrompt(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveGraph, resortId, resumeOffer]);

  // "Navigate" on the shared-location prompt: fetch the recipient's current location, set it as
  // the start, and run the route straight away (passing ids explicitly to avoid a stale-state race).
  const navigateToShared = (toId: string | null) => {
    setSharePrompt(false);
    if (!toId) return;
    if (!('geolocation' in navigator)) {
      notify(t('app.notice.geoUnavailableFrom'), 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const n = effectiveGraph ? nearestNode(effectiveGraph, pos.coords.longitude, pos.coords.latitude) : null;
        if (!n) { notify(t('app.notice.geoPlaceFailedFrom'), 'warning'); return; }
        chooseStartNode(n.id, t('app.point.myLocation'));
        doPlan(n.id, toId);
      },
      () => notify(t('app.notice.geoFailedFrom'), 'warning'),
      { timeout: 5000 },
    );
  };

  // Resolve a link endpoint to a concrete node id, creating a custom node for an arbitrary
  // point: snap to a nearby existing node, else attach onto the nearest piste (split it), else
  // a free node. Returns the node id/point and any new custom node to persist.
  const resolveLinkEnd = (
    end: LinkEnd,
  ): { id: string; point: GeoPoint; newNode?: CustomNode } | null => {
    if (!graph) return null;
    if (end.kind === 'node') {
      const n = nodeMap.get(end.nodeId);
      return n ? { id: n.id, point: n.point } : null;
    }
    const pt: GeoPoint = { lon: end.lon, lat: end.lat, ele: null };
    // 1) snap to a very near existing node
    let nn: GraphNode | undefined;
    let nnDist = Infinity;
    for (const n of graph.nodes) {
      const d = haversineM(pt, n.point);
      if (d < nnDist) { nnDist = d; nn = n; }
    }
    if (nn && nnDist <= LINK_NODE_SNAP_M) return { id: nn.id, point: nn.point };

    // 2) project onto the nearest piste edge (attach + split there)
    let bestEdge: GraphEdge | undefined;
    let bestProj: ReturnType<typeof projectOnPolyline> | undefined;
    for (const e of graph.edges) {
      if (e.kind !== 'piste' || e.geometry.length < 2) continue;
      const pr = projectOnPolyline(pt, e.geometry);
      if (pr.dist < (bestProj?.dist ?? Infinity)) { bestProj = pr; bestEdge = e; }
    }
    const id = `cn-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    if (bestEdge && bestProj && bestProj.dist <= LINK_EDGE_SNAP_M) {
      const node: CustomNode = { id, point: bestProj.point, attachEdgeId: bestEdge.id };
      return { id, point: bestProj.point, newNode: node };
    }
    // 3) free node — elevation from the nearest existing node
    const ele = nn?.point.ele ?? null;
    const node: CustomNode = { id, point: { lon: pt.lon, lat: pt.lat, ele } };
    return { id, point: node.point, newNode: node };
  };

  const addCustomLink = (color: LinkColor, direction: LinkDirection) => {
    if (!linkFrom || !linkTo) {
      notify(t('app.notice.linkPickBoth'), 'warning');
      return;
    }
    const a = resolveLinkEnd(linkFrom);
    const b = resolveLinkEnd(linkTo);
    if (!a || !b || a.id === b.id) {
      notify(t('app.notice.linkPickDistinct'), 'warning');
      return;
    }
    const len = distance3dM(a.point, b.point);
    const stamp = Date.now();
    const mk = (from: { id: string; point: GeoPoint }, to: { id: string; point: GeoPoint }, tag: string): GraphEdge => ({
      id: `cust-${stamp}-${tag}`,
      from: from.id,
      to: to.id,
      kind: color === 'none' ? 'connector' : 'piste',
      geometry: [from.point, to.point],
      lengthM: len,
      dropM: (to.point.ele ?? 0) - (from.point.ele ?? 0),
      color: color === 'none' ? undefined : color,
      pisteName: color === 'none' ? undefined : 'Custom link',
      connectorKind: color === 'none' ? 'flat_traverse' : undefined,
      synthetic: true,
      custom: true,
    });
    const added: GraphEdge[] = [];
    if (direction === 'ab' || direction === 'both') added.push(mk(a, b, 'ab'));
    if (direction === 'ba' || direction === 'both') added.push(mk(b, a, 'ba'));

    const newNodes = [a.newNode, b.newNode].filter((n): n is CustomNode => !!n);
    if (newNodes.length) {
      const nextNodes = [...customNodes, ...newNodes];
      setCustomNodes(nextNodes);
      saveCustomNodes(resortId, nextNodes);
    }
    const next = [...customEdges, ...added];
    setCustomEdges(next);
    saveCustomEdges(resortId, next);
    setLinkFrom(null);
    setLinkTo(null);
    notify(
      t('app.notice.linkAdded', {
        color: color === 'none' ? t('app.notice.linkColorFlat') : t(`color.${color}`),
        direction: direction === 'both' ? t('app.notice.linkDirBoth') : direction.toUpperCase(),
      }),
      'success',
    );
  };

  /** Drop custom nodes no longer referenced by any custom edge. */
  const gcCustomNodes = (edges: GraphEdge[]): void => {
    const used = new Set<string>();
    for (const e of edges) { used.add(e.from); used.add(e.to); }
    const kept = customNodes.filter((n) => used.has(n.id));
    if (kept.length !== customNodes.length) {
      setCustomNodes(kept);
      saveCustomNodes(resortId, kept);
    }
  };

  const clearCustomLinks = () => {
    setCustomEdges([]);
    saveCustomEdges(resortId, []);
    setCustomNodes([]);
    saveCustomNodes(resortId, []);
  };

  const deleteCustomLinks = (ids: string[]) => {
    const dead = new Set(ids);
    const next = customEdges.filter((e) => !dead.has(e.id));
    setCustomEdges(next);
    saveCustomEdges(resortId, next);
    gcCustomNodes(next);
  };

  const nodeLabelFor = (nodeId: string): string => {
    const p = graph?.points.find((x) => x.nodeId === nodeId);
    if (p) return bidiName(p.name);
    if (nodeId.startsWith('cn-')) {
      const cn = customNodes.find((n) => n.id === nodeId);
      return cn?.point.ele != null
        ? t('app.point.mapPointEle', { ele: Math.round(cn.point.ele) })
        : t('app.point.mapPoint');
    }
    const n = nodeMap.get(nodeId);
    if (n?.name) return bidiName(n.name);
    // Fall back to the nearest named point ("near X") so unnamed graph nodes read meaningfully.
    if (n && graph) {
      let best: (typeof graph.points)[number] | undefined;
      let bestD = Infinity;
      for (const q of graph.points) {
        const d = haversineM(n.point, q.point);
        if (d < bestD) {
          bestD = d;
          best = q;
        }
      }
      if (best && bestD <= 250) {
        const ele = n.point.ele != null ? ` · ${Math.round(n.point.ele)} m` : '';
        const named = bidiName(`${best.name}${ele}`);
        // Same spot (different node id) reads better without the "near" qualifier.
        return bestD <= 20 ? named : t('app.point.near', { name: named });
      }
    }
    if (n?.point.ele != null) return t('app.point.at', { ele: Math.round(n.point.ele) });
    return nodeId;
  };

  const computeLongestRun = () => {
    if (!effectiveGraph) return;
    const context = planningContext('now');
    const res = findLongestRuns(effectiveGraph, prefs, 3, context.closedKeys);
    if (!res.length) {
      setLongestRuns(null);
      notify(t('app.notice.longestNone'), 'warning');
      return;
    }
    const named = res.map((r) => ({
      ...r,
      startName: nodeLabelFor(r.startNodeId),
      endName: nodeLabelFor(r.endNodeId),
      usesInferred: r.edges.some((e) => e.synthetic && !e.custom),
      operatingStatus: routeStatus(r.edges.map(edge => edge.id), context),
    }));
    longestStatusSignature.current = context.signature;
    setLongestRuns(named);
    setLongestIdx(0);
    // Showing the longest run is a highlight, not a route — clear any route options so only
    // one thing glows on the map at a time. Navigation goes with them: it is a full-screen mode
    // that owns the whole map, so leaving it running under the longest-run highlight showed two
    // answers at once (the manoeuvre card and the Preview strip on top of the run just asked for).
    stopNavigation();
    setPlan(null);
    setSelectedRange(null);
    setFocusGeometry(named[0].coords);
    setLongestDismissed(false);
    setOpenSection('longest');
    // The card's tab is local state, so it could still be on Iconic or Stats from an earlier
    // visit. Computing runs is a request to see them.
    setResortTab('longest');
    // On mobile, reveal the map. The three runs are a HIGHLIGHT, and a highlight the sheet is
    // covering is not an answer. This was deliberately the other way round until the floating
    // LongestPreview card existed: closing the sheet then left an anonymous glowing line with no
    // way back to the list. The card carries the identity (rank, distance, descent, start -> end),
    // prev/next, and a Details button that reopens this section, so the list is one tap away and
    // the map is free. Desktop keeps the panel: there it is a sidebar, so closing it is pure loss.
    if (isMobile) setPanelOpen(false);
  };

  const stepLongest = (delta: number) => {
    if (!longestRuns || longestRuns.length === 0) return;
    const next = (longestIdx + delta + longestRuns.length) % longestRuns.length;
    setLongestIdx(next);
    setPlan(null);
    setSelectedRange(null);
    setFocusGeometry(longestRuns[next].coords);
  };

  const currentLongest = longestRuns && longestRuns.length ? longestRuns[longestIdx] : null;
  const iconicInputs = useRef({ prefs, signature: statusTrial.signature });
  iconicInputs.current = { prefs, signature: statusTrial.signature };
  const approachInputs = useRef({ run: currentLongest, prefs, signature: statusTrial.signature });
  approachInputs.current = { run: currentLongest, prefs, signature: statusTrial.signature };
  useEffect(() => {
    setLongestApproach(null);
    setApproachPin(pin => pin?.owner === 'longest' ? null : pin);
  }, [currentLongest, prefs, statusTrial.signature, effectiveGraph]);

  const planSelectedDescent = (
    run: NonNullable<typeof currentLongest>, graph: ResortGraph, from: string, anchor?: EdgeStart,
    originLabel = t('app.point.myLocation'),
  ) => {
    const context = planningContext('now');
    const closedKeys = [...context.closedKeys, ...unsupportedOpenings(context.openEvidence.open).map(id => `edge:${id}`)];
    const result = planWithApproach(graph, { resortId, prefs, closedKeys }, from, run.startNodeId,
      new Date(context.at), at => {
        const replay = routeForEdges(graph, prefs, run.edges, 'longest-run', closedKeys, at);
        return replay ? { routes: [{ ...replay, fixedDescentStart: 0 }] }
          : { routes: [], error: { key: 'longest.runUnavailable' } };
      });
    const planned = result.routes[0];
    if (!planned) {
      if (result.error?.key === 'app.approach.noRoute') setLongestApproach('noRoute');
      else {
        setLongestApproach(null);
        notify(result.error ? tr(t, result.error) : t('longest.runUnavailable'), 'warning');
      }
      return;
    }
    startRequest.current++;
    setLongestApproach(null);
    setStartChoices([]);
    setPinMode(null);
    setFromNodeId(from);
    setFromCustom(from === run.startNodeId ? run.startName : originLabel);
    setEdgeStart(anchor ?? null);
    const junctions = descentPlanStops(graph, planned);
    descentSections.current = descentPlanSections(planned, junctions);
    setViaStops(junctions.map(nodeId => ({
      id: `via-${++startSequence.current}`,
      nodeId,
      label: nodeId === run.startNodeId ? run.startName : nodeLabelFor(nodeId),
    })));
    setToNodeId(run.endNodeId);
    setToCustom(run.endName);
    setFinishAnchor(null);
    setTimingMode('now');
    setFocusGeometry(null);
    const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
    const route = stampRoute(planned, context, edges);
    planStatusSignature.current = context.signature;
    setPlan({ routes: [route] });
    setPlanTimingMode('now');
    setSelectedRoute(0);
    setSelectedRange(null);
    setPreviewDismissed(false);
    setPanelOpen(true);
    setOpenSection('plan');
    fitSeq.current += 1;
    setFitRequest({ seq: fitSeq.current, coords: route.legs.flatMap(leg =>
      edges.get(leg.edgeId)?.geometry.map(({ lon, lat }) => [lon, lat] as [number, number]) ?? []) });
  };

  const skiSelectedDescent = () => {
    if (!effectiveGraph || !currentLongest) return;
    setApproachPin(null);
    setIconicStart(null);
    const position = live.position;
    const now = Date.now();
    if (position && !resumeFixIssue(position, now - 10_000, now)) {
      const { node } = findRouteStart(effectiveGraph, { ...position, ele: null }, Math.max(12, position.accuracy));
      if (node?.id === currentLongest.startNodeId) {
        planSelectedDescent(currentLongest, effectiveGraph, currentLongest.startNodeId);
        return;
      }
    }
    setLongestApproach('offer');
  };

  const guideToDescent = () => {
    if (!effectiveGraph || !currentLongest) return;
    if (!('geolocation' in navigator)) {
      setLongestApproach('noFix');
      return;
    }
    const request = ++startRequest.current;
    const run = currentLongest;
    const inputs = approachInputs.current;
    const stillCurrent = () => graphForStart.current === effectiveGraph && startRequest.current === request
      && approachInputs.current.run === inputs.run && approachInputs.current.prefs === inputs.prefs
      && approachInputs.current.signature === inputs.signature;
    setApproachPin(null);
    setLongestApproach('locating');
    navigator.geolocation.getCurrentPosition(({ coords, timestamp }) => {
      if (!stillCurrent()) return;
      const now = Date.now();
      const fix = { lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy,
        heading: coords.heading, speed: coords.speed, ts: timestamp };
      if (resumeFixIssue(fix, now - 10_000, now)) {
        setLongestApproach('noFix');
        return;
      }
      const origin = resolveApproachOrigin(effectiveGraph, fix, `route-start-${++startSequence.current}`);
      if (!origin) {
        setLongestApproach('noMatch');
        return;
      }
      planSelectedDescent(run, origin.graph, origin.from, origin.anchor);
    }, () => { if (stillCurrent()) setLongestApproach('noFix'); }, { timeout: 5000, enableHighAccuracy: true });
  };

  const planSelectedCircuit = (
    selection: NonNullable<typeof iconicStart>, graph: ResortGraph, from: string, anchor?: EdgeStart,
    originLabel = t('app.point.myLocation'),
  ) => {
    const context = planningContext('now');
    const closedKeys = [...context.closedKeys, ...unsupportedOpenings(context.openEvidence.open).map(id => `edge:${id}`)];
    const now = new Date(context.at);
    const split = selection.entry === null && anchor && effectiveGraph ? graphWithPisteStops(effectiveGraph, [anchor]) : null;
    const direct = split ? planNearestIconicRoute(split, selection.route, from, prefs, closedKeys, now, true) : null;
    const joinsAtPin = !!direct?.routes.length;
    const result = joinsAtPin ? direct! : selection.entry === null
      ? planNearestIconicRoute(graph, selection.route, from, prefs, closedKeys, now)
      : planIconicRoute(graph, selection.route, selection.entry, from, prefs, closedKeys, now);
    if (!result.routes.length) {
      setIconicStart({ ...selection, locating: false, error: result.error?.key ?? 'app.resort.iconicNoRoute' });
      return;
    }
    const entry = result.routes[0].legs.at(-1)!.toNodeId;
    const edges = new Map((joinsAtPin ? split! : graph).edges.map(edge => [edge.id, edge]));
    const routes = result.routes.map(route => stampRoute(route, context, edges));
    const label = (id: string) => selection.route.waypoints.find(point => point.nodeId === id)?.name
      ?? (id === from && anchor ? originLabel : nodeLabelFor(id));
    descentSections.current.clear();
    startRequest.current++;
    setIconicStart(null);
    setStartChoices([]);
    setPinMode(null);
    setFromNodeId(from);
    setFromCustom(from === entry ? label(from) : originLabel);
    setEdgeStart(anchor ?? null);
    setViaStops((routes[0].waypoints ?? []).map(({ nodeId }) =>
      ({ id: `via-${++startSequence.current}` as const, nodeId, label: label(nodeId) })));
    setToNodeId(entry);
    setToCustom(label(entry));
    setFinishAnchor(joinsAtPin ? anchor ?? null : null);
    setFocusGeometry(null);
    setTimingMode('now');
    planStatusSignature.current = context.signature;
    setPlan({ routes });
    setPlanTimingMode('now');
    setSelectedRoute(0);
    setSelectedRange(null);
    setPreviewDismissed(false);
    setPanelOpen(false);
    setOpenSection('routes');
    setFitRequest({ seq: ++fitSeq.current, coords: routes[0].legs.flatMap(leg =>
      edges.get(leg.edgeId)?.geometry.map(({ lon, lat }) => [lon, lat] as [number, number]) ?? []) });
  };

  const planIconicFromLocation = () => {
    if (!iconicStart || !effectiveGraph) return;
    const selection = iconicStart;
    const showError = (error: string) => setIconicStart({ ...selection, locating: false, error });
    if (!('geolocation' in navigator)) {
      showError('app.approach.noFix');
      return;
    }
    const request = ++startRequest.current;
    const signature = statusTrial.signature;
    const stillCurrent = () => graphForStart.current === effectiveGraph && startRequest.current === request;
    setApproachPin(null);
    setIconicStart({ ...selection, locating: true, error: undefined });
    navigator.geolocation.getCurrentPosition(({ coords, timestamp }) => {
      if (!stillCurrent()) return;
      if (iconicInputs.current.prefs !== prefs || iconicInputs.current.signature !== signature) {
        showError('statusTrial.routeChanged');
        return;
      }
      const now = Date.now();
      const fix = { lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy,
        heading: coords.heading, speed: coords.speed, ts: timestamp };
      if (resumeFixIssue(fix, now - 10_000, now)) {
        showError('app.approach.noFix');
        return;
      }
      const origin = resolveApproachOrigin(effectiveGraph, fix, `route-start-${++startSequence.current}`);
      if (!origin) {
        showError('app.approach.noMatch');
        return;
      }
      planSelectedCircuit(selection, origin.graph, origin.from, origin.anchor);
    }, () => { if (stillCurrent()) showError('app.approach.noFix'); }, { timeout: 5000, enableHighAccuracy: true });
  };

  const enterApproachPinMode = (owner: NonNullable<typeof approachPin>['owner']) => {
    if (!effectiveGraph) return;
    startRequest.current++;
    setPinMode(null);
    setLinkPinMode(null);
    setStartChoices([]);
    setFollowing(false);
    if (globalView) setGlobalView(false);
    if (owner === 'iconic') setIconicStart(selection => selection && { ...selection, error: undefined });
    else setLongestApproach('offer');
    setApproachPin({ owner, restorePanel: isMobile && panelOpen });
    if (isMobile) setPanelOpen(false);
  };

  const returnFromApproachPin = () => {
    if (approachPin?.restorePanel) setPanelOpen(true);
    setApproachPin(null);
  };

  const planFromApproachPin = (graph: ResortGraph, from: string, originLabel: string, anchor?: EdgeStart) => {
    const owner = approachPin?.owner;
    returnFromApproachPin();
    if (owner === 'iconic' && iconicStart) {
      planSelectedCircuit(iconicStart, graph, from, anchor, originLabel);
    } else if (owner === 'longest' && currentLongest) {
      planSelectedDescent(currentLongest, graph, from, anchor, originLabel);
    }
  };

  const planFromApproachCandidate = (candidate: StartCandidate) => {
    if (!effectiveGraph) return;
    const origin = resolveApproachCandidate(effectiveGraph, candidate, `route-start-${++startSequence.current}`);
    if (origin) {
      planFromApproachPin(origin.graph, origin.from, t('app.startPoint.pinned'), origin.anchor);
    } else {
      const owner = approachPin?.owner;
      returnFromApproachPin();
      if (owner === 'iconic') setIconicStart(selection => selection && { ...selection, error: 'app.approach.noMatch' });
      else if (owner === 'longest') setLongestApproach('noMatch');
    }
  };

  const selectingApproachPin = !!approachPin && !approachPin.choices;

  const handleMapClick = (point: LonLat, tapDistancePx: TapDistancePx) => {
    if (pickingPlacePin) {
      const match = !globalView && effectiveGraph?.resortId === resortId
        ? matchSavedPlacePin(effectiveGraph, point, tapDistancePx) : null;
      if (match) {
        setPlacePin(match);
        finishPlacePin();
      } else notify(t('savedPlaces.pinNoMatch'), 'warning');
      return;
    }
    if (selectingApproachPin) {
      if (!effectiveGraph || globalView) {
        notify(t('app.approach.noMatch'), 'warning');
        return;
      }
      const { node, candidates } = findRouteStart(effectiveGraph, { ...point, ele: null }, 32, false, tapDistancePx);
      if (node) {
        planFromApproachPin(effectiveGraph, node.id, node.name ?? t('app.startPoint.pinned'));
      } else if (candidates.length === 1) {
        planFromApproachCandidate(candidates[0]);
      } else if (candidates.length) {
        if (approachPin.restorePanel) setPanelOpen(true);
        setApproachPin({ ...approachPin, restorePanel: false, choices: candidates });
      } else {
        notify(t('app.startPoint.noMatch'), 'warning');
      }
      return;
    }
    if (linkPinMode) {
      const label = `📍 map point`;
      if (linkPinMode === 'from') setLinkFrom({ kind: 'point', lon: point.lon, lat: point.lat, label });
      else setLinkTo({ kind: 'point', lon: point.lon, lat: point.lat, label });
      setLinkPinMode(null);
      setLinksOpen(true);
      if (isMobile) setPanelOpen(true);
      return;
    }
    if (!pinMode || !effectiveGraph) return;
    startRequest.current++;
    pickPointAt(pinMode, point, 32, { tapDistancePx });
    setPinMode(null);
    if (isMobile) setPanelOpen(true);
  };

  const handleStepClick = (routeIndex: number, fromLeg: number, toLeg: number) => {
    if (routeIndex !== selectedRoute) {
      setSelectedRoute(routeIndex);
      setSelectedRange([fromLeg, toLeg]);
    } else {
      setSelectedRange((cur) => (cur && cur[0] === fromLeg && cur[1] === toLeg ? null : [fromLeg, toLeg]));
    }
  };

  // --- Closures (assumed-open reality: user marks lifts/runs closed) ---
  const applyClosures = (next: string[]) => {
    closedRef.current = next;
    setClosedKeys(next);
    saveClosures(resortId, next);
    // Re-plan so routes immediately avoid (or re-include) the closure.
    if (selected?.fixedDescentStart !== undefined || navRoute?.fixedDescentStart !== undefined
      || selected?.signedCircuit || navRoute?.signedCircuit) {
      if (!navRoute) {
        setPlan(null);
        setSelectedRange(null);
        notify(t('statusTrial.routeChanged'), 'warning');
      }
    } else if (fromNodeId && toNodeId) doPlan();
  };

  const markClosed = (key: string, label: string) => {
    if (closedRef.current.includes(key)) return;
    applyClosures([...closedRef.current, key]);
    notify(t('app.notice.closedMarked', { label }), 'success');
  };

  const reopenClosure = (key: string) => applyClosures(closedRef.current.filter((k) => k !== key));
  const reopenAllClosures = () => applyClosures([]);

  // Everything the user could close, whether or not a route has ever used it. Built from the
  // EFFECTIVE graph so a custom link's terrain is covered too.
  const closable = useMemo(() => (effectiveGraph ? closableItems(effectiveGraph) : []), [effectiveGraph]);

  const closeFromPicker = (item: ClosableItem) => markClosed(item.key, item.label);

  const closedGeometry = useMemo(() => {
    if (!effectiveGraph) return [];
    const reviewed = liveStatusApplied ? madonnaTrial.assessment.reviewedItems : [];
    return closedGeometries(effectiveGraph, currentClosedKeys, {
      manualKeys: closedKeys,
      reportedOpenEdgeIds: new Set(reviewed.filter(item => item.canShowSharedOpen).flatMap(item => item.edgeIds)),
      shareableClosedEdgeIds: new Set(reviewed.filter(item => item.canShareClosureOverlay).flatMap(item => item.edgeIds)),
    });
  }, [effectiveGraph, currentClosedKeys, closedKeys, liveStatusApplied, madonnaTrial.assessment.reviewedItems]);

  const locateClosure = (key: string) => {    if (!effectiveGraph) return;
    const coords = geometryForClosure(effectiveGraph, key);
    if (coords.length >= 2) setFocusGeometry(coords);
    else notify(t('app.notice.closureLocateFailed'), 'warning');
  };

  const points = graph?.points ?? [];

  const startCandidateLabel = ({ edge }: StartCandidate) => edge.kind === 'lift'
    ? t(edge.isDownload ? 'app.startPoint.liftDown' : 'app.startPoint.liftUp', {
      name: bidiName(edge.liftName || t('step.lift.any')),
    })
    : [edge.pisteRef, edge.pisteName].filter(Boolean).join(' · ') || t('app.startPoint.unnamedPiste');
  const approachChoices = (owner: NonNullable<typeof approachPin>['owner'], locating: boolean, locate: () => void) => {
    const choices = approachPin?.owner === owner ? approachPin.choices : undefined;
    return (
      <>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
          <Button variant="outlined" disabled={!effectiveGraph} loading={locating} onClick={locate}>
            {t('picker.myLocation')}
          </Button>
          <Button variant="outlined" disabled={!effectiveGraph || locating} onClick={() => enterApproachPinMode(owner)}>
            {t('picker.pinOnMap')}
          </Button>
        </Box>
        {!!choices?.length && (
          <Box sx={{ mt: 1 }}>
            <Typography variant="body2" sx={{ mb: 0.5 }}>{t('app.startPoint.choose')}</Typography>
            {choices.map(candidate => (
              <Button key={candidate.edge.id} variant="outlined" fullWidth disabled={!effectiveGraph || locating}
                onClick={() => planFromApproachCandidate(candidate)} sx={{ mb: 0.5, textTransform: 'none' }}>
                {startCandidateLabel(candidate)}
              </Button>
            ))}
          </Box>
        )}
      </>
    );
  };
  const fromLabel = activeEdgeStart ? startCandidateLabel(activeEdgeStart.candidate)
    : fromCustom ?? (fromNodeId ? nodeLabelFor(fromNodeId) : null);
  const toLabel = toCustom ?? (toNodeId ? nodeLabelFor(toNodeId) : null);
  const viaMarkers = useMemo(() => viaStops.flatMap((stop, i) => {
    const point = stop.nodeId ? nodeMap.get(stop.nodeId)?.point : undefined;
    return point ? [{ lon: point.lon, lat: point.lat, number: i + 1 }] : [];
  }), [viaStops, nodeMap]);
  const nextWaypoint = navRoute?.waypoints?.[androidReading?.passed ?? navData?.passed ?? 0];
  type OrderedPoint = Omit<ViaStop, 'id'> & { id?: ViaStop['id'] };
  const orderedPoints: OrderedPoint[] = [
    { nodeId: fromNodeId, label: fromLabel ?? undefined, anchor: activeEdgeStart ?? undefined },
    ...viaStops,
    { nodeId: toNodeId, label: toCustom ?? undefined, anchor: finishAnchor?.nodeId === toNodeId ? finishAnchor : undefined },
  ];
  const applyPointOrder = (arranged: OrderedPoint[]) => {
    const first = arranged[0], last = arranged.at(-1)!;
    startRequest.current++;
    setPinMode(null);
    setStartChoices([]);
    setFromNodeId(first.nodeId);
    setFromCustom(first.label ?? null);
    setEdgeStart(first.anchor ?? null);
    setToNodeId(last.nodeId);
    setToCustom(last.label ?? null);
    setFinishAnchor(last.anchor ?? null);
    setViaStops(arranged.slice(1, -1).map(point => ({ ...point, id: point.id ?? `via-${++startSequence.current}` })));
    invalidateItinerary();
  };
  const canMovePoint = (index: number, offset: number) => (
    !navRoute && !!orderedPoints[index]?.nodeId && !!orderedPoints[index + offset]?.nodeId
    && !(startingOnLift && Math.min(index, index + offset) === 0)
  );
  const movePoint = (index: number, offset: number) => {
    if (!canMovePoint(index, offset)) return;
    const arranged = [...orderedPoints];
    [arranged[index], arranged[index + offset]] = [arranged[index + offset], arranged[index]];
    applyPointOrder(arranged);
  };
  const pointArrows = (index: number, label: string) => (
    <>
      <IconButton size="small" disabled={!canMovePoint(index, -1)} onClick={() => movePoint(index, -1)}
        aria-label={t('app.waypoints.moveEarlier', { label })}><ExpandLessIcon /></IconButton>
      <IconButton size="small" disabled={!canMovePoint(index, 1)} onClick={() => movePoint(index, 1)}
        aria-label={t('app.waypoints.moveLater', { label })}><ExpandMoreIcon /></IconButton>
    </>
  );
  const planSummary =
    fromLabel || toLabel
      ? `${fromLabel ?? t('app.plan.from')} → ${toLabel ?? t('app.plan.to')}`
      : t('app.summary.pickStartEnd');
  const longestSummary = currentLongest
    ? `${currentLongest.startName} → ${currentLongest.endName}`
    : t('app.summary.findLongest');
  const linkGroupCount = useMemo(
    () => new Set(customEdges.map((e) => e.id.split('-').slice(0, 2).join('-'))).size,
    [customEdges],
  );
  const closedSummary = liveStatusOutage
    ? t('liveStatus.unavailableSummary', { manual: closedKeys.length })
    : statusTrial.enabled
    ? t('statusTrial.closedSummary', { manual: closedKeys.length, reported: reportedClosures.length })
    : closedKeys.length ? t('app.summary.closed', { count: closedKeys.length }) : t('app.summary.allOpen');
  const { mode, toggle: toggleTheme } = useThemeMode();
  const locateActive = live.tracking || !!simPos || !!androidReading;
  const locateTip = !locateActive ? t('app.locate.show') : following ? t('app.locate.following') : t('app.locate.recenter');

  // Mobile bottom navigation. "Route options" is folded into the Plan tab, giving 5 fixed tabs.
  const mobileTab = openSection === 'routes' ? 'plan' : openSection;
  // The Plan card carries its own two-tab strip (form / results). Its value IS `openSection`, not a
  // second piece of state: every existing `setOpenSection('routes')` call site already means "show
  // me the options", so the strip inherits them all and cannot drift. Clamped to 'plan' whenever
  // there is nothing to show, otherwise clearing a route (or changing resort) leaves a blank card.
  const hasOptions = !!plan && (plan.noLiftFreeRoute || plan.routes.length > 0);
  const planTab: 'plan' | 'routes' = openSection === 'routes' && hasOptions ? 'routes' : 'plan';
  const showSec = (key: string) =>
    !isMobile || (key === 'routes' ? mobileTab === 'plan' : mobileTab === key);
  const selectMobileTab = (v: string) => {
    if (panelOpen && v === mobileTab) { setPanelOpen(false); return; }
    setOpenSection(v);
    setPanelOpen(true);
  };
  // The sheet carries a single title instead of the per-section accordion headers the desktop
  // column uses. Falls back to Plan so the header is never blank mid-transition.
  const sectionHeader = ({
    plan: { title: t('app.plan.title'), icon: <SearchIcon fontSize="small" /> },
    longest: { title: t('app.resort.title'), icon: <FilterHdrIcon fontSize="small" /> },
    closed: { title: t('app.closed.title'), icon: <DoNotDisturbOnIcon fontSize="small" /> },
    prefs: { title: t('app.prefs.title'), icon: <TuneIcon fontSize="small" /> },
  } as Record<string, { title: string; icon: ReactNode }>)[mobileTab]
    ?? { title: t('app.plan.title'), icon: <SearchIcon fontSize="small" /> };

  // The sheet's open/close, backdrop and swipe-to-dismiss now belong to PanelShell's MUI drawer.

  /**
   * Playback pace for Preview, derived from the skier's own model rather than from a fixed dial.
   *
   * Two different speeds, and conflating them is what made a red run read 43 km/h: `advanceMps` is
   * the PROGRESS speed the simulation moves along the centreline at (so Preview takes about as long
   * as the planner said the route would), while `displayMps` is the TRUE move speed shown in the
   * speed circle (progress x the colour's snake factor) - the number a skier would see on a watch.
   * Off a piste there is no colour to model, so the route's own remaining pace is the honest
   * fallback.
   */
  const simPace = previewPace(navData && navRoute ? navRoute.legs[navData.legIndex] : undefined, navData?.rem, estimatedByColor);

  const controlAndroidPreview = (command: PreviewCommand, factor?: number) => {
    if (!nativePreview || !navRoute) return;
    const startPlayback = (action: 'play' | 'skip', progress = previewReading?.playback) => {
      if (navNeedsReview || previewHasRealFix) return;
      const trip = createLockedTrip(navRoute, edgeMap, nodeMap, language, voiceGuidance, null);
      if (!trip) { notify(t('nav.android.previewUnavailable'), 'warning'); return; }
      startAndroidTrip(navRoute, { ...trip, preview: {
        legs: navRoute.legs.map(({ kind, color, durationS }) => ({ kind, color, durationS })),
        trueMps: estimatedByColor, action, factor: factor ?? 1,
        progress: progress ?? { s: 0, lastCue: -1, playing: false },
      } });
    };
    if (previewReading?.active && androidTripId) {
      if (command === 'pace' && !previewPlaying) return;
      void AndroidNavigation.controlPreview({ id: androidTripId, command, factor }).then(({ applied, state }) => {
        if (state.id !== androidTripId || !acceptAndroidSnapshot(state)) return;
        if (applied) {
          if (command === 'skip' && state.active && state.playback?.skipBoundary === previewSkipBoundary) {
            notify(t('preview.skipUnavailable'), 'info');
          }
          return;
        }
        if (state.active) throw new Error('Android did not apply Preview control');
        if (state.failed) return;
        // A paused or finished service can stop between a tap and the bridge receiving it.
        if ((command === 'play' || command === 'skip') && (state.playback?.s ?? 0) < (navPath?.totalM ?? 0)) {
          startPlayback(command, state.playback);
        } else if (command === 'reset') stopAndroidTrip();
      }).catch(error => {
        console.warn('Android Preview control failed', error);
        notify(t('nav.android.previewUnavailable'), 'warning');
      });
      return;
    }
    if (previewReading?.active === false && previewReading.starting) return;
    if (command === 'reset') { stopAndroidTrip(); return; }
    if (command === 'play' || command === 'skip') startPlayback(command);
  };

  return (
    <div className="app" data-nav={navRoute ? '1' : undefined}>
      <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
        {/* Pinned LTR: the header is chrome, not prose. The brand lockup stays on the left and the
            resort / language / theme controls on the right in every language, which is also what
            keeps it consistent with the map controls below. */}
        <Toolbar dir="ltr" sx={{ gap: 1, minHeight: 60, px: { xs: 1, sm: 2 } }}>
          <IconButton
            edge="start"
            onClick={() => setPanelOpen((o) => !o)}
            aria-label={panelOpen ? t('app.hideControls') : t('app.showControls')}
            sx={{ display: 'none' }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Logo className="logo-mark" />
          </Box>
          {status && (
            <Typography variant="body2" color="text.secondary" noWrap dir={dir} sx={{ display: { xs: 'none', sm: 'block' } }}>
              {'detail' in status
                ? t(`app.status.${status.kind}`, { detail: status.detail })
                : t(`app.status.${status.kind}`)}
            </Typography>
          )}
          <Box sx={{ flex: 1 }} />
          <FormControl
            size="small"
            // Fluid, not stepped: the picker takes whatever the brand and the buttons leave over,
            // so a 430px phone gets a wider picker than a 360px one without another breakpoint.
            // It shares the slack with the spacer above and freezes at maxWidth, after which the
            // spacer absorbs the rest.
            sx={{ flex: '1 1 auto', minWidth: { xs: 88, sm: 170 }, maxWidth: 280 }}
          >
            <InputLabel id="resort-picker-label">{t('app.resort.picker')}</InputLabel>
            <Select
              labelId="resort-picker-label"
              label={t('app.resort.picker')}
              value={index ? resortId : ''}
              // Resort and country names are never translated, so the menu stays left-aligned even
              // in Hebrew — a column of Latin names ragged-right is harder to scan than ragged-left.
              MenuProps={{ slotProps: { paper: { dir: 'ltr' } } }}
              renderValue={() => <bdi>{resortEntry?.shortName ?? resortEntry?.name ?? ''}</bdi>}
              onChange={(e) => {
                selectResort(e.target.value);
              }}
            >
              {resortMenuItems}
            </Select>
          </FormControl>
          {/* Below sm the bar cannot hold both icon buttons beside the brand and the resort
              picker, so they collapse into the overflow menu too. See AppBarOverflow. */}
          {!isNarrow && (
            <>
              <LanguagePicker />
              <Tooltip title={mode === 'dark' ? t('app.themeLight') : t('app.themeDark')}>
                <IconButton onClick={toggleTheme} aria-label={t('app.themeToggle')}>
                  {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
                </IconButton>
              </Tooltip>
            </>
          )}
          <AppBarOverflow
            compact={isNarrow}
            linkCount={linkGroupCount}
            liveStatus={openLiveStatusSettings ? { enabled: prefs.useLiveStatus, onOpen: openLiveStatusSettings } : undefined}
            menuId={overflowMenuId}
            anchor={overflowMenu?.source === 'appBar' || voiceMenuOpen ? overflowMenu.anchor : null}
            appBarMenuOpen={overflowMenu?.source === 'appBar'}
            onOpen={(anchor) => setOverflowMenu({ anchor, source: 'appBar' })}
            onClose={() => setOverflowMenu(null)}
            voiceGuidance={voiceGuidance}
            onVoiceChange={onVoiceChange}
            onRetryVoice={(voicePath || nativePreview) && voiceStatus === 'retry' ? retryNavigationVoice : undefined}
            onCustomLinks={() => setLinksOpen(true)}
            onAbout={() => setAboutOpen(true)}
            onSavedData={() => setSavedDataOpen(true)}
            onSavedPlaces={() => openSavedPlaces('manage')}
          />
        </Toolbar>
      </AppBar>

      <div className="body">
        <PanelShell
          isMobile={isMobile}
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
          onOpen={() => setPanelOpen(true)}
          title={sectionHeader.title}
          icon={sectionHeader.icon}
        >
          {showSec('plan') && (
          <AccordionSection
            title={t('app.plan.title')}
            // No header icon on this card: the tab strip below carries the same SearchIcon on its
            // Plan tab ~40 px lower, and two identical glyphs in one card read as a mistake. This
            // is the only card with tabs, so it is the only header that is a title over a labelled
            // strip. (Mobile is `bare` - no header at all, the sheet title bar carries the icon.)
            summary={planSummary}
            bare={isMobile}
            pinned
            open={openSection === 'plan'}
            onToggle={() => toggleSection('plan')}
          >
            {/* The strip is always present, and Options is disabled rather than hidden until a
                search produces something. A strip that appears on results would shove the whole
                card down 40 px at exactly the moment the user is reading it - the same "nothing
                may jump" rule that gives the mobile sheet a single fixed height - and a greyed tab
                says where the results are going to land. */}
            <Tabs
              value={planTab}
              onChange={(_, v: 'plan' | 'routes') => setOpenSection(v)}
              variant="fullWidth"
              sx={{ minHeight: 40, mb: 1.5, borderBottom: 1, borderColor: 'divider',
                    '& .MuiTab-root': { minHeight: 40, py: 0.5, textTransform: 'none', fontWeight: 600 },
                    '& .MuiTab-icon': { mb: 0 } }}
            >
              {/* Same two glyphs as the mobile Plan / Route-options FABs, so the button you tapped
                  and the tab it lands on are visibly the same thing. */}
              <Tab
                value="plan" id="plan-tab-plan" aria-controls="plan-panel-plan"
                icon={<SearchIcon fontSize="small" />} iconPosition="start"
                label={t('app.plan.tabPlan')}
              />
              <Tab
                value="routes" id="plan-tab-routes" aria-controls="plan-panel-routes"
                disabled={!hasOptions}
                icon={<AltRouteIcon fontSize="small" />} iconPosition="start"
                label={plan && plan.routes.length
                  ? t('app.plan.tabOptionsN', { n: plan.routes.length })
                  : t('app.plan.tabOptions')}
              />
            </Tabs>

          <Box role="tabpanel" id="plan-panel-plan" aria-labelledby="plan-tab-plan" hidden={planTab !== 'plan'}>
          {planTab === 'plan' && (
          <div className="panel">
            <Button size="small" variant="outlined" startIcon={<BookmarkAddOutlinedIcon />}
              aria-haspopup="dialog" disabled={!!navRoute || effectiveGraph?.resortId !== resortId}
              onClick={() => openSavedPlaces('manage')} sx={{ mb: 1.5 }}>
              {t('savedPlaces.saveForLater')}
            </Button>
            {selected?.fixedDescentStart !== undefined && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {t('longest.editJunctions')}
              </Typography>
            )}
            {fromNodeId && (
              <Button size="small" disabled={!!navRoute || startingOnLift}
                onClick={() => applyPointOrder([{ nodeId: null }, ...orderedPoints])} sx={{ mb: 0.5 }}>
                {t('app.waypoints.prepend')}
              </Button>
            )}
            <PointPicker
              label={t('app.plan.from')}
              end="start"
              points={points}
              valueNodeId={fromNodeId}
              customLabel={fromCustom ?? (activeEdgeStart ? startCandidateLabel(activeEdgeStart.candidate) : null)}
              onPick={(id) => chooseStartNode(id, null)}
              onUseLocation={() => pickLocationFor('from')}
              onPinMode={() => enterPinMode('from')}
              onSavedPlaces={() => openSavedPlaces('from')}
              pinActive={pinMode === 'from'}
              disabled={!!navRoute}
              actions={<Box sx={{ marginInlineStart: 'auto', display: 'flex' }}>{pointArrows(0, t('app.plan.from'))}</Box>}
            />
            {startingOnLift && <Typography variant="caption" color="text.secondary">
              {t('app.waypoints.liftStartStaysFirst')}
            </Typography>}
            {viaStops.map((stop, i) => (
              <PointPicker
                key={stop.id}
                label={t('app.waypoints.stop', { number: i + 1 })}
                end={i + 1}
                points={points}
                valueNodeId={stop.nodeId}
                customLabel={stop.label}
                onPick={(id) => chooseDestination(stop.id, id)}
                onUseLocation={() => pickLocationFor(stop.id)}
                onPinMode={() => enterPinMode(stop.id)}
                onSavedPlaces={() => openSavedPlaces(stop.id)}
                pinActive={pinMode === stop.id}
                disabled={!!navRoute}
                actions={
                  <Box sx={{ marginInlineStart: 'auto', display: 'flex' }}>
                    {pointArrows(i + 1, t('app.waypoints.stop', { number: i + 1 }))}
                    <IconButton size="small" disabled={!!navRoute} aria-label={t('app.waypoints.remove', { number: i + 1 })}
                      onClick={() => {
                        startRequest.current++;
                        setViaStops(stops => stops.filter(existing => existing.id !== stop.id));
                        if (pinMode === stop.id) setPinMode(null);
                        invalidateItinerary();
                      }}><CloseIcon /></IconButton>
                  </Box>
                }
              />
            ))}
            <Button size="small" disabled={!!navRoute} onClick={() => {
              const id: ViaStop['id'] = `via-${++startSequence.current}`;
              setViaStops(stops => [...stops, { id, nodeId: null }]);
              invalidateItinerary();
            }} sx={{ mb: 1.5 }}>
              {t('app.waypoints.add')}
            </Button>
            <PointPicker
              label={t('app.plan.to')}
              end="finish"
              points={points}
              valueNodeId={toNodeId}
              customLabel={toCustom}
              onPick={(id) => chooseDestination('to', id)}
              onUseLocation={() => pickLocationFor('to')}
              onPinMode={() => enterPinMode('to')}
              onSavedPlaces={() => openSavedPlaces('to')}
              pinActive={pinMode === 'to'}
              disabled={!!navRoute}
              actions={<Box sx={{ marginInlineStart: 'auto', display: 'flex' }}>
                {pointArrows(orderedPoints.length - 1, t('app.plan.to'))}
              </Box>}
            />
            {toNodeId && (
              <Button size="small" disabled={!!navRoute}
                onClick={() => applyPointOrder([...orderedPoints, { nodeId: null }])} sx={{ mb: 1.5 }}>
                {t('app.waypoints.extend')}
              </Button>
            )}

            <Box sx={{ mb: 1.5 }}>
              {/* Collapsed by default, because "now" is the answer almost every time and the
                  expanded control is a label line plus a toggle row for a setting nobody touched.
                  The summary carries the state (same convention as the tab labels and the collapsed
                  accordion summaries), so folding it away never hides what was chosen. */}
              <Button
                size="small" variant="text" color="inherit" onClick={() => setShowWhen((v) => !v)}
                endIcon={showWhen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                sx={{ textTransform: 'none', fontWeight: 400, px: 0.5, ml: -0.5,
                      typography: 'body2', color: 'text.secondary' }}
              >
                {timingMode === 'now'
                  ? t('app.plan.whenNow')
                  : t('app.plan.whenArriveBy', { time: fmtClock(arriveTime) })}
              </Button>
              <Collapse in={showWhen}>
                <Box sx={{ mt: 0.5 }}>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={timingMode}
                    onChange={(_, v) => v && setTimingMode(v)}
                  >
                    <ToggleButton value="now">{t('app.plan.now')}</ToggleButton>
                    <ToggleButton value="arrive_by" disabled={startingOnLift}>{t('app.plan.arriveBy')}</ToggleButton>
                  </ToggleButtonGroup>
                  {timingMode === 'arrive_by' && (
                    <ArriveTimePicker value={arriveTime} onChange={setArriveTime} />
                  )}
                </Box>
              </Collapse>
            </Box>

            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                variant="contained"
                size="large"
                fullWidth
                onClick={() => doPlan()}
                disabled={!graph || !!navRoute}
                sx={{ flex: 1 }}
              >
                {t('app.plan.find')}
              </Button>
              {/* Only shown when there is actually something to clear: a permanently disabled
                  button is clutter on the first screen a user ever sees. */}
              {(fromNodeId || toNodeId || viaStops.length > 0 || pinMode || plan) && (
                <Button
                  variant="outlined"
                  size="large"
                  color="inherit"
                  onClick={clearPlan}
                  disabled={!!navRoute}
                  sx={{ flex: '0 0 auto', borderColor: 'divider', color: 'text.secondary' }}
                >
                  {t('app.plan.clear')}
                </Button>
              )}
            </Box>
            {/* "Share my location" is not part of planning - it is a safety utility you want most
                when you are NOT filling this form - so it lives on the map FAB stack instead. */}
          </div>
          )}
          </Box>

          <Box role="tabpanel" id="plan-panel-routes" aria-labelledby="plan-tab-routes" hidden={planTab !== 'routes'}>
          {planTab === 'routes' && plan && (
            <>
              {plan.noLiftFreeRoute && (
                <Alert severity="warning" sx={{ mb: 1 }}>
                  <strong>{t('app.routes.noLiftFree')}</strong>
                  {plan.nearestSkiDestination ? (
                    <>
                      {' '}{t('app.routes.nearestDest')}{' '}
                      <Box
                        component="button"
                        type="button"
                        onClick={() => {
                          setToNodeId(plan.nearestSkiDestination!.nodeId);
                          setToCustom(null);
                        }}
                        sx={{ background: 'none', border: 0, p: 0, color: 'primary.main', cursor: 'pointer', font: 'inherit', textDecoration: 'underline' }}
                      >
                        <bdi>{plan.nearestSkiDestination.name}</bdi>
                      </Box>{' '}
                      {t('app.routes.tapToSet')}
                    </>
                  ) : (
                    ` ${t('app.routes.tryLower')}`
                  )}
                </Alert>
              )}

              {plan.routes.length > 0 && (
                <RouteOptions
                  routes={plan.routes}
                  selectedIndex={selectedRoute}
                  onSelect={(i) => { setSelectedRoute(i); setSelectedRange(null); }}
                  selectedRange={selectedRange}
                  onStepClick={handleStepClick}
                  onMarkClosed={markClosed}
                />
              )}
              {plan.routes.length > 0 && !navRoute && (
                <Button variant="contained" color="success" fullWidth startIcon={<PlayArrowIcon style={{ transform: rtl ? 'scaleX(-1)' : undefined }} />} onClick={startNav} sx={{ mt: 1 }}>
                  {t('app.routes.startNav')}
                </Button>
              )}
            </>
          )}
          </Box>
          </AccordionSection>
          )}

          {showSec('longest') && (
          <AccordionSection
            title={t('app.resort.title')}
            icon={<FilterHdrIcon fontSize="small" />}
            summary={longestSummary}
            bare={isMobile}
            open={openSection === 'longest'}
            onToggle={() => toggleSection('longest')}
          >
            {/* Unlike the Plan card the tab value is NOT `openSection`: the tab can stay selected
                while the sheet closes to reveal its map preview. The tabs stay text-only and
                the header keeps its icon - the Plan card gives its icon up only because its tabs
                carry the mobile FABs' glyphs, which these have no counterpart for. */}
            <Tabs
              value={visibleResortTab}
              onChange={(_, v: ResortTab) => {
                if (v !== 'iconic') setIconicSelection(null);
                setResortTab(v);
              }}
              variant={showStatusPilot ? 'scrollable' : 'fullWidth'}
              sx={{ minHeight: 40, mb: 1.5, borderBottom: 1, borderColor: 'divider',
                    '& .MuiTab-root': { minHeight: 40, py: 0.5, textTransform: 'none', fontWeight: 600,
                                        gap: 0.5, '& .MuiSvgIcon-root': { fontSize: 18 } } }}
            >
              <Tab value="longest" id="resort-tab-longest" aria-controls="resort-panel-longest"
                   icon={<EmojiEventsIcon />} iconPosition="start"
                   label={t('app.resort.tabLongest')} />
              <Tab value="iconic" id="resort-tab-iconic" aria-controls="resort-panel-iconic"
                   icon={<StarIcon />} iconPosition="start"
                   label={t('app.resort.tabIconic')} />
              <Tab value="stats" id="resort-tab-stats" aria-controls="resort-panel-stats"
                   icon={<BarChartIcon />} iconPosition="start"
                   label={t('app.resort.tabStats')} />
              {showStatusPilot && (
                <Tab value="statusPilot" id="resort-tab-status-pilot" aria-controls="resort-panel-status-pilot"
                     label={t('statusPilot.tab')} />
              )}
            </Tabs>

          <Box role="tabpanel" id="resort-panel-longest" aria-labelledby="resort-tab-longest" hidden={visibleResortTab !== 'longest'}>
          {visibleResortTab === 'longest' && (
          <LongestRunPanel
            runs={longestRuns}
            index={longestIdx}
            allowPoling={prefs.allowPoling}
            onAllowPolingChange={(value) => {
              setPrefs((p) => ({ ...p, allowPoling: value }));
              // The shown runs were scored under the old setting, so they no longer answer the
              // question the checkbox now asks. Clear them rather than leave a stale answer on screen.
              setLongestRuns(null);
            }}
            onFind={computeLongestRun}
            onPrev={() => stepLongest(-1)}
            onNext={() => stepLongest(1)}
            onShowOnMap={() => {
              if (!currentLongest) return;
              setPlan(null);
              setSelectedRange(null);
              setFocusGeometry(currentLongest.coords);
              setLongestDismissed(false);
              // The button is named "Show on map", so on mobile it has to actually reveal the map.
              if (isMobile) setPanelOpen(false);
            }}
            onSki={skiSelectedDescent}
            onClear={() => {
              setLongestRuns(null);
              setLongestIdx(0);
              setFocusGeometry(null);
            }}
          />
          )}
          </Box>

          <Box role="tabpanel" id="resort-panel-iconic" aria-labelledby="resort-tab-iconic" hidden={visibleResortTab !== 'iconic'}>
            {visibleResortTab === 'iconic' && (
              <IconicRoutesPanel key={resortId} resortId={resortId} graph={routingGraph} selectedId={iconicMapPreview?.route.id}
                onSelect={selectIconicPreview} onClear={() => setIconicSelection(null)}
                onSki={route => {
                  if (route.routing) {
                    setApproachPin(null);
                    setLongestApproach(null);
                    setIconicStart({ route, entry: route.loop ? null : route.routing.entryNodes[0] });
                  }
                }} />
            )}
          </Box>

          <Box role="tabpanel" id="resort-panel-stats" aria-labelledby="resort-tab-stats" hidden={visibleResortTab !== 'stats'}>
          {visibleResortTab === 'stats' && effectiveGraph && (
            <ResortStatsPanel graph={effectiveGraph} pointCount={points.length} />
          )}
          </Box>
          {showStatusPilot && (
            <Box role="tabpanel" id="resort-panel-status-pilot" aria-labelledby="resort-tab-status-pilot"
                 hidden={visibleResortTab !== 'statusPilot'}>
              <Suspense fallback={<Typography variant="body2">{t('statusPilot.loading')}</Typography>}>
                {resortId === 'cervinia-zermatt' && CerviniaStatusPilot && (
                  <CerviniaStatusPilot graph={effectiveGraph} trial={cerviniaTrial} />
                )}
              </Suspense>
            </Box>
          )}
          </AccordionSection>
          )}

          {showSec('closed') && (
          <AccordionSection
            title={t('app.closed.title')}
            icon={<DoNotDisturbOnIcon fontSize="small" />}
            summary={closedSummary}
            bare={isMobile}
            open={openSection === 'closed'}
            onToggle={() => toggleSection('closed')}
          >
          <ClosedPanel
            closedKeys={closedKeys}
            closable={closable}
            onClose={closeFromPicker}
            onReopen={reopenClosure}
            onReopenAll={reopenAllClosures}
            onLocate={locateClosure}
            liveStatusRefresh={wantsLiveStatus ? { refresh: madonnaTrial.refresh, busy: madonnaTrial.busy } : undefined}
            localStatusTrial={statusTrial.enabled}
            reportedClosures={reportedClosures}
            liveStatusApplied={liveStatusApplied}
            waitingForLiveStatus={waitingForLiveStatus}
          />
          {wantsLiveStatus && (
            <ErrorBoundary fallback={(retry) => (
              <Alert severity="warning" action={<Button color="inherit" size="small" onClick={retry}>{t('liveStatus.retryDisplay')}</Button>}>
                {t('liveStatus.displayError')}
              </Alert>
            )}>
              <MadonnaStatusPilot preview={madonnaTrial.preview} trial={madonnaTrial} />
            </ErrorBoundary>
          )}
          </AccordionSection>
          )}

          {showSec('prefs') && (
          <AccordionSection
            title={t('app.prefs.title')}
            icon={<TuneIcon fontSize="small" />}
            summary={t('app.prefs.summary')}
            bare={isMobile}
            open={openSection === 'prefs'}
            onToggle={() => toggleSection('prefs')}
          >
          <PreferencesPanel
            prefs={prefs}
            onChange={setPrefs}
            onLiveStatusSettings={openLiveStatusSettings}
            speedsSlot={<MeasuredSpeedsPanel measured={measured} estimatedByColor={estimatedByColor} minSamples={MIN_SAMPLES} onApply={applyMeasured} onReset={resetMeasured} />}
          />
          </AccordionSection>
          )}

          {/* The graph counts used to live here as a desktop-only footer under every card. They are
              a fact about this resort, so they moved into the Stats tab - which also gives them to
              mobile for the first time. */}
        </PanelShell>

        {/* The map is geography, not prose: north is up and west is left in every language. Pinning
            it LTR also keeps our MUI overlays (Fabs, layer/legend buttons) on the same side as
            MapLibre's own controls, whose stylesheet the emotion RTL plugin never sees. */}
        <main className="map-wrap" dir="ltr">
          <MapView
            center={center}
            zoom={deepLinkActive && deepLink.zoom != null ? deepLink.zoom : 12}
            geo={effectiveGeo}
            routeFC={iconicMapPreview ? EMPTY_ROUTE_FEATURES : routeFC}
            selectedRange={selectedRange}
            from={focusGeometry || iconicMapPreview ? null : pointFor(fromNodeId)}
            to={focusGeometry || iconicMapPreview ? null : pointFor(toNodeId)}
            waypoints={focusGeometry || iconicMapPreview ? undefined : viaMarkers}
            iconicWaypoints={iconicMarkers}
            linkFrom={linkEndPos(linkFrom)}
            linkTo={linkEndPos(linkTo)}
            focusGeometry={iconicMapPreview ? null : focusGeometry}
            closedGeometry={closedGeometry}
            fitRequest={fitRequest}
            onMapClick={handleMapClick}
            userPosition={userPos}
            positionSimulated={previewMode && !!(simPos || previewReading?.position)}
            previewSkipBoundary={previewSkipBoundary}
            following={following && posAtResort}
            navigationActive={!!navRoute}
            nav={!navNeedsReview ? navData?.render ?? null : null}
            navLabel={navData && !navData.offRoute && !navNeedsReview ? navRunChip(navData.step?.current) : null}
            navHeadingUp
            resorts={index ?? []}
            selectedResortId={resortId}
            onSelectResort={selectResort}
            globalView={globalView}
            onEnterGlobalView={handleEnterGlobalView}
            resortFrameSeq={resortFrameSeq}
            allowOffPiste={prefs.allowOffPiste}
          />
          {/* Peripheral, unmissable marker that the position on screen is not real. */}
          {previewMode && <div className="preview-frame" aria-hidden="true" />}
          {globalView && (
            <div className="pin-hint" dir={dir} data-testid="global-view-hint">
              {t('app.globalHint')}
            </div>
          )}
          {statusNotice && (
            <LiveStatusNotice key={`${resortId}:${statusNotice.key}`} notice={statusNotice}
              severity={liveStatusOutage || !statusTrial.usableReport ? 'warning' : 'info'}
              visible={!globalView && !pinMode && !linkPinMode && !pickingPlacePin && !selectingApproachPin && !resumeOffer}
              navigating={!!navRoute} preview={previewMode} dir={dir} busy={statusTrial.busy} onRefresh={statusTrial.refresh} />
          )}
          {pinMode && <div className="pin-hint" dir={dir}>{t('app.pinHintPoint', { which: pinMode === 'from' ? t('app.plan.from')
            : pinMode === 'to' ? t('app.plan.to') : t('app.waypoints.stop', { number: viaStops.findIndex(stop => stop.id === pinMode) + 1 }) })}</div>}
          {linkPinMode && <div className="pin-hint" dir={dir}>{t('app.pinHintLink', { which: linkPinMode === 'from' ? t('app.link.fromWord') : t('app.link.toWord') })}</div>}
          {pickingPlacePin && (
            <Paper className="pin-hint" dir={dir} sx={{
              zIndex: 7, maxWidth: 'calc(100% - 104px)', width: 'max-content',
              pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 1,
            }}>
              <span role="status">{t('savedPlaces.pinHint')}</span>
              <Button size="small" color="inherit" onClick={finishPlacePin}>{t('common.cancel')}</Button>
            </Paper>
          )}
          {selectingApproachPin && (
            <Paper className="pin-hint" dir={dir} sx={{
              zIndex: 7, maxWidth: 'calc(100% - 104px)', width: 'max-content',
              pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 1,
            }}>
              <span role="status">{t('app.approach.pinHint')}</span>
              <Button size="small" color="inherit" onClick={returnFromApproachPin}>{t('common.cancel')}</Button>
            </Paper>
          )}
          {/* Positioned with an inline style, not `sx`: the RTL emotion plugin rewrites left/right in
              generated CSS whatever the container's dir is, and these buttons must stay put in
              Hebrew — MapLibre's own controls (its stylesheet, which the plugin never sees) do.

              `top` is the exception and is safe in `sx`, because the plugin rewrites the INLINE axis
              only. It drops below the manoeuvre card while navigating on a phone, exactly as the
              Layers/Legend column on the other side does: the card is centred and nearly full width
              there, so it covered the top of this column - and Share is the FAB that most needs to
              stay reachable on mobile, since the two panel FABs below it do not render at that
              width. The offset is `--nav-banner-h`, published by NavOverlay from a ResizeObserver
              (the card is one to three lines depending on the run's name, so any constant is wrong
              most of the time), plus the same 6px gap the other column uses so the two stay level.
              Keyed on `navRoute` rather than on the variable's fallback: the variable is absent when
              not navigating, and `calc(0px + 6px)` would quietly lift these buttons from 12 to 6. */}
          <Box
            style={{ position: 'absolute', right: 12 }}
            sx={{
              top: navRoute ? 'calc(var(--nav-banner-h, 0px) + 6px)' : '12px',
              // Desktop leaves them alone: there the card is capped narrower and centred, so it
              // never reaches this column and displacing them would be pure loss.
              '@media (min-width: 821px)': { top: '12px' },
              zIndex: 5, display: 'flex', flexDirection: 'column', gap: 1,
            }}
          >
            <Tooltip title={locateTip} placement="left">
              <Fab
                size="small"
                color={locateActive && following ? 'primary' : 'default'}
                onClick={onLocateToggle}
                aria-label={locateTip}
                sx={locateActive && following ? undefined : { bgcolor: 'background.paper', color: 'text.primary' }}
              >
                {locateActive && !following ? <LocationSearchingIcon /> : <MyLocationIcon />}
              </Fab>
            </Tooltip>
            {/* Share sits directly under Locate: both answer "where am I", and this is the one that
                has to be reachable on mobile, where the two panel FABs below do not render. It was
                previously a full-width button at the foot of the Plan form, which read as a third
                action of a form it has nothing to do with. */}
            <Tooltip title={t('app.share.button')} placement="left">
              <Fab
                size="small"
                aria-label={t('app.share.button')}
                onClick={(e) => setShareAnchor(e.currentTarget)}
                sx={{ bgcolor: 'background.paper', color: 'text.primary' }}
              >
                <IosShareIcon />
              </Fab>
            </Tooltip>
            <Menu
              anchorEl={shareAnchor} open={!!shareAnchor} onClose={() => setShareAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              <MenuItem onClick={shareMyLocation}>{t('app.share.myLocationItem')}</MenuItem>
              <MenuItem
                disabled={!toNodeId}
                onClick={() => {
                  setShareAnchor(null);
                  const coord = pointFor(toNodeId);
                  if (!coord) { notify(t('app.notice.shareNoDest'), 'warning'); return; }
                  const place = toLabel ?? t('app.share.thisSpot');
                  void shareCoord(coord, place, t('app.share.msgHere', { place }));
                }}
              >
                {toLabel ? t('app.share.toDestNamed', { name: toLabel }) : t('app.share.toDest')}
              </MenuItem>
            </Menu>
            {!isMobile && (
              <Tooltip title={t('app.plan.title')} placement="left">
                <Fab
                  size="small"
                  aria-label={t('app.plan.title')}
                  onClick={() => { setOpenSection('plan'); setPanelOpen(true); }}
                  sx={{ bgcolor: 'background.paper', color: 'text.primary' }}
                >
                  <SearchIcon />
                </Fab>
              </Tooltip>
            )}
            {!isMobile && plan && plan.routes.length > 0 && (
              <Tooltip title={t('app.routes.title')} placement="left">
                <Fab
                  size="small"
                  aria-label={t('app.routes.title')}
                  onClick={() => { setOpenSection('routes'); setPanelOpen(true); }}
                  sx={{ bgcolor: 'background.paper', color: 'text.primary' }}
                >
                  <AltRouteIcon />
                </Fab>
              </Tooltip>
            )}
          </Box>
          {navRoute && (
            <div dir={dir}>
              <NavOverlay
                step={navData?.step}
                remaining={navData?.rem}
                etaClock={androidReading?.etaClock ?? (previewReading?.active ? previewReading.etaClock : undefined)}
                speedMps={userPos?.speed ?? null}
                offRoute={androidReading?.reason === 'offRoute' || (navData?.offRoute ?? false)}
                waiting={!navData}
                voice={voiceShortcutAvailable ? {
                  status: voiceStatus, menuId: overflowMenuId, menuOpen: voiceMenuOpen,
                  openMenu: (anchor) => setOverflowMenu({ anchor, source: 'speaker' }),
                  restartPreview: navVoice.restartPreview,
                } : undefined}
                onExit={exitNav}
                onReroute={rerouteFromHere}
                routeWarning={navRestrictionNotice}
                waypointLabel={nextWaypoint ? t(navRoute.fixedDescentStart !== undefined ? 'app.approach.toStart' : 'app.waypoints.next',
                  { name: nodeLabelFor(nextWaypoint.nodeId) }) : undefined}
                canReroute={!!userPos && posAtResort && !onStartingLift && !navRoute.signedCircuit && navRoute.fixedDescentStart === undefined}
                rerouteUnavailable={navRoute.signedCircuit ? t('app.resort.iconicNoReroute')
                  : navRoute.fixedDescentStart !== undefined ? t('longest.rerouteUnavailable')
                  : onStartingLift ? t('app.startPoint.waitForStation') : undefined}
                sim={previewMode || import.meta.env.DEV
                  ? { path: navPath, onSim: setSimPos, preview: previewMode, pace: simPace, transitions: navTransitions }
                  : undefined}
                 nativePreview={nativePreview ? {
                  s: previewReading?.playback?.s ?? 0, skipBoundary: previewReading?.playback?.skipBoundary,
                  playing: previewPlaying, busy: previewBusy,
                  control: controlAndroidPreview,
                 } : undefined}
              />
            </div>
          )}
          {iconicMapPreview && isMobile && !panelOpen && (
            <Paper elevation={8} dir={dir} sx={{
              position: 'absolute', left: '50%', transform: 'translateX(-50%)', zIndex: 6,
              bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))',
              width: 'min(560px, 94%)', px: 1.25, py: 0.5, borderRadius: 3,
              display: 'flex', alignItems: 'center', gap: 0.5,
            }}>
              <Typography variant="body2" sx={{ flex: 1, fontWeight: 700 }}>
                <bdi>{iconicMapPreview.name}</bdi>
                {' · '}{iconicMapPreview.route.name ?? t(`app.resort.iconicDirection.${iconicMapPreview.route.direction}`)}
              </Typography>
              <Button size="small" onClick={() => setPanelOpen(true)}>{t('preview.details')}</Button>
              <IconButton size="small" onClick={() => setIconicSelection(null)} aria-label={t('common.dismiss')}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Paper>
          )}
          {plan && plan.routes.length > 0 && !iconicMapPreview && !navRoute && !previewDismissed && (!isMobile || !panelOpen) && (
            <div dir={dir}>
              <RoutePreview
                routes={plan.routes}
                selectedIndex={selectedRoute}
                onSelect={(i) => { setSelectedRoute(i); setSelectedRange(null); }}
                onStart={startNav}
                onDetails={() => { setOpenSection('routes'); setPanelOpen(true); }}
                onDismiss={() => setPreviewDismissed(true)}
                bottom={isMobile ? 'calc(64px + env(safe-area-inset-bottom, 0px))' : 16}
              />
            </div>
          )}
          {longestRuns && longestRuns.length > 0 && currentLongest && focusGeometry && !iconicMapPreview && !navRoute && !plan
            && !longestDismissed && (!isMobile || !panelOpen) && (
            <div dir={dir}>
              <LongestPreview
                runs={longestRuns}
                index={longestIdx}
                onPrev={() => stepLongest(-1)}
                onNext={() => stepLongest(1)}
                onDetails={() => { setResortTab('longest'); setOpenSection('longest'); setPanelOpen(true); }}
                onDismiss={() => {
                  // Closing the card must also take the highlight off the map: a painted run with
                  // no card is an anonymous line the user has no way to identify or remove. The
                  // results stay in the panel, so "Show on map" puts it straight back.
                  setLongestDismissed(true);
                  setFocusGeometry(null);
                }}
                onSki={skiSelectedDescent}
                bottom={isMobile ? 'calc(64px + env(safe-area-inset-bottom, 0px))' : 16}
              />
            </div>
          )}
        </main>
      </div>

      {isMobile && !navRoute && (
        <Paper
          elevation={8}
          // Above the sheet's drawer (MUI's default 1200): the bar is how you switch sections, so
          // it has to stay reachable while the sheet is up.
          sx={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: (theme) => theme.zIndex.drawer + 2, borderTop: 1, borderColor: 'divider', pb: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <BottomNavigation
            showLabels
            value={panelOpen ? (mobileTab || false) : false}
            onChange={(_, v) => selectMobileTab(v)}
          >
            <BottomNavigationAction
              value="plan"
              label={t('app.tabs.plan')}
              icon={
                <Badge color="primary" badgeContent={plan?.routes.length ?? 0} invisible={!(plan && plan.routes.length)}>
                  <SearchIcon />
                </Badge>
              }
            />
            <BottomNavigationAction value="longest" label={t('app.tabs.longest')} icon={<FilterHdrIcon />} />
            <BottomNavigationAction value="closed" label={t('app.tabs.closed')} icon={<DoNotDisturbOnIcon />} />
            <BottomNavigationAction value="prefs" label={t('app.tabs.prefs')} icon={<TuneIcon />} />
          </BottomNavigation>
        </Paper>
      )}

      {popup && (() => {
        const isNotice = typeof popup !== 'string';
        const noticeText = typeof popup === 'string' ? popup : popup.text;
        const noticeTitle = typeof popup === 'string' ? undefined : popup.title;
        const noticeHref = typeof popup === 'string' ? undefined : popup.href;
        const noticeHrefLabel = typeof popup === 'string' ? undefined : popup.hrefLabel;
        const noticeTip = typeof popup === 'string' ? undefined : popup.tip;
        const structured = isNotice && (!!noticeTitle || !!noticeTip);
        return (
        <Snackbar
          open={!!popup}
          autoHideDuration={structured ? 15000 : noticeHref ? 13000 : 7000}
          onClose={(_, reason) => { if (reason !== 'clickaway') setPopup(null); }}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          sx={mapCenteredSx(isMobile)}
        >
          <Alert
            onClose={() => setPopup(null)}
            icon={structured ? false : undefined}
            severity={typeof popup === 'string' ? 'info' : (popup.severity ?? 'info')}
            variant="filled"
            sx={{ whiteSpace: 'pre-line', maxWidth: 'min(480px, calc(100vw - 24px))', boxShadow: 6 }}
          >
            {noticeTitle && <AlertTitle sx={{ fontWeight: 700, mb: 0.5 }}>{noticeTitle}</AlertTitle>}
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              {structured && <InfoOutlinedIcon fontSize="small" sx={{ mt: '2px', flexShrink: 0, opacity: 0.9 }} />}
              <Box>
                {noticeText}
                {noticeHref && (
                  <Box sx={{ mt: 0.25 }}>
                    <Link
                      href={noticeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        // Let the anchor's target="_blank" open the link (each OS does its best:
                        // Android → separate Custom Tab, iOS PWA → in-app Safari view with "Done").
                        // Dismiss the notice on the next tick so closing it can't cancel navigation.
                        setTimeout(() => setPopup(null), 0);
                      }}
                      sx={{ color: 'inherit', fontWeight: 700, textDecorationColor: 'currentColor' }}
                    >
                      {noticeHrefLabel ?? t('app.openLink')}
                    </Link>
                  </Box>
                )}
              </Box>
            </Box>
            {noticeTip && (
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mt: 1 }}>
                <LightbulbOutlinedIcon fontSize="small" sx={{ mt: '2px', flexShrink: 0, opacity: 0.9 }} />
                <Box>{noticeTip}</Box>
              </Box>
            )}
          </Alert>
        </Snackbar>
        );
      })()}

      {sharePrompt && (
        <Snackbar
          open={sharePrompt}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          sx={{ mb: { xs: 9, sm: 2 } }}
        >
          <Alert
            severity="info"
            variant="filled"
            onClose={() => setSharePrompt(false)}
            action={
              <>
                <Button color="inherit" size="small" onClick={() => navigateToShared(toNodeId)}>
                  {t('app.sharePrompt.navigate')}
                </Button>
                <IconButton size="small" color="inherit" aria-label={t('common.dismiss')} onClick={() => setSharePrompt(false)}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </>
            }
            sx={{ boxShadow: 6, maxWidth: 'min(480px, calc(100vw - 24px))' }}
          >
            {t('app.sharePrompt.text')}
          </Alert>
        </Snackbar>
      )}
      <PreviewPrompt
        reason={previewPrompt}
        resortName={resortEntry?.shortName ?? resortEntry?.name ?? ''}
        isMobile={isMobile}
        onAccept={() => {
          setPreviewPrompt(null);
          if (isAndroidApp) {
            stopAndroidTrip();
            if (!live.tracking) live.start();
          }
          setPreviewMode(true);
          if (!isAndroidApp && voiceGuidance && navPath?.totalM) navVoice.activate('preview');
        }}
        onDecline={declinePreview}
      />
      {resumeOffer && (
        <Dialog open aria-labelledby="resume-navigation-title" aria-describedby="resume-navigation-description"
          maxWidth="xs" fullWidth sx={mapCenteredSx(isMobile)} slotProps={{ paper: { dir } }}>
          <DialogTitle id="resume-navigation-title">{t('app.resume.title')}</DialogTitle>
          <DialogContent>
            <Typography id="resume-navigation-description" variant="body2" sx={{ mb: 1.5 }}>
              {t('app.resume.description', { resort: bidiName(resortEntry?.name ?? getResort(resumeOffer.resortId)?.name) })}
            </Typography>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              {t('app.plan.from')}: {bidiName(resumeOffer.from.label ?? t('app.startPoint.pinned'))}
            </Typography>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              {t('app.plan.to')}: {bidiName(resumeOffer.to.label ?? t('app.startPoint.pinned'))}
            </Typography>
            {resumeOffer.stops.length > 0 && (
              <Typography variant="body2" color="text.secondary">
                {t('app.resume.remaining', { count: resumeOffer.stops.length - resumeOffer.passed })}
              </Typography>
            )}
            {resumeRequestedAt !== null ? (
              <Typography role="status" variant="body2" sx={{ mt: 1.5 }}>{t('app.resume.locating')}</Typography>
            ) : resumeError || !resumeMapReady || !resumeReportReady ? (
              <Alert severity={waitingForLiveStatus || (!resumeMapReady && status?.kind !== 'errorResort') ? 'info' : 'warning'} sx={{ mt: 1.5 }}>
                {t(resumeError ? `app.resume.${resumeError}` : !resumeMapReady
                  ? `app.resume.${status?.kind === 'errorResort' ? 'mapUnavailable' : 'mapLoading'}`
                  : `app.resume.${waitingForLiveStatus ? 'checkingStatus' : 'liveUnavailable'}`)}
              </Alert>
            ) : null}
          </DialogContent>
          <DialogActions sx={{ flexWrap: 'wrap' }}>
            <Button onClick={discardResume}>{t('app.resume.discard')}</Button>
            {requiresResumeReport && !resumeReportReady && resumeMapReady && statusTrial.enabled && !waitingForLiveStatus && (
              <Button loading={statusTrial.busy} onClick={() => {
                setResumeError(null);
                void statusTrial.refresh();
              }}>{t('statusPilot.refresh')}</Button>
            )}
            <Button variant="contained" loading={resumeRequestedAt !== null} disabled={!resumeMapReady || !resumeReportReady}
              onClick={requestResume}>{t('app.resume.action')}</Button>
          </DialogActions>
        </Dialog>
      )}
      <Dialog open={!!iconicStart && !selectingApproachPin} onClose={() => {
        startRequest.current++; setApproachPin(null); setIconicStart(null);
      }}
        aria-labelledby="iconic-start-title" maxWidth="xs" fullWidth sx={mapCenteredSx(isMobile)} slotProps={{ paper: { dir } }}>
        <DialogTitle id="iconic-start-title">
          {t(iconicStart?.route.loop === false ? 'app.resort.iconicDescentStart' : 'app.resort.iconicEntry')}
        </DialogTitle>
        <DialogContent>
          {iconicStart && <>
            {iconicStart.route.loop && <FormControl sx={{ mt: 1 }} fullWidth size="small">
              <InputLabel id="iconic-entry-label" shrink>{t('app.resort.iconicEntry')}</InputLabel>
              <Select labelId="iconic-entry-label" label={t('app.resort.iconicEntry')} value={iconicStart.entry ?? ''}
                displayEmpty
                disabled={iconicStart.locating}
                onChange={event => {
                  setApproachPin(null);
                  setIconicStart({ ...iconicStart, entry: event.target.value || null, error: undefined });
                }}>
                <MenuItem value="">{t('app.resort.iconicNearestEntry')}</MenuItem>
                {iconicStart.route.routing?.entryNodes.map(id => (
                  <MenuItem key={id} value={id}><bdi>{iconicStart.route.waypoints.find(p => p.nodeId === id)?.name}</bdi></MenuItem>
                ))}
              </Select>
            </FormControl>}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {iconicStart.route.loop
                ? t(iconicStart.entry === null ? 'app.resort.iconicNearestHint' : 'app.resort.iconicHoursNote')
                : t('app.resort.iconicDescentHint', {
                  start: iconicStart.route.waypoints[0].name, finish: iconicStart.route.waypoints.at(-1)?.name,
                })}
            </Typography>
            <Typography variant="subtitle2" sx={{ mt: 2 }}>{t('app.approach.guide')}</Typography>
            {approachChoices('iconic', !!iconicStart.locating, planIconicFromLocation)}
            {iconicStart.error && <Alert severity="warning" sx={{ mt: 1 }}>{t(iconicStart.error)}</Alert>}
          </>}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap' }}>
          <Button onClick={() => { startRequest.current++; setApproachPin(null); setIconicStart(null); }}>{t('common.cancel')}</Button>
          <Button variant="contained" disabled={!effectiveGraph || !iconicStart?.entry || iconicStart.locating} onClick={() => {
            setApproachPin(null);
            if (iconicStart?.entry && effectiveGraph) planSelectedCircuit(iconicStart, effectiveGraph, iconicStart.entry);
          }}>{t(iconicStart?.route.loop === false ? 'app.resort.iconicDescentOnly' : 'app.resort.iconicLoopOnly')}</Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={!!longestApproach && !!currentLongest && !selectingApproachPin}
        onClose={() => { startRequest.current++; setApproachPin(null); setLongestApproach(null); }}
        aria-labelledby="longest-approach-title" maxWidth="xs" fullWidth sx={mapCenteredSx(isMobile)}
        slotProps={{ paper: { dir } }}
      >
        <DialogTitle id="longest-approach-title">{t('app.approach.title')}</DialogTitle>
        <DialogContent>
          <Typography>{t('longest.approachDescription', { name: currentLongest?.startName })}</Typography>
          {approachChoices('longest', longestApproach === 'locating', guideToDescent)}
          {longestApproach && longestApproach !== 'offer' && longestApproach !== 'locating' && (
            <Alert severity="warning" sx={{ mt: 1 }}>{t(`app.approach.${longestApproach}`)}</Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap' }}>
          <Button onClick={() => { startRequest.current++; setApproachPin(null); setLongestApproach(null); }}>{t('common.cancel')}</Button>
          <Button variant="contained" disabled={longestApproach === 'locating'} onClick={() => {
            setApproachPin(null);
            if (effectiveGraph && currentLongest) planSelectedDescent(currentLongest, effectiveGraph, currentLongest.startNodeId);
          }}>{t('longest.descentOnly')}</Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={startChoices.length > 0} onClose={() => setStartChoices([])}
        aria-labelledby="route-start-choice" maxWidth="xs" fullWidth sx={mapCenteredSx(isMobile)}
        slotProps={{ paper: { dir } }}
      >
        <DialogTitle id="route-start-choice">{t(choiceTarget === 'from' ? 'app.startPoint.choose' : 'app.waypoints.choose')}</DialogTitle>
        <DialogContent>
          {startChoices.some(({ edge }) => edge.kind === 'lift') && (
            <Typography variant="body2" sx={{ mb: 1.5 }}>{t('app.startPoint.confirmLift')}</Typography>
          )}
          {startChoices.map(candidate => (
            <Button key={candidate.edge.id} variant="outlined" fullWidth
              onClick={() => chooseEdgePoint(candidate, choiceTarget)} sx={{ mb: 1, textTransform: 'none' }}>
              {startCandidateLabel(candidate)}
            </Button>
          ))}
        </DialogContent>
        <DialogActions><Button onClick={() => setStartChoices([])}>{t('common.cancel')}</Button></DialogActions>
      </Dialog>
      {/* Custom links: a dialog rather than a panel card. The feature is spatial and occasional -
          you draw on the map, then occasionally prune the list - so it earns more room when it is
          open and none at all when it is not. Full screen on mobile, where the 68vh sheet was the
          tightest container in the app. */}
      <Dialog
        open={linksOpen}
        onClose={() => setLinksOpen(false)}
        maxWidth="sm"
        fullWidth
        fullScreen={isMobile}
        // Pin mode closes this dialog and reopens it when the point lands, so the panel must not
        // be unmounted in between - it holds the half-filled form the pin belongs to.
        keepMounted
        slotProps={{ paper: { dir } }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <LinkIcon fontSize="small" />
          {t('app.links.title')}
          <Box sx={{ flex: 1 }} />
          <IconButton onClick={() => setLinksOpen(false)} aria-label={t('common.close')} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <CustomLinkPanel
            points={points}
            fromLabel={linkFrom?.label ?? null}
            toLabel={linkTo?.label ?? null}
            onPickFrom={(nodeId) => setLinkFrom({ kind: 'node', nodeId, label: nodeLabelFor(nodeId) })}
            onPickTo={(nodeId) => setLinkTo({ kind: 'node', nodeId, label: nodeLabelFor(nodeId) })}
            onPinFrom={() => enterLinkPinMode('from')}
            onPinTo={() => enterLinkPinMode('to')}
            pinFromActive={linkPinMode === 'from'}
            pinToActive={linkPinMode === 'to'}
            onClearFrom={() => setLinkFrom(null)}
            onClearTo={() => setLinkTo(null)}
            links={customEdges}
            nodeLabel={nodeLabelFor}
            onAdd={addCustomLink}
            onDelete={deleteCustomLinks}
            onLocate={(g) => { setFocusGeometry(g); setLinksOpen(false); }}
            onClear={clearCustomLinks}
          />
        </DialogContent>
      </Dialog>

      {MADONNA_STATUS_AVAILABLE && (
        <LiveStatusSettingsDialog open={liveStatusSettingsOpen} dir={dir} useLiveStatus={prefs.useLiveStatus}
          supported={liveStatusResorts} unsupported={otherStatusResorts}
          onClose={() => setLiveStatusSettingsOpen(false)}
          onSave={useLiveStatus => setPrefs(p => ({ ...p, useLiveStatus }))} />
      )}
      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} dir={dir} />
      {savedDataOpen && <SavedDataDialog onClose={() => setSavedDataOpen(false)}
        canChange={!navRoute && !androidState?.active && !androidState?.starting} />}
      {placesMode && <SavedPlacesDialog open={!pickingPlacePin}
        points={graph?.resortId === resortId ? points : []}
        places={places.filter(place => place.resortId === resortId)}
        full={places.length >= MAX_SAVED_PLACES}
        canAdd={!navRoute && !globalView && effectiveGraph?.resortId === resortId}
        pin={placePin}
        onClose={() => setPlacesMode(null)}
        onResetPin={() => setPlacePin(null)}
        onPick={placesMode === 'manage' ? undefined : useSavedPlace}
        onPin={() => {
          placePinRestorePanel.current = isMobile && panelOpen;
          if (isMobile) setPanelOpen(false);
          setPickingPlacePin(true);
        }}
        onAdd={(name, anchor) => savePlaceList([...places, { ...anchor, id: crypto.randomUUID(), name, resortId }])}
        onRemove={id => savePlaceList(places.filter(place => place.id !== id))} />}
    </div>
  );
}
