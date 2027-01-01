import { Fragment, lazy, Suspense, useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from './i18n/language-context';
import { tr } from './utils/text';
import { bidiName, fmtClock, fmtClockIn, fmtDistance, fmtDuration, nameWithoutHeight } from './utils/format';
import { liftText } from './utils/liftText';
import { pointNameForNode } from './utils/pointNames';
import { pointPisteColors } from './utils/pointPisteColors';
import Button from '@mui/material/Button';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import SearchIcon from '@mui/icons-material/Search';
import FilterHdrIcon from '@mui/icons-material/FilterHdr';
import DoNotDisturbOnIcon from '@mui/icons-material/DoNotDisturbOn';
import TuneIcon from '@mui/icons-material/Tune';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import IconButton from '@mui/material/IconButton';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import CircularProgress from '@mui/material/CircularProgress';
import IosShareIcon from '@mui/icons-material/IosShare';
import Tooltip from '@mui/material/Tooltip';
import Alert from '@mui/material/Alert';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Snackbar from '@mui/material/Snackbar';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import Badge from '@mui/material/Badge';
import useMediaQuery from '@mui/material/useMediaQuery';
import MenuIcon from '@mui/icons-material/Menu';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import { PanelShell } from './components/PanelShell';
import { ResortPicker } from './components/ResortPicker';
import { SharePointPopover } from './components/SharePointPopover';
import { SharedDestinationCard } from './components/SharedDestinationCard';
import { SharedPlaceWaitingCard } from './components/SharedPlaceWaitingCard';
import { parseMapLink, type MapLink } from './utils/sharedLink';
import { LANGUAGES } from './i18n/config';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Fab from '@mui/material/Fab';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import StarIcon from '@mui/icons-material/Star';
import BarChartIcon from '@mui/icons-material/BarChart';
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
import { loadPreferences, savePreferences } from './state/preferences';
import { loadVoiceGuidance, saveVoiceGuidance } from './state/voiceGuidance';
import { SavedDataDialog } from './components/SavedDataDialog';
import { SavedPlacesDialog } from './components/SavedPlacesDialog';
import { UtilityMapPickHint } from './components/UtilityMapPickHint';
import { loadSavedPlaces, MAX_PLACE_NAME, MAX_SAVED_PLACES, savePlaces, type SavedPlace, type SavedPlaceAnchor, type PlaceToSave } from './state/savedPlaces';
import { insertItineraryPoint, type InsertionTarget, type OrderedPoint } from './utils/itineraryPoints';
import { SAVED_KEYS } from './state/savedStorage';
import { matchSavedPlacePin, resolveSavedPlace, savedPlaceAnchorForPoint } from './routing/savedPlace';
import {
  clearSavedNavigation, isNavigationRecent, loadSavedNavigation, saveNavigation, saveNavigationPoint, type SavedNavigation,
} from './state/navigationRecovery';
import { shouldShowStatusNotice } from './state/statusNotice';
import { loadCustomEdges, saveCustomEdges } from './state/customEdges';
import { loadCustomNodes, saveCustomNodes, type CustomNode } from './state/customNodes';
import { buildEffectiveGraph } from './routing/customGraph';
import {
  activeMarks, loadAvoidedTerrain, loadMarks, migrateDailyClosures, nextDayOpening, nextMarkExpiry, NO_MARKS, openingClock,
  saveAvoidedTerrain, saveMarks, type ManualMarks,
} from './state/closures';
import { TerrainInspector } from './components/TerrainInspector';
import { avoidedTerrainLabels, terrainCandidates, terrainName, terrainPart, type TerrainSelection, type TerrainTap } from './utils/terrainInspection';
import { closableItems, closedLines, closureLabel, closureRows, edgeClosureKeys, geometryForClosure, pisteClosureKey, resolveClosedEdgeIds, type ClosableItem } from './routing/closures';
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
import { closedRemainingEdges, heldClosureEdges, reportEffect } from './routing/routeAvailability';
import { mergeCurrentClosures } from './routing/closurePolicy';
import { useCerviniaRoutingTrial } from './dev/useCerviniaRoutingTrial';
import { useMadonnaRoutingTrial } from './dev/useMadonnaRoutingTrial';
import { restrictsTerrain, trialOpenEvidence, trialProvenance, type TrialAssessment } from './dev/statusTrial';
import { settledReport } from './dev/reportLife';
import { trainingText } from './dev/madonnaTraining';
import { MADONNA_STATUS_RESORT } from './dev/madonnaStatus';
import { reviewedLocalResort } from './dev/reviewedLocalResort';
import { buildRoutePath, snapToRoute, sliceAt, remainingStats, nextStep, stepTransitions, type RoutePath } from './routing/navigation';
import { previewPace } from './routing/previewPlayback';
import type { PreviewCommand } from './routing/lockedPreview';
import { useLiveLocation, type LivePosition } from './hooks/useLiveLocation';
import { useAppConfig } from './hooks/useAppConfig';
import { PLAY_STORE_URL } from './state/appConfig';
import { ReportProblemDialog } from './components/ReportProblemDialog';
import { browserLabel, reportDetails, type ReportSubject } from './utils/problemReport';
import { useMeasuredSkiing } from './hooks/useMeasuredSkiing';
import { useNavigationVoice } from './hooks/useNavigationVoice';
import { useAndroidTrip } from './hooks/useAndroidTrip';
import { AndroidNavigation, AndroidVersion, androidWebOrigin, isAndroidApp, onSharedLink, shareOnAndroid, type AndroidAppVersion } from './native/android';
import { createLockedTrip } from './native/lockedTrip';
import { closingCue, upcomingClosing } from './routing/closingAhead';
import { closingStops, hoursOf, planBeforeClosing, reportedLiftHours, routeClosing, withReportedHours, withRunningReplacements, type RouteClosing } from './routing/liftClosing';
import { LateStartDialog, type ClosingInfo } from './components/LiftClosing';
import { voiceCueAt, type VoiceSample } from './routing/navigationVoice';
import { NavOverlay, type SimulatedPosition } from './components/NavOverlay';
import { LiveStatusNotice } from './components/LiveStatusNotice';
import { ResortClosureNotice } from './components/ResortClosureNotice';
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
import { mapControlButtonSx, panelTabsSx } from './components/panelStyles';
import { PanelBackButton, PlanDialog, PlanFeature, PlanMetrics, PlanRow, PlanRows } from './components/PlanSurfaces';
import { PanelTaskList } from './components/PanelTaskList';
import type { ElevationEndpoint } from './utils/resortStats';
import { PreferencesPanel } from './components/PreferencesPanel';
import { MapHint } from './components/MapHint';
import { mapTapHintSeen, rememberMapTapHint } from './state/mapTapHint';
import { RouteComparison, RouteOptions } from './components/RouteOptions';
import { CustomLinkPanel, type LinkColor, type LinkDirection } from './components/CustomLinkPanel';
import { ClosedPanel } from './components/ClosedPanel';
import { LongestRunPanel } from './components/LongestRunPanel';
import { ResortStatsPanel } from './components/ResortStatsPanel';
import { IconicLandmarksPreview, IconicRoutesPanel } from './components/IconicRoutesPanel';
import type { IconicRouteOverview } from './data/iconicRoutes';

type ResortTab = 'overview' | 'longest' | 'iconic' | 'stats' | 'statusPilot';
const EMPTY_ROUTE_FEATURES: RouteFeatureCollection = { type: 'FeatureCollection', features: [] };
import { RoutePreview } from './components/RoutePreview';
import { LongestPreview } from './components/LongestPreview';
import { Logo } from './components/Logo';
import { LanguagePicker } from './components/LanguagePicker';
import { AppBarOverflow, type MoreDialog } from './components/AppBarOverflow';
import { AboutDialog } from './components/AboutDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LiveStatusSettingsDialog } from './components/LiveStatusSettingsDialog';
import { SellaStatusReport } from './components/SellaStatusReport';
import { SELLA_RESORT } from './dev/sellaStatus';
import { OPENING_MIN_ZOOM, openingLines } from './utils/openingView';
import { SELLA_STATUS_AVAILABLE } from './dev/useSellaStatusPreview';
import { useSellaRoutingTrial } from './dev/useSellaRoutingTrial';
import { ListedStatusReport } from './components/ListedStatusReport';
import { listedResort } from './dev/listedResorts';
import { LISTED_STATUS_AVAILABLE, useListedStatusTrial } from './dev/useListedStatus';
import MadonnaStatusPilot from './dev/MadonnaStatusPilot';
import './App.css';

const DEFAULT_RESORT_ID = 'madonna-di-campiglio';
const CerviniaStatusPilot = import.meta.env.DEV
  ? lazy(() => import('./dev/CerviniaStatusPilot'))
  : null;
// Load the panel with the app so an open session never needs a separate code fetch to show a report.
const MADONNA_STATUS_AVAILABLE = import.meta.env.DEV || import.meta.env.VITE_MADONNA_STATUS === 'true';
const LIVE_STATUS_AVAILABLE = MADONNA_STATUS_AVAILABLE || SELLA_STATUS_AVAILABLE || LISTED_STATUS_AVAILABLE;
const liveStatusResorts = RESORTS.filter(({ id }) =>
  (MADONNA_STATUS_AVAILABLE && id === MADONNA_STATUS_RESORT) || (SELLA_STATUS_AVAILABLE && id === SELLA_RESORT)
  || (LISTED_STATUS_AVAILABLE && !!listedResort(id)));
const SEARCH_REFRESH_MS = 5 * 60_000;
const NAV_REFRESH_MS = 10 * 60_000;
const SEARCH_WAIT_MS = 2_000;
const OFFERS_ANDROID_APP = !isAndroidApp && /Android/i.test(navigator.userAgent);

/** A custom-link endpoint: an existing graph node, or an arbitrary map point. */
type ExistingPointTarget = 'from' | 'to' | `via-${number}`;
type PointTarget = ExistingPointTarget | InsertionTarget;
const isInsertionTarget = (target: PointTarget): target is InsertionTarget => target.startsWith('before-') || target === 'after-destination';
const isStartTarget = (target: PointTarget) => target === 'from' || target === 'before-start';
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
 * A transient bottom notice, or a resort-specific closure reminder translated at render.
 * `severity` is carried explicitly — it used to be sniffed by regex-matching English words in
 * `text`, which silently degrades to "info" the moment the copy is translated.
 */
type PopupNotice = { text: string; severity: 'warning' | 'success' | 'info' }
  | { assumedOpenResortId: string };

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
  // A shared place never displaces an interrupted trip: the trip is offered first and the place waits.
  const [start] = useState(() => {
    const trip = loadSavedNavigation();
    const link = parseMapLink(window.location.search);
    if (trip && link.toLat != null) return { trip, link: {}, waiting: window.location.search } as const;
    return { trip: link.resortId && link.resortId !== trip?.resortId ? null : trip, link, waiting: null };
  });
  const deepLink: MapLink = start.link;
  const [resumeOffer, setResumeOffer] = useState(start.trip);
  const [resumeRequestedAt, setResumeRequestedAt] = useState<number | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const recovery = useRef<{ trip: SavedNavigation; route: Route; offset: number; stored: boolean } | null>(null);
  const [index, setIndex] = useState<ResortIndexEntry[] | null>(null);
  const [resortId, setResortId] = useState<string>(deepLink.resortId ?? resumeOffer?.resortId ?? DEFAULT_RESORT_ID);
  const currentTerrainResort = useRef(resortId);
  currentTerrainResort.current = resortId;
  const [deepLinkActive, setDeepLinkActive] = useState(deepLink.lat != null && deepLink.lon != null);
  /** Map is showing the whole-of-Europe flags view; only picking a resort leaves it. */
  const [globalView, setGlobalView] = useState(false);
  const [globalViewHintDismissed, setGlobalViewHintDismissed] = useState(false);
  const [tapHintSeen, setTapHintSeen] = useState(mapTapHintSeen);
  const finishTapHint = () => { rememberMapTapHint(); setTapHintSeen(true); };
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
  const [marks, setMarks] = useState<ManualMarks>(NO_MARKS);
  const marksRef = useRef<ManualMarks>(NO_MARKS);
  const closedKeys = useMemo(() => Object.keys(marks.closed), [marks]);
  const openedKeys = useMemo(() => Object.keys(marks.opened), [marks]);
  const [avoidedKeys, setAvoidedKeys] = useState<string[]>([]);
  const avoidedRef = useRef<string[]>([]);
  const [terrainTap, setTerrainTap] = useState<{ point: LonLat; candidates: TerrainSelection[]; key?: string } | null>(null);
  const dismissTerrain = useCallback(() => setTerrainTap(null), []);

  const [fromNodeId, setFromNodeId] = useState<string | null>(null);
  const [toNodeId, setToNodeId] = useState<string | null>(null);
  const [fromCustom, setFromCustom] = useState<string | null>(null);
  const [toCustom, setToCustom] = useState<string | null>(null);
  const [finishAnchor, setFinishAnchor] = useState<EdgeStart | null>(null);
  const [viaStops, setViaStops] = useState<ViaStop[]>([]);
  const descentSections = useRef(new Map<string, ReadonlySet<string>>());
  const [pinMode, setPinMode] = useState<PointTarget | null>(null);
  const [pinMiss, setPinMiss] = useState(false);
  const [edgeStart, setEdgeStart] = useState<EdgeStart | null>(null);
  const [startChoices, setStartChoices] = useState<StartCandidate[]>([]);
  const [choiceTarget, setChoiceTarget] = useState<PointTarget>('from');
  const startSequence = useRef(0);
  const startRequest = useRef(0);
  const [previewDismissed, setPreviewDismissed] = useState(false);
  const isMobile = useMediaQuery('(max-width:820px)');
  // Narrower than the tablet breakpoint: this is the width at which the AppBar itself runs out of
  // room, which is a different question from whether the controls become a bottom sheet.
  // 480px is where the measured content (brand 213 + picker 96 + two 40px buttons + 48 of padding
  // and gaps = 445) stops fitting, so below it language and theme collapse into one menu.
  const isNarrow = useMediaQuery('(max-width:479px)');

  const [timingMode, setTimingMode] = useState<'now' | 'arrive_by'>('now');
  const [arriveTime, setArriveTime] = useState<string>(() => nowLocalDatetime());
  const [timingDialog, setTimingDialog] = useState<'mode' | 'arrival' | null>(null);
  const [draftArrival, setDraftArrival] = useState('');
  const [detailedPlan, setDetailedPlan] = useState<PlanResult | null>(null);
  const [compareArrivalPlan, setCompareArrivalPlan] = useState<PlanResult | null>(null);
  const [openDestinationPicker, setOpenDestinationPicker] = useState(false);
  const [resortTab, setResortTab] = useState<ResortTab>('overview');
  const [iconicScreen, setIconicScreen] = useState<'catalog' | 'detail' | 'empty'>('catalog');
  const [featuredIconicId, setFeaturedIconicId] = useState<string>();
  const [statsFocus, setStatsFocus] = useState<(ElevationEndpoint & { end: 'highest' | 'lowest' }) | null>(null);
  const showStatusPilot = resortId === 'cervinia-zermatt' && import.meta.env.DEV;
  const appConfig = useAppConfig();
  const wantsStatusHere = prefs.useLiveStatus && !appConfig.liveOff.includes(resortId);
  const wantsLiveStatus = wantsStatusHere && MADONNA_STATUS_AVAILABLE && resortId === MADONNA_STATUS_RESORT;
  const wantsSellaStatus = wantsStatusHere && SELLA_STATUS_AVAILABLE && resortId === SELLA_RESORT;
  const listed = LISTED_STATUS_AVAILABLE ? listedResort(resortId) : undefined;
  const wantsListedStatus = wantsStatusHere && !!listed;
  const reportingResorts = liveStatusResorts.filter(({ id }) => !appConfig.liveOff.includes(id));
  const visibleResortTab = resortTab === 'statusPilot' && !showStatusPilot ? 'overview' : resortTab;
  // Custom links and About are once-a-session actions, so they live in the AppBar overflow menu as
  // dialogs rather than each claiming a panel card and a bottom-nav slot.
  const [linksOpen, setLinksOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [reportSubject, setReportSubject] = useState<ReportSubject | null>(null);
  const needsAppVersion = aboutOpen || reportSubject !== null;
  const [androidVersion, setAndroidVersion] = useState<AndroidAppVersion | null>();
  useEffect(() => {
    if (!isAndroidApp || !needsAppVersion) return;
    let closed = false;
    AndroidVersion.getVersion().then(version => {
      if (!closed) setAndroidVersion(version);
    }).catch(error => {
      console.warn('Could not read the installed Android app version.', error);
      if (!closed) setAndroidVersion(null);
    });
    return () => { closed = true; };
  }, [needsAppVersion]);
  const [savedDataOpen, setSavedDataOpen] = useState(false);
  const [placesMode, setPlacesMode] = useState<PointTarget | 'manage' | 'create' | null>(null);
  const [places, setPlaces] = useState<SavedPlace[] | null>(() => {
    try {
      return loadSavedPlaces();
    } catch (error) {
      console.warn('Could not read saved places.', error);
      return null;
    }
  });
  const [placePin, setPlacePin] = useState<SavedPlaceAnchor | null>(null);
  const [placeToSave, setPlaceToSave] = useState<PlaceToSave | null>(null);
  const [pickingPlacePin, setPickingPlacePin] = useState(false);
  const placePinRestorePanel = useRef(false);
  const [liveStatusSettingsOpen, setLiveStatusSettingsOpen] = useState(false);
  const [moreDialog, setMoreDialog] = useState<{ target: MoreDialog; anchor: HTMLElement } | null>(null);
  const openLiveStatusSettings = LIVE_STATUS_AVAILABLE ? () => {
    setMoreDialog(null);
    setLiveStatusSettingsOpen(true);
  } : undefined;
  const overflowMenuId = useId();
  const [overflowMenu, setOverflowMenu] = useState<{ anchor: HTMLElement; source: 'appBar' | 'speaker' } | null>(null);

  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [planTimingMode, setPlanTimingMode] = useState<TimingMode>('now');
  const planStatusSignature = useRef<string | null>(null);
  const planArriveAt = useRef<number | undefined>(undefined);
  /** The resort whose route search is waiting for a newer operator report. */
  const [searchPending, setSearchPending] = useState<string | null>(null);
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
  const [indexStatus, setIndexStatus] = useState<StatusState>({ kind: 'loadingResorts' });
  const [mapStatus, setMapStatus] = useState<StatusState>(null);
  const status = indexStatus ?? mapStatus;
  const [indexRetry, setIndexRetry] = useState(0);
  const [mapRetry, setMapRetry] = useState(0);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  const [focusGeometry, setFocusGeometry] = useState<[number, number][] | null>(null);
  const [iconicSelection, setIconicSelection] = useState<{ resortId: string; name: string; route: IconicRouteOverview } | null>(null);
  const [iconicStart, setIconicStart] = useState<{
    route: IconicRouteOverview;
    entry: string | null;
    showEntries?: boolean;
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
  const [longestResult, setLongestResult] = useState<{
    graph: ResortGraph; key: string; signature: string;
    runs: (LongestRun & { startName: string; endName: string })[];
  } | null>(null);
  const [longestMap, setLongestMap] = useState<'hidden' | 'pending' | 'visible'>('hidden');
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
  const [reviewedNavRoute, setReviewedNavRoute] = useState<Route | null>(null);
  const [rerouteRequest, setRerouteRequest] = useState<Route | null>(null);
  const rerouting = !!navRoute && rerouteRequest === navRoute;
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
  const [shareOpen, setShareOpen] = useState(false);
  const mapActionColumn = useRef<HTMLDivElement>(null);
  const sharePopoverId = useId();
  const [sharePrompt, setSharePrompt] = useState<{
    resortId: string; nodeId: string; name?: string; point: LonLat; inspectionPoint?: LonLat;
  } | null>(null);
  const sharedApplied = useRef(false);

  useEffect(() => savePreferences(prefs), [prefs]);

  useEffect(() => {
    const online = () => { setOffline(false); setOfflineDismissed(false); };
    const disconnected = () => setOffline(true);
    window.addEventListener('online', online);
    window.addEventListener('offline', disconnected);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', disconnected);
    };
  }, []);

  // Load resort index + pick default (by geolocation, else Madonna).
  useEffect(() => {
    let current = true;
    loadResortIndex()
      .then((entries) => {
        if (!current) return;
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
        setIndexStatus(null);
        if (!linked && !savedResort && !geolocated.current && 'geolocation' in navigator) {
          geolocated.current = true;
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              // Only switch if the user is actually near a resort (within ~50 km — covers a
              // large ski area's extent + a nearby town); otherwise keep the default (Madonna)
              // instead of jumping to the nearest Alp from afar.
              const near = nearestResort(entries, pos.coords.longitude, pos.coords.latitude, 50_000);
              if (near && current) setResortId(near.id);
            },
            () => {},
            { timeout: 5000 },
          );
        }
      })
      .catch((e) => { if (current) setIndexStatus({ kind: 'errorResorts', detail: String(e) }); });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexRetry]);

  // Load graph + geo + custom edges when resort changes.
  useEffect(() => {
    if (!resortId) return;
    let current = true;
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
    setLongestResult(null);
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
    setPinMiss(false);
    setTimingDialog(null);
    setCustomEdges(loadCustomEdges(resortId));
    setCustomNodes(loadCustomNodes(resortId));
    setLinkFrom(null);
    setLinkTo(null);
    setLinkPinMode(null);
    setPlacesMode(null);
    setPlaceToSave(null);
    setPlacePin(null);
    setPickingPlacePin(false);
    migrateDailyClosures();
    marksRef.current = loadMarks(resortId);
    setMarks(marksRef.current);
    const avoided = loadAvoidedTerrain(resortId);
    avoidedRef.current = avoided;
    setAvoidedKeys(avoided);
    dismissTerrain();
    setMapStatus({ kind: 'loadingResort' });
    Promise.all([loadResortGraph(resortId), loadResortGeo(resortId)])
      .then(([g, ge]) => {
        if (!current) return;
        setGraph(g);
        setGeo(ge);
        setMapStatus(null);
      })
      .catch((e) => {
        if (current) setMapStatus({ kind: 'errorResort', detail: String(e) });
      });
    return () => { current = false; };
  }, [resortId, mapRetry, dismissTerrain]);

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
  const sellaTrial = useSellaRoutingTrial(resortId, effectiveGraph, wantsSellaStatus);
  const listedTrial = useListedStatusTrial(resortId, effectiveGraph, wantsListedStatus);
  const statusTrial = wantsLiveStatus ? madonnaTrial : wantsSellaStatus ? sellaTrial : wantsListedStatus ? listedTrial : cerviniaTrial;
  const wantsManagedStatus = wantsLiveStatus || wantsSellaStatus || wantsListedStatus;
  const managedStatusApplied = wantsManagedStatus && statusTrial.usableReport;
  const statusAssessment: TrialAssessment = statusTrial.assessment;
  const liftHours = useMemo(() => reportedLiftHours(statusTrial.enabled && statusTrial.usableReport ? statusAssessment.reviewedItems : []),
    [statusAssessment, statusTrial.enabled, statusTrial.usableReport]);
  const resortZone = getResort(resortId)?.timezone ?? 'Europe/Rome';
  const [lateStart, setLateStart] = useState<RouteClosing | null>(null);
  const [dismissedClosing, setDismissedClosing] = useState<string | null>(null);
  const openEvidence = useMemo(() => trialOpenEvidence(statusAssessment, managedStatusApplied),
    [statusAssessment, managedStatusApplied]);
  const graphToday = (map: ResortGraph) => withRunningReplacements(withReportedHours(map, liftHours), openEvidence.open);
  const waitingForLiveStatus = wantsManagedStatus && !statusTrial.error
    && (!statusTrial.snapshot || (!effectiveGraph && status?.kind === 'loadingResort'
      && (!wantsLiveStatus || madonnaTrial.preview.assessment.reason === 'ready')));
  const liveStatusUnavailable = wantsManagedStatus && !managedStatusApplied && !waitingForLiveStatus;
  // A retry clears the request error while it runs, but doesn't end the outage.
  const [hadLiveStatusOutage, setHadLiveStatusOutage] = useState(false);
  const liveStatusOutage = liveStatusUnavailable || (wantsManagedStatus && !managedStatusApplied && hadLiveStatusOutage);
  if (liveStatusOutage !== hadLiveStatusOutage) setHadLiveStatusOutage(liveStatusOutage);
  const currentClosedKeys = useMemo(
    () => mergeCurrentClosures(closedKeys, {
      enabled: statusTrial.enabled, eligible: statusTrial.usableReport,
      validUntil: statusTrial.assessment.validUntil, keys: statusTrial.keys, opened: openedKeys,
    }, 'now', statusTrial.now),
    [closedKeys, openedKeys, statusTrial.keys, statusTrial.enabled, statusTrial.usableReport, statusTrial.assessment.validUntil, statusTrial.now],
  );
  const currentClosedEdgeIds = useMemo(
    () => plannerGraph ? resolveClosedEdgeIds(plannerGraph, currentClosedKeys) : new Set<string>(),
    [plannerGraph, currentClosedKeys],
  );
  const reportedClosures = statusTrial.enabled && statusTrial.usableReport
    ? statusTrial.assessment.reviewedItems.filter(item => restrictsTerrain(item.state))
      .map(item => {
        const name = 'mappedSectionsOnly' in item && item.mappedSectionsOnly
          ? t('madonnaPilot.mappedClosureName', { name: item.name }) : item.name;
        return { id: item.sourceId, name: item.state === 'partial'
          ? t('madonnaPilot.partialClosureName', { name })
          : name, kind: item.kind, state: item.state === 'closed' && item.inferredPisteAccessEdgeIds?.length ? 'shared' : item.state };
      })
    : [];
  // Navigation looks for a newer report by itself. A failed check stays silent and keeps the last report.
  const { refreshIfOlder } = statusTrial;
  const refreshesInNavigation = !!navRoute && !previewMode && wantsManagedStatus;
  useEffect(() => {
    if (!refreshesInNavigation) return;
    const check = () => { if (document.visibilityState !== 'hidden') refreshIfOlder(NAV_REFRESH_MS); };
    check();
    const timer = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refreshesInNavigation, refreshIfOlder]);

  const planningContext = (mode: TimingMode, arriveAt?: number) => {
    const at = Date.now();
    const current = statusTrial.current(mode, at, arriveAt);
    const assessment = current.assessment;
    const operatingStatus = trialProvenance(current, at);
    const mine = activeMarks(marksRef.current, at);
    return {
      markedOpen: new Set(current.applied ? current.keys.filter(key => key in mine.opened) : []),
      at, operatingStatus, openEvidence: trialOpenEvidence(assessment, current.applied),
      signature: current.signature, hasOperatorClosures: current.keys.length > 0, hasAvoided: avoidedRef.current.length > 0,
      closedKeys: mergeCurrentClosures([...Object.keys(mine.closed), ...avoidedRef.current], {
        enabled: current.enabled, eligible: current.applied,
        validUntil: assessment.validUntil, coversArrival: current.applied, keys: current.keys,
        opened: Object.keys(mine.opened),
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
  const withMarkedOpen = (route: Route, context: ReturnType<typeof planningContext>, edges = edgeMap): Route => {
    const names = new Set(route.legs.flatMap(leg => {
      const edge = edges.get(leg.edgeId);
      return edge && context.markedOpen.has(`edge:${edge.routeStartParentId ?? edge.id}`)
        ? [terrainName(edge) ?? t('terrain.unnamedPiste')] : [];
    }));
    const others = route.warnings.filter(warning => warning.code !== 'marked_open');
    return !names.size && others.length === route.warnings.length ? route : { ...route, warnings: [...others,
      ...[...names].map(name => ({ code: 'marked_open' as const, message: { key: 'warn.markedOpen', params: { name } } }))] };
  };
  const stampRoute = (route: Route, context: ReturnType<typeof planningContext>, edges = edgeMap): Route => {
    const operatingStatus = routeStatus(route.legs.map(leg => leg.edgeId), context, edges);
    const noted = withMarkedOpen(route, context, edges);
    return operatingStatus ? { ...noted, stats: { ...noted.stats, operatingStatus } } : noted;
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
    setStatsFocus(null);
    setFeaturedIconicId(undefined);
    setDeepLinkActive(false);
    setGlobalView(false);
    setResortFrameSeq((n) => n + 1);
  }, [resortId, stopAndroidTrip]);
  const handleEnterGlobalView = useCallback(() => {
    setStatsFocus(null);
    setGlobalViewHintDismissed(false);
    setGlobalView(true);
  }, []);
  // Only spend the daily notice once we know a usable live report is not being applied.
  useEffect(() => {
    if (resumeOffer || wantsManagedStatus) {
      setPopup(existing => existing && typeof existing === 'object' && 'assumedOpenResortId' in existing ? null : existing);
      return;
    }
    if (!resortId || !shouldShowStatusNotice(resortId)) {
      setPopup(existing => existing && typeof existing === 'object' && 'assumedOpenResortId' in existing
        && existing.assumedOpenResortId !== resortId ? null : existing);
      return;
    }
    setPopup({ assumedOpenResortId: resortId });
  }, [resortId, wantsManagedStatus, resumeOffer]);
  const center: LonLat =
    deepLinkActive && deepLink.lon != null && deepLink.lat != null
      ? { lon: deepLink.lon, lat: deepLink.lat }
      : resortEntry
        ? { lon: resortEntry.center.lon, lat: resortEntry.center.lat }
        : { lon: 10.826, lat: 46.23 };

  // The loaded graph can lag behind the picker, so never frame one resort on another's terrain.
  const opening = useMemo(() => !deepLinkActive && graph?.resortId === resortId ? openingLines(graph.edges) : null,
    [deepLinkActive, graph, resortId]);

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

  const stopsFor = (route: Route, at: number, edges = edgeMap) => closingStops(route, edges, liftHours, prefs.speeds,
    route.stats.timingMode === 'arrive_by' ? Date.parse(route.stats.startTime ?? '') : at, resortZone);
  const closingInfo: ClosingInfo = {
    timeZone: resortZone, now: statusTrial.now,
    of: route => routeClosing(route, stopsFor(route, statusTrial.now), statusTrial.now),
    known: id => !!hoursOf(edgeMap.get(id), liftHours),
  };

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
    const trip = createLockedTrip(route, routeEdges, routeNodes, language, voiceGuidance, androidRouteExpiry(route),
      stopsFor(route, Date.now(), routeEdges));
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
      ? routeOpeningNotice ?? ((!wantsManagedStatus && (!statusTrial.usableReport || statusTrial.assessment.refreshRecommended))
        || navRestrictionNotice ? statusTrial.navNotice : undefined)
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
    if (!voicePath || rerouting || navNeedsReview || !navRoute || !navData || navData.offRoute || !position) return null;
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
  }, [navData, navRoute, voicePath, rerouting, navNeedsReview, previewMode, simPos, live.tracking, live.position, edgeMap,
    openEvidence.skiOuts, openEvidence.pisteAccess]);
  const navStops = useMemo(() => navRoute && !previewMode
    ? closingStops(navRoute, edgeMap, liftHours, prefs.speeds, statusTrial.now, resortZone) : [],
  [navRoute, previewMode, edgeMap, liftHours, prefs.speeds, statusTrial.now, resortZone]);
  const closingAhead = navRoute && navData && !navData.offRoute && !navNeedsReview
    ? upcomingClosing(navStops, navRoute.legs, navData.legIndex, navData.rem.timeS, statusTrial.now) : null;
  const closingId = closingAhead && `${closingAhead.stop.name}|${closingAhead.stop.closesAt}`;
  const closingMinutes = closingAhead && Math.floor(closingAhead.leftMs / 60_000);
  const closingAnnouncement = useMemo(() => {
    const message = closingCue(closingAhead);
    return closingId && message ? { id: closingId, message } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closingId, closingMinutes]);
  const closingNotice = closingAhead && dismissedClosing !== `${closingId}|${closingAhead.missed}` ? (() => {
    const { stop, leftMs, needMs, missed, more } = closingAhead;
    // The card above already names the lift when it comes next.
    const next = navData?.step.next;
    const name = next?.kind === 'lift' && next.fromLeg <= stop.leg && stop.leg <= next.toLeg ? '' : bidiName(stop.name);
    const closed = leftMs <= 0;
    const whole = (minutes: number) => fmtDuration(minutes * 60).replace(/ /g, '\u00a0');
    const time = closed ? fmtClockIn(stop.closesAt, resortZone) : whole(Math.floor(leftMs / 60_000));
    return {
      title: t(`closing.${closed ? 'aheadClosed' : 'ahead'}${name ? 'Named' : ''}`, { name, time }),
      detail: [!closed && t('closing.need', { time: whole(Math.ceil(needMs / 60_000)) }), more > 0 && t('closing.more', { count: more })]
        .filter(Boolean).join(' \u00b7 ') || undefined,
      missed, onDismiss: () => setDismissedClosing(`${closingId}|${missed}`),
    };
  })() : undefined;
  const navVoice = useNavigationVoice(voicePath, voiceSample, previewMode ? 'preview' : 'live',
    voiceGuidance && !androidLive && !nativePreview, language, t, notify, closingAnnouncement);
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

  const startNav = () => beginNav(false);
  const beginNav = (evenIfLate: boolean) => {
    setLateStart(null);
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
      : routeForNavigation(graphToday(plannerGraph), prefs, selected, closedKeys, new Date(context.at));
    const late = current && !evenIfLate ? routeClosing(current, stopsFor(current, context.at), context.at) : null;
    if (late?.state === 'late') {
      setLateStart(late);
      return;
    }
    setDismissedClosing(null);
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
    setReviewedNavRoute(null);
    setRerouteRequest(null);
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
   * tap; this is the other intent — clear the form too, without changing other map highlights.
   */
  const clearPlan = () => {
    setOpenSection('plan');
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
    setTimingMode('now');
    setArriveTime(nowLocalDatetime());
    setPinMode(null);
    setPlan(null);
    setSelectedRoute(0);
    setSelectedRange(null);
    setPreviewDismissed(false);
  };
  // On mobile the bottom sheet must never overlap the navigation overlay.
  useEffect(() => { if (navRoute) setPanelOpen(false); }, [navRoute]);
  useEffect(() => { setFocusGeometry(null); }, [closedKeys]);
  const runReroute = useEffectEvent(() => {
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
    const search = (missed: readonly string[] = []) => planItinerary(graphToday(plannerGraph), {
      resortId,
      fromNodeId: near.id,
      toNodeId: destination,
      timing: { mode: 'now' },
      prefs,
      closedKeys: [...context.closedKeys, ...[...unsupportedOpenings(context.openEvidence.open), ...missed].map(id => `edge:${id}`)],
    }, navRoute?.waypoints?.slice(passed).map(stop => stop.nodeId) ?? [], new Date(context.at));
    const result = planBeforeClosing(search(), edgeMap, liftHours, context.at, resortZone, route => stopsFor(route, context.at), search);
    if (result.error || !result.routes.length) {
      notify(context.hasOperatorClosures ? t('statusTrial.noRoute')
        : result.error ? tr(t, result.error) : t('app.notice.navNoRouteHere'), 'warning');
      return;
    }
    const isLate = (route: Route) => Number(routeClosing(route, stopsFor(route, context.at), context.at)?.state === 'late');
    const routes = result.routes.map(route => stampRoute(route, context)).sort((a, b) => isLate(a) - isLate(b));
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
  });
  useEffect(() => {
    if (!rerouting) return;
    let calculation: number | undefined;
    // Let the paused banner paint before the synchronous route search starts.
    const paint = requestAnimationFrame(() => {
      calculation = requestAnimationFrame(() => {
        try {
          runReroute();
        } finally {
          setRerouteRequest(null);
        }
      });
    });
    return () => {
      cancelAnimationFrame(paint);
      if (calculation !== undefined) cancelAnimationFrame(calculation);
    };
  }, [rerouteRequest, rerouting]);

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
    const resumed = planResumedNavigation(graphToday(effectiveGraph), resumeOffer, position, prefs, safeClosedKeys, new Date(context.at));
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
    setSharePrompt(null);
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

  const orderedPoints = useMemo<OrderedPoint[]>(() => [
    { nodeId: fromNodeId, label: fromCustom ?? undefined, anchor: activeEdgeStart ?? undefined },
    ...viaStops,
    { nodeId: toNodeId, label: toCustom ?? undefined, anchor: finishAnchor?.nodeId === toNodeId ? finishAnchor : undefined },
  ], [fromNodeId, fromCustom, activeEdgeStart, viaStops, toNodeId, toCustom, finishAnchor]);
  const pointPickContext = useMemo(() => ({ orderedPoints, effectiveGraph, navRoute, globalView, resortId }),
    [orderedPoints, effectiveGraph, navRoute, globalView, resortId]);
  const currentPointPickContext = useRef(pointPickContext);
  currentPointPickContext.current = pointPickContext;

  const beginPointPick = () => {
    startRequest.current++;
    setPinMode(null);
    setPinMiss(false);
    setStartChoices([]);
  };

  const applyPointOrder = useCallback((arranged: OrderedPoint[]) => {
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
  }, [invalidateItinerary]);

  const insertPoint = useCallback((target: InsertionTarget, point: OrderedPoint) => {
    const arranged = insertItineraryPoint(orderedPoints, target, point);
    if (!arranged) {
      notify(t('app.waypoints.insertUnavailable'), 'warning');
      return;
    }
    applyPointOrder(arranged);
    if (target === 'before-start' && point.anchor?.candidate.edge.kind === 'lift') setTimingMode('now');
  }, [orderedPoints, applyPointOrder, notify, t]);

  const chooseDestination = useCallback((target: Exclude<PointTarget, 'from'>, nodeId: string, label?: string, anchor?: EdgeStart) => {
    if (isInsertionTarget(target)) {
      insertPoint(target, { nodeId, label, anchor });
      return;
    }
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
  }, [invalidateItinerary, insertPoint]);

  const chooseEdgePoint = useCallback((candidate: StartCandidate, target: PointTarget, savedLabel?: string) => {
    const nodeId = `route-start-${++startSequence.current}`;
    const pisteLabel = [candidate.edge.pisteRef, candidate.edge.pisteName].filter(Boolean).join(' · ');
    if (target !== 'from') {
      chooseDestination(target, nodeId, savedLabel ?? (pisteLabel || t('app.startPoint.pinned')), { candidate, nodeId });
      return;
    }
    startRequest.current++;
    setEdgeStart({ candidate, nodeId });
    setFromNodeId(nodeId);
    setFromCustom(savedLabel ?? (candidate.edge.kind === 'piste' ? pisteLabel || t('app.startPoint.unnamedPiste') : null));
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

  useEffect(() => {
    const syncPlaces = (event: StorageEvent) => {
      if (event.key !== null && event.key !== SAVED_KEYS.places) return;
      try {
        setPlaces(loadSavedPlaces());
      } catch (error) {
        console.warn('Could not read saved places.', error);
        setPlaces(null);
        notify(t('savedPlaces.readError'), 'warning');
      }
    };
    window.addEventListener('storage', syncPlaces);
    return () => window.removeEventListener('storage', syncPlaces);
  }, [notify, t]);

  const openSavedPlaces = (mode: PointTarget | 'manage' | 'create', fixedPlace?: PlaceToSave) => {
    try {
      const stored = loadSavedPlaces();
      setPlaces(stored);
      if (mode !== 'manage' && mode !== 'create' && !stored.some(place => place.resortId === resortId)) {
        notify(t('savedPlaces.empty'));
        return false;
      }
      setPlacePin(null);
      setPlaceToSave(fixedPlace ?? null);
      setPinMode(null);
      startRequest.current++;
      setPlacesMode(mode);
      return true;
    } catch (error) {
      console.warn('Could not read saved places.', error);
      setPlaces(null);
      notify(t('savedPlaces.readError'), 'warning');
      return false;
    }
  };
  const openMoreDialog = (target: MoreDialog, anchor: HTMLElement) => {
    switch (target) {
      case 'places': if (!openSavedPlaces('manage')) return; break;
      case 'liveStatus': setLiveStatusSettingsOpen(true); break;
      case 'links': setLinksOpen(true); break;
      case 'backup': setSavedDataOpen(true); break;
      case 'report': setReportSubject({}); break;
      case 'about': setAboutOpen(true); break;
    }
    setMoreDialog({ target, anchor });
  };
  const closeMoreDialog = (target: MoreDialog, close: () => void) => {
    close();
    setMoreDialog(current => current?.target === target ? null : current);
  };
  const moreBack = (target: MoreDialog, close: () => void) => moreDialog?.target === target
    ? { label: t('app.backToMore'), onClick: () => {
      closeMoreDialog(target, close);
      if (moreDialog.anchor.isConnected) setOverflowMenu({ anchor: moreDialog.anchor, source: 'appBar' });
    } } : undefined;
  const closePlaces = () => { setPlacesMode(null); setPlaceToSave(null); };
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
    if (!placesMode || placesMode === 'manage' || placesMode === 'create' || navRoute) return;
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
    if (!effectiveGraph) return false;
    const { node, candidates } = findRouteStart(effectiveGraph, { ...point, ele: null }, radiusM, isStartTarget(target), options?.tapDistancePx);
    if (node) {
      const label = options?.locationLabel ?? pointNameForNode(effectiveGraph.points, node.id) ?? node.name ?? t('app.startPoint.pinned');
      if (target === 'from') chooseStartNode(node.id, label);
      else chooseDestination(target, node.id, label);
    } else if (candidates.length === 1 && candidates[0].edge.kind === 'piste') chooseEdgePoint(candidates[0], target);
    else if (candidates.length) {
      setChoiceTarget(target);
      setStartChoices(candidates);
    }
    else return false;
    return true;
  }, [effectiveGraph, chooseEdgePoint, chooseStartNode, chooseDestination, t]);

  // Enter map-pin mode; on mobile also minimise the sheet so the map is tappable.
  const enterPinMode = (which: PointTarget) => {
    startRequest.current++;
    setPinMiss(false);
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
  const cancelRoutePin = () => {
    startRequest.current++;
    setPinMode(null);
    setPinMiss(false);
    if (isMobile) setPanelOpen(true);
  };
  const cancelLinkPin = () => {
    setLinkPinMode(null);
    setLinksOpen(true);
    if (isMobile) setPanelOpen(true);
  };

  const pickLocationFor = (which: PointTarget) => {
    if (!effectiveGraph || !('geolocation' in navigator)) {
      notify(t('app.notice.geoUnavailable'), 'warning');
      return;
    }
    const request = ++startRequest.current;
    const stillCurrent = () => currentPointPickContext.current === pointPickContext
      && startRequest.current === request;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!stillCurrent()) return;
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        if (!(accuracy > 0 && accuracy <= 40)) {
          notify(t('app.startPoint.inaccurate'), 'warning');
          return;
        }
        if (!pickPointAt(which, { lat, lon }, Math.max(20, accuracy), { locationLabel: t('app.point.myLocation') })) {
          notify(t('app.startPoint.noMatch'), 'warning');
        }
      },
      () => { if (stillCurrent()) notify(t('app.notice.geoFailedPick'), 'warning'); },
      { timeout: 5000, enableHighAccuracy: true },
    );
  };

  const doPlan = (fromId: string | null = fromNodeId, toId: string | null = toNodeId, stops = viaStops, showResults = true,
    announceError = !showResults || !!navRoute): PlanResult | undefined => {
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
    const arriveAt = mode === 'arrive_by' ? new Date(arriveTime).getTime() : undefined;
    const context = planningContext(mode, arriveAt);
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
    const planningGraph = graphToday(plannerGraph);
    const replay = exact && routeForNavigation(planningGraph, prefs, exact, closedKeys, now);
    const search = (missed: readonly string[] = []) => planItinerary(planningGraph, {
        resortId,
        fromNodeId: fromId,
        toNodeId: toId,
        timing: mode === 'arrive_by'
          ? { mode: 'arrive_by', time: new Date(arriveTime).toISOString() }
          : { mode: 'now' },
        prefs,
        closedKeys: missed.length ? [...closedKeys, ...missed.map(id => `edge:${id}`)] : closedKeys,
      }, via, now, constraints);
    const result: PlanResult = exact
      ? replay ? { routes: [replay] } : { routes: [], error: { key: 'longest.runUnavailable' } }
      : mode === 'now' ? planBeforeClosing(search(), edgeMap, liftHours, context.at, resortZone, route => stopsFor(route, context.at), search)
        : search();
    result.routes = result.routes.map(route => stampRoute(route, context));
    planStatusSignature.current = context.signature;
    if (context.hasAvoided && (result.error?.key === 'plan.error.noneClosures' || result.error?.key === 'app.waypoints.noSegment')) {
      result.error = { key: 'terrain.noRouteWithAvoids' };
    } else if (context.hasOperatorClosures && result.error?.key === 'plan.error.noneClosures') {
      result.error = { key: 'statusTrial.noRoute' };
    }
    setPlan(result);
    planArriveAt.current = arriveAt;
    setPlanTimingMode(mode);
    // Never open on an option that no longer works today when another one does.
    const inTime = Math.max(0, result.routes.findIndex(route => routeClosing(route, stopsFor(route, context.at), context.at)?.state !== 'late'));
    setSelectedRoute(inTime);
    setSelectedRange(null);
    setFocusGeometry(null);
    setDetailedPlan(null);
    if (showResults && !navRoute) {
      const foundRoute = result.routes.length > 0;
      setPanelOpen(!foundRoute);
      setOpenSection(foundRoute ? 'plan' : 'routes');
    }
    setPreviewDismissed(false);
    if (result.error) {
      if (announceError) notify(tr(t, result.error), 'warning');
      return result;
    }
    // Frame the route we're about to show, the way the longest-run finder does. Without this the
    // camera stays wherever the user last left it, which after picking A and B is often nowhere
    // near the route.
    const first = result.routes[inTime];
    if (first && showResults && !navRoute) {
      const coords = first.legs.flatMap((l) => {
        const edge = edgeMap.get(l.edgeId);
        return edge ? edge.geometry.map((p) => [p.lon, p.lat] as [number, number]) : [];
      });
      if (coords.length >= 2) {
        fitSeq.current += 1;
        setFitRequest({ coords, seq: fitSeq.current });
      }
    }
    return result;
  };

  // A report can arrive after its search was answered. Only one that affects the routes on screen
  // replaces them, and the skier stays where they are.
  const applyReportToPlan = useEffectEvent(() => {
    if (!plan || searchPending) return;
    const context = planningContext(planTimingMode, planArriveAt.current);
    if (planStatusSignature.current === context.signature) return;
    const effect = plannerGraph && reportEffect(
      plan.routes, resolveClosedEdgeIds(plannerGraph, context.closedKeys), context.openEvidence.open);
    if (plannerGraph && plan.routes.length && !effect) {
      const next: PlanResult = { ...plan, routes: plan.routes.map(route => ({ ...withMarkedOpen(route, context), stats: {
        ...route.stats, operatingStatus: routeStatus(route.legs.map(leg => leg.edgeId), context),
      } })) };
      planStatusSignature.current = context.signature;
      setPlan(next);
      setDetailedPlan(shown => shown === plan ? next : shown);
      setCompareArrivalPlan(shown => shown === plan ? next : shown);
      return;
    }
    if (navRoute || !plannerGraph || !fromNodeId || !toNodeId || selected?.signedCircuit) {
      setPlan(null);
      setSelectedRange(null);
      if (!navRoute) notify(t('statusTrial.routeChanged'), 'warning');
      return;
    }
    const hadRoutes = plan.routes.length > 0;
    // The Options tab explains a missing route itself; elsewhere a message has to.
    const showsPlan = openSection === 'plan' || openSection === 'routes';
    const result = doPlan(fromNodeId, toNodeId, viaStops, false, hadRoutes && !showsPlan);
    if (result?.routes.length) {
      notify(t(effect === 'closed' ? 'statusTrial.routesReplaced' : 'statusTrial.routesUpdated'), 'info');
    } else if (hadRoutes && showsPlan) {
      setOpenSection('routes');
      setPanelOpen(true);
    }
  });
  useEffect(() => { applyReportToPlan(); }, [statusTrial.signature, searchPending]);

  // A search looks for a newer operator report first, but never waits long for one.
  const findRoute = (fromId = fromNodeId, toId = toNodeId) => {
    if (wantsManagedStatus && !(statusTrial.usableReport && settledReport(statusTrial.assessment.fetchedAt, Date.now(), getResort(resortId)?.timezone))
      && statusTrial.refreshIfOlder(SEARCH_REFRESH_MS)) setSearchPending(resortId);
    else doPlan(fromId, toId);
  };
  const finishSearch = useEffectEvent(() => {
    const current = searchPending === resortId && !navRoute && fromNodeId && toNodeId;
    setSearchPending(null);
    if (current) doPlan();
  });
  const searchReady = searchPending !== null && !statusTrial.busy;
  useEffect(() => {
    if (searchPending === null) return;
    const timer = window.setTimeout(finishSearch, searchReady ? 0 : SEARCH_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [searchPending, searchReady]);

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
    if (await shareOnAndroid(`${message}\n${url}`)) return;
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

  const sharePlace = (coord: LonLat, place: string) => {
    setShareOpen(false);
    void shareCoord(coord, place, t('app.share.msgHere', { place }));
  };

  const shareMyLocation = () => {
    setShareOpen(false);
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

  // A link tapped while the app is open starts it afresh there, but never in the middle of a trip.
  const [openedLink, setOpenedLink] = useState<string | null>(start.waiting);
  const linkMustWait = !!navRoute || !!resumeOffer || !!androidState?.active || !!androidState?.starting;
  useEffect(() => onSharedLink(setOpenedLink), []);
  useEffect(() => {
    if (openedLink !== null && !linkMustWait) window.location.replace(`/${openedLink}`);
  }, [openedLink, linkMustWait]);
  // Once a trip starts, the address must not offer the place it began with again after a reload.
  const dropAddressLink = () => window.history.replaceState(null, '', window.location.pathname);
  useEffect(() => {
    if (navRoute && deepLink.toLat != null) dropAddressLink();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navRoute]);
  /** The sender's "My location" would read as the reader's own. */
  const sharedName = (name?: string) => (Object.keys(LANGUAGES).some(lng => t('app.point.myLocation', { lng }) === name)
    ? undefined : name?.trim() || undefined);
  const waitingPlace = openedLink !== null && navRoute ? parseMapLink(openedLink) : null;
  const closeWaitingPlace = () => { setOpenedLink(null); dropAddressLink(); };
  const saveWaitingPlace = async ({ resortId: placeResort, toLat, toLon, toName }: MapLink): Promise<string | null> => {
    if (!placeResort || toLat == null || toLon == null || !places) return null;
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const name = (sharedName(toName) ?? t('app.sharePrompt.locationAt', { time })).slice(0, MAX_PLACE_NAME).trim();
    const point = { lon: toLon, lat: toLat };
    if (places.length >= MAX_SAVED_PLACES) {
      notify(t('savedPlaces.limit', { max: MAX_SAVED_PLACES }), 'warning');
      return null;
    }
    // Attached to the map now, as the regular card does, so it can be used as a destination later.
    const map = effectiveGraph?.resortId === placeResort ? effectiveGraph : await loadResortGraph(placeResort).catch(() => null);
    const near = map && nearestNode(map, toLon, toLat);
    const anchor = (map && matchSavedPlacePin(map, point)) ?? (near ? { point: near.point, nodeId: near.id } : { point });
    const known = places.some(place => place.resortId === placeResort && place.name === name && haversineM({ ...place.point, ele: null }, { ...anchor.point, ele: null }) <= 12);
    return known || await savePlaceList([...places, { ...anchor, id: crypto.randomUUID(), name, resortId: placeResort }]) ? name : null;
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
    const name = sharedName(deepLink.toName);
    setToCustom(`📍 ${name ?? t('app.sharePrompt.unnamed')}`);
    setOpenSection('plan');
    setSharePrompt({
      resortId, nodeId: dest.id, name,
      point: { lon: deepLink.toLon, lat: deepLink.toLat },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveGraph, resortId, resumeOffer]);

  // "Navigate" on the shared-location prompt: fetch the recipient's current location, set it as
  // the start, and run the route straight away (passing ids explicitly to avoid a stale-state race).
  const navigateToShared = (toId: string | null) => {
    setSharePrompt(null);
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
        findRoute(n.id, toId);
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
      return false;
    }
    const a = resolveLinkEnd(linkFrom);
    const b = resolveLinkEnd(linkTo);
    if (!a || !b || a.id === b.id) {
      notify(t('app.notice.linkPickDistinct'), 'warning');
      return false;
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
    return true;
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
    const pointName = graph && pointNameForNode(graph.points, nodeId);
    if (pointName) return bidiName(pointName);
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

  const longestKey = JSON.stringify([
    prefs.allowPoling, prefs.maxDifficulty, prefs.allowOffPiste, prefs.avoidSyntheticBridges, closedKeys, openedKeys, avoidedKeys, statusTrial.signature,
  ]);
  const longestRuns = effectiveGraph?.resortId === resortId && longestResult?.graph === effectiveGraph
    && longestResult.key === longestKey ? longestResult.runs : null;
  const currentLongest = longestRuns?.[longestIdx] ?? null;
  const longestSectionActive = openSection === 'longest' && visibleResortTab === 'longest' && !navRoute;
  const computeLongestRuns = useEffectEvent((graph: ResortGraph, key: string) => {
    const context = planningContext('now');
    const runs = findLongestRuns(graph, prefs, 3, context.closedKeys).map(r => ({
      ...r,
      startName: nodeLabelFor(r.startNodeId),
      endName: nodeLabelFor(r.endNodeId),
      usesInferred: r.edges.some((e) => e.synthetic && !e.custom),
      operatingStatus: routeStatus(r.edges.map(edge => edge.id), context),
    }));
    setLongestResult({ graph, key, signature: context.signature, runs });
    setLongestIdx(0);
  });
  const showLongestOnMap = useCallback(() => {
    setPlan(null);
    setSelectedRange(null);
    setFocusGeometry(null);
    setLongestMap('visible');
    if (isMobile) setPanelOpen(false);
  }, [isMobile]);
  useEffect(() => {
    if (!longestSectionActive) {
      setLongestMap('hidden');
      return;
    }
    if (!effectiveGraph || effectiveGraph.resortId !== resortId) return;
    if (longestRuns === null) {
      computeLongestRuns(effectiveGraph, longestKey);
    } else if (!longestRuns.length && longestMap !== 'hidden') {
      setLongestMap('hidden');
      setPanelOpen(true);
    } else if (longestRuns.length && longestMap === 'pending') {
      showLongestOnMap();
    }
  }, [effectiveGraph, longestKey, longestMap, longestRuns, longestSectionActive, resortId, showLongestOnMap]);

  const stepLongest = (delta: number) => {
    if (!longestRuns || longestRuns.length === 0) return;
    const next = (longestIdx + delta + longestRuns.length) % longestRuns.length;
    setLongestIdx(next);
  };

  const mapLongest = longestSectionActive && longestMap === 'visible' && !plan && !focusGeometry
    ? currentLongest : null;
  const mapFocusGeometry = focusGeometry ?? mapLongest?.coords ?? null;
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
    if (pickPointAt(pinMode, point, 32, { tapDistancePx })) {
      cancelRoutePin();
    } else {
      setPinMiss(true);
    }
  };

  const handleStepClick = (routeIndex: number, fromLeg: number, toLeg: number) => {
    if (routeIndex !== selectedRoute) {
      setSelectedRoute(routeIndex);
      setSelectedRange([fromLeg, toLeg]);
    } else {
      setSelectedRange((cur) => (cur && cur[0] === fromLeg && cur[1] === toLeg ? null : [fromLeg, toLeg]));
    }
  };

  // --- Personal routing exclusions ---
  const replanPersonalChange = () => {
    if (selected?.fixedDescentStart !== undefined || navRoute?.fixedDescentStart !== undefined
      || selected?.signedCircuit || navRoute?.signedCircuit) {
      if (!navRoute) {
        setPlan(null);
        setSelectedRange(null);
        notify(t('statusTrial.routeChanged'), 'warning');
      }
    } else if (fromNodeId && toNodeId) doPlan(fromNodeId, toNodeId, viaStops, false);
  };

  const showMarks = (next: ManualMarks) => { marksRef.current = next; setMarks(next); };
  const refreshMarks = useEffectEvent(() => {
    const next = loadMarks(resortId);
    if (JSON.stringify(next) === JSON.stringify(marksRef.current)) return;
    showMarks(next);
    if (!navRoute && plan) {
      setPlan(null);
      setSelectedRange(null);
      notify(t('statusTrial.resultsChanged'), 'warning');
    }
  });
  const marksEnd = nextMarkExpiry(marks);
  useEffect(() => {
    if (marksEnd === null) return;
    const timer = window.setTimeout(() => refreshMarks(), Math.max(1, marksEnd - Date.now()));
    return () => window.clearTimeout(timer);
  }, [resortId, marksEnd]);
  useEffect(() => {
    const refresh = () => refreshMarks();
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === `skiwaze.closures.${resortId}`) refresh();
      if (event.key === null || event.key === `skiwaze.avoided.${resortId}`) {
        const next = loadAvoidedTerrain(resortId);
        avoidedRef.current = next;
        setAvoidedKeys(next);
        // A plan from another exclusion set must not remain available to start.
        setPlan(null);
        setSelectedRange(null);
      }
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [resortId]);

  const currentMarks = () => activeMarks(marksRef.current, Date.now());
  const dailyKeys = () => Object.keys(currentMarks().closed);
  const marksUntil = () => nextDayOpening(resortId, Date.now(), openingClock(resortId, statusAssessment.nextOpening));
  const persistMarks = (next: ManualMarks) => {
    try {
      const persistence = saveMarks(resortId, next);
      void persistence?.catch(() => {
        if (currentTerrainResort.current !== resortId) return;
        showMarks(loadMarks(resortId));
        setPlan(null);
      });
    } catch (error) {
      console.warn('Could not save manual closures.', error);
      notify(t('savedData.writeError'), 'warning');
      return false;
    }
    showMarks(next);
    return true;
  };
  const applyClosures = (next: string[]) => {
    const mine = currentMarks();
    const until = marksUntil();
    // The last tap counts, so closing something ends an "open" mark on the same ground.
    const shut = effectiveGraph ? resolveClosedEdgeIds(effectiveGraph, next.filter(key => !(key in mine.closed))) : new Set<string>();
    if (!persistMarks({
      closed: Object.fromEntries(next.map(key => [key, mine.closed[key] ?? until])),
      opened: Object.fromEntries(Object.entries(mine.opened).filter(([key]) => !shut.has(key.slice(5)))),
    })) return false;
    replanPersonalChange();
    return true;
  };
  const applyOpened = (keys: readonly string[], open: boolean) => {
    const mine = currentMarks();
    const until = marksUntil();
    const kept = Object.entries(mine.opened).filter(([key]) => !keys.includes(key));
    if (!persistMarks({ ...mine, opened: Object.fromEntries([...kept, ...(open ? keys.map(key => [key, until] as const) : [])]) })) return false;
    replanPersonalChange();
    return true;
  };
  // Once the resort stops reporting a piece closed, the mark has done its job. A later closure is news.
  const reportsClosed = statusTrial.enabled && statusTrial.usableReport && effectiveGraph?.resortId === resortId ? statusTrial.keys : null;
  const endSettledMarks = useEffectEvent((keys: readonly string[]) => {
    const mine = currentMarks();
    const opened = Object.entries(mine.opened).filter(([key]) => keys.includes(key));
    if (opened.length < Object.keys(mine.opened).length) persistMarks({ ...mine, opened: Object.fromEntries(opened) });
  });
  useEffect(() => { if (reportsClosed && openedKeys.length) endSettledMarks(reportsClosed); }, [reportsClosed, openedKeys]);
  /** Where the closed thing stays in view, the screen already shows it. A route step just disappears, so that one says why. */
  const markClosed = (key: string, label?: string) => {
    const keys = dailyKeys();
    if (keys.includes(key)) return;
    if (applyClosures([...keys, key]) && label) notify(t('app.notice.closedMarked', { label }), 'success');
  };

  const reopenClosures = (keys: readonly string[]) => applyClosures(dailyKeys().filter(key => !keys.includes(key)));
  const reopenClosure = (key: string) => reopenClosures([key]);
  const undoAllMarks = () => { if (persistMarks(NO_MARKS)) replanPersonalChange(); };
  const toggleAvoided = (key: string) => {
    if (navRoute) return;
    const current = avoidedRef.current;
    const next = current.includes(key) ? current.filter(item => item !== key) : [...current, key];
    try {
      const persistence = saveAvoidedTerrain(resortId, next);
      void persistence?.catch(() => {
        if (currentTerrainResort.current !== resortId) return;
        const restored = loadAvoidedTerrain(resortId);
        avoidedRef.current = restored;
        setAvoidedKeys(restored);
        setPlan(null);
      });
    } catch (error) {
      console.warn('Could not save avoided terrain.', error);
      notify(t('savedData.writeError'), 'warning');
      return;
    }
    avoidedRef.current = next;
    setAvoidedKeys(next);
    replanPersonalChange();
  };

  // Everything the user could close, whether or not a route has ever used it. Built from the
  // EFFECTIVE graph so a custom link's terrain is covered too.
  const closable = useMemo(() => (effectiveGraph ? closableItems(effectiveGraph) : []), [effectiveGraph]);

  const closedParts = useMemo(() => {
    const items = new Map(closable.map(item => [item.key, item]));
    const parts = new Map<string, ClosableItem>();
    for (const edge of effectiveGraph?.edges ?? []) {
      const key = `edge:${edge.id}`;
      const item = closedKeys.includes(key) && edge.kind !== 'lift' ? items.get(pisteClosureKey(edge) ?? '') : undefined;
      if (item) parts.set(key, item);
    }
    return parts;
  }, [closable, closedKeys, effectiveGraph]);
  const liveOpened = useMemo(() => managedStatusApplied ? openedKeys.filter(key => statusTrial.keys.includes(key)) : [],
    [managedStatusApplied, openedKeys, statusTrial.keys]);
  const openedParts = useMemo(() => {
    const items = new Map(closable.map(item => [item.key, item]));
    const edges = new Map(effectiveGraph?.edges.map(edge => [edge.id, edge]));
    const named = (id: string) => { const edge = edges.get(id); return edge && items.get(pisteClosureKey(edge) ?? ''); };
    return new Map(openedKeys.flatMap(key => {
      const id = key.slice(5);
      // An unnamed link closed together with a piste belongs to that piste's row.
      const owner = named(id) ?? statusAssessment.reviewedItems.find(item => item.edgeIds.includes(id))?.edgeIds.map(named).find(Boolean);
      return owner ? [[key, owner] as const] : [];
    }));
  }, [closable, openedKeys, effectiveGraph, statusAssessment.reviewedItems]);
  /** Pistes with something still closed beside the part the skier marked open. */
  const partlyOpened = useMemo(() => {
    const open = new Set(openedKeys);
    return new Set(effectiveGraph?.edges.flatMap(edge => currentClosedKeys.includes(`edge:${edge.id}`) && !open.has(`edge:${edge.id}`)
      ? [pisteClosureKey(edge) ?? ''] : []));
  }, [effectiveGraph, currentClosedKeys, openedKeys]);
  const manualClosureCount = closureRows(closedKeys, closedParts).length + closureRows(openedKeys, openedParts).length;

  const closeFromPicker = (item: ClosableItem) => markClosed(item.key);

  const closedGeometry = useMemo(() => {
    if (!effectiveGraph) return [];
    const reviewed = managedStatusApplied ? statusAssessment.reviewedItems : [];
    return closedLines(effectiveGraph, currentClosedKeys, {
      manualKeys: closedKeys,
      reportedOpenEdgeIds: new Set(reviewed.filter(item => item.canShowSharedOpen).flatMap(item => item.edgeIds)),
      shareableClosedEdgeIds: new Set(reviewed.filter(item => item.canShareClosureOverlay).flatMap(item => item.edgeIds)),
    });
  }, [effectiveGraph, currentClosedKeys, closedKeys, managedStatusApplied, statusAssessment.reviewedItems]);
  const openedGeometry = useMemo(() => effectiveGraph ? closedLines(effectiveGraph, liveOpened) : [], [effectiveGraph, liveOpened]);
  const avoidedLabels = useMemo(() => avoidedTerrainLabels(effectiveGraph?.edges ?? [], avoidedKeys, currentClosedEdgeIds),
    [effectiveGraph, avoidedKeys, currentClosedEdgeIds]);
  const canInspectTerrain = prefs.inspectTerrain !== false && !!effectiveGraph && effectiveGraph.resortId === resortId
    && !globalView && !navRoute && !previewMode && !simPos && !pinMode && !linkPinMode && !pickingPlacePin && !selectingApproachPin && !resumeOffer;
  useEffect(() => { if (!canInspectTerrain) dismissTerrain(); }, [canInspectTerrain, dismissTerrain]);
  const visibleTerrain = canInspectTerrain && (!isMobile || !panelOpen) ? terrainTap : null;
  const inspectedTerrain = visibleTerrain?.candidates.find(candidate => candidate.key === visibleTerrain.key);
  const inspectedPart = useMemo(() => inspectedTerrain && effectiveGraph
    ? terrainPart(effectiveGraph.edges, inspectedTerrain) : undefined, [inspectedTerrain, effectiveGraph]);
  const partClosed = !!inspectedPart && inspectedPart.ids.every(id => closedKeys.includes(`edge:${id}`));
  const togglePart = () => {
    if (!inspectedPart || !inspectedTerrain) return;
    const keys = inspectedPart.ids.map(id => `edge:${id}`);
    const whole = inspectedTerrain.key;
    // With the whole piste closed, this narrows it to the tapped part in one step.
    if (partClosed && !closedKeys.includes(whole)) reopenClosures(keys);
    else applyClosures([...new Set([...dailyKeys().filter(key => key !== whole), ...keys])]);
  };
  const inspectTerrain = (tap: TerrainTap) => {
    if (!canInspectTerrain || !effectiveGraph) return;
    const candidates = terrainCandidates(effectiveGraph.edges, tap);
    if (!candidates.length) { dismissTerrain(); return; }
    if (!tapHintSeen) finishTapHint();
    setTerrainTap({ point: tap.point, candidates, key: candidates.length === 1 ? candidates[0].key : undefined });
    if (isMobile) setPanelOpen(false);
  };
  const inspectedItem = inspectedTerrain && managedStatusApplied ? statusTrial.assessment.reviewedItems
    .find(item => !('mappedSectionsOnly' in item && item.mappedSectionsOnly)
      // Judge the line on the card. A same-name branch can be a different row in the operator's report.
      && inspectedTerrain.line.every(edge => !inspectedTerrain.edges.includes(edge) || item.edgeIds.includes(edge.id))) : undefined;
  const inspectedReport = inspectedTerrain && inspectedItem?.inferredPisteAccessEdgeIds?.includes(inspectedTerrain.edge.id)
    ? 'shared' as const : inspectedItem?.state;
  // What the report shuts on the tapped piste. Pistes only: a lift marked open by mistake could strand someone.
  const inspectedShut = useMemo(() => {
    if (!inspectedTerrain || !effectiveGraph || !managedStatusApplied || inspectedTerrain.edge.kind !== 'piste'
      || inspectedReport === 'preparation') return [];
    const reported = new Set(statusTrial.keys);
    const own = new Set([...effectiveGraph.edges.filter(edge => edge.kind !== 'lift' && edgeClosureKeys(edge).includes(inspectedTerrain.key))
      .map(edge => edge.id), ...inspectedItem?.edgeIds ?? []]);
    return [...own].map(id => `edge:${id}`).filter(key => reported.has(key));
  }, [inspectedTerrain, effectiveGraph, managedStatusApplied, inspectedReport, inspectedItem, statusTrial.keys]);
  const inspectedOpen = useMemo(() => {
    if (!inspectedTerrain || !inspectedShut.length) return undefined;
    const tapped = `edge:${inspectedTerrain.edge.id}`;
    const part = inspectedShut.includes(tapped) ? inspectedPart?.ids.map(id => `edge:${id}`).filter(key => inspectedShut.includes(key)) : undefined;
    const isOpen = (keys: readonly string[]) => keys.every(key => openedKeys.includes(key));
    return {
      tappedShut: inspectedShut.includes(tapped), tappedOpen: openedKeys.includes(tapped), whole: { keys: inspectedShut, open: isOpen(inspectedShut) },
      part: part && part.length < inspectedShut.length ? { keys: part, open: isOpen(part) } : undefined,
    };
  }, [inspectedTerrain, inspectedShut, inspectedPart, openedKeys]);
  const toggleOpened = (which: 'part' | 'whole') => {
    const target = inspectedOpen?.[which];
    if (target) applyOpened(target.keys, !target.open);
  };
  const inspectedRetrieval = inspectedTerrain && inspectedReport
    ? wantsSellaStatus ? sellaTrial.snapshot?.retrievedAt : wantsListedStatus ? listedTrial.snapshot?.retrievedAt : madonnaTrial.snapshot?.pageFetchedAt[
    inspectedTerrain.edge.kind === 'lift' ? 'lifts' : 'pistes'
    ] : undefined;

  const inspectedRows = wantsLiveStatus && inspectedItem
    ? madonnaTrial.assessment.reviewedItems.find(item => item.sourceId === inspectedItem.sourceId)?.rowIds : undefined;
  const inspectedReason = inspectedRows && madonnaTrial.snapshot
    ? madonnaTrial.snapshot.items.filter(row => inspectedRows.includes(row.id))
      .map(row => trainingText(row, statusTrial.now, madonnaTrial.snapshot!.pageFetchedAt.pistes, t)?.text).find(Boolean) : undefined;

  const locateClosure = (keys: readonly string[]) => {
    if (!effectiveGraph) return;
    const coords = keys.flatMap(key => geometryForClosure(effectiveGraph, key));
    if (coords.length >= 2) setFocusGeometry(coords);
    else notify(t('app.notice.closureLocateFailed'), 'warning');
  };

  const points = graph?.points ?? [];
  const pickerPisteColors = useMemo(() => routingGraph ? pointPisteColors(routingGraph) : undefined, [routingGraph]);

  const startCandidateLabel = ({ edge }: StartCandidate) => edge.kind === 'lift'
    ? t(edge.isDownload ? 'app.startPoint.liftDown' : 'app.startPoint.liftUp', {
      name: bidiName(edge.liftName || t('step.lift.any')),
    })
    : [edge.pisteRef, edge.pisteName].filter(Boolean).join(' · ') || t('app.startPoint.unnamedPiste');
  const approachChoices = (owner: NonNullable<typeof approachPin>['owner'], locating: boolean, locate: () => void,
    options?: { locationLabel?: string; locationDetail?: string; between?: ReactNode }) => {
    const choices = approachPin?.owner === owner ? approachPin.choices : undefined;
    return (
      <>
        <PlanRows>
          <PlanRow compact label={options?.locationLabel ?? t('picker.myLocation')}
            detail={locating ? <span role="status">{t('app.resume.locating')}</span> : (options?.locationDetail ?? t('app.approach.gpsChoiceHint'))}
            leading={locating ? <CircularProgress size={16} aria-hidden /> : <MyLocationIcon sx={{ fontSize: 16, color: 'text.secondary' }} />}
            disabled={!effectiveGraph || locating} onClick={locate} />
          {options?.between}
          <PlanRow compact label={t('picker.pinOnMap')} detail={t('app.approach.pinChoiceHint')}
            leading={<PlaceOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />}
            disabled={!effectiveGraph || locating} onClick={() => enterApproachPinMode(owner)} />
        </PlanRows>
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
  const fromLabel = startingOnLift ? startCandidateLabel(activeEdgeStart.candidate)
    : activeEdgeStart ? fromCustom ?? startCandidateLabel(activeEdgeStart.candidate)
    : fromCustom ?? (fromNodeId ? nodeLabelFor(fromNodeId) : null);
  const toLabel = toCustom ?? (toNodeId ? nodeLabelFor(toNodeId) : null);
  const navDestinationId = navRoute?.legs.at(-1)?.toNodeId;
  const navDestinationLabel = navDestinationId
    ? (navDestinationId === toNodeId ? toLabel : null) ?? nodeLabelFor(navDestinationId)
    : undefined;
  const navArrived = androidReading?.reason === 'arrived' || (!isAndroidApp && !previewMode && !simPos
    && voiceSample != null && voiceSample.position.accuracy > 0
    && Date.now() - voiceSample.position.ts <= 10_000
    && (navData?.passed ?? 0) === (navRoute?.waypoints?.length ?? 0)
    && voiceCueAt(voiceSample)?.atLeg === Infinity);
  const viaMarkers = useMemo(() => viaStops.flatMap((stop, i) => {
    const point = stop.nodeId ? nodeMap.get(stop.nodeId)?.point : undefined;
    return point ? [{ lon: point.lon, lat: point.lat, number: i + 1 }] : [];
  }), [viaStops, nodeMap]);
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
    <Box sx={{ display: 'flex', flexShrink: 0, visibility: orderedPoints[index]?.nodeId ? 'visible' : 'hidden' }}>
      <IconButton size="small" disabled={!canMovePoint(index, -1)} onClick={() => movePoint(index, -1)}
        aria-label={t('app.waypoints.moveEarlier', { label })}><ExpandLessIcon /></IconButton>
      <IconButton size="small" disabled={!canMovePoint(index, 1)} onClick={() => movePoint(index, 1)}
        aria-label={t('app.waypoints.moveLater', { label })}><ExpandMoreIcon /></IconButton>
    </Box>
  );
  const planSummary =
    fromLabel || toLabel
      ? `${nameWithoutHeight(fromLabel ?? t('app.plan.from'))} → ${nameWithoutHeight(toLabel ?? t('app.plan.to'))}`
      : t('app.summary.pickStartEnd');
  const longestSummary = currentLongest
    ? `${nameWithoutHeight(currentLongest.startName)} → ${nameWithoutHeight(currentLongest.endName)}`
    : t('app.summary.findLongest');
  const linkGroupCount = useMemo(
    () => new Set(customEdges.map((e) => e.id.split('-').slice(0, 2).join('-'))).size,
    [customEdges],
  );
  const closedSummary = liveStatusOutage
    ? t('liveStatus.unavailableSummary', { manual: manualClosureCount })
    : statusTrial.enabled
    ? t('statusTrial.closedSummary', { manual: manualClosureCount, reported: reportedClosures.length })
    : closedKeys.length ? t('app.summary.closed', { count: manualClosureCount }) : t('app.summary.allOpen');
  const { mode, toggle: toggleTheme } = useThemeMode();
  const locateActive = live.tracking || !!simPos || !!androidReading;
  const locateTip = !locateActive ? t('app.locate.show') : following ? t('app.locate.following') : t('app.locate.recenter');

  // Mobile bottom navigation. "Route options" is folded into the Plan tab.
  const mobileTab = openSection === 'routes' ? 'plan' : openSection;
  // The Plan card carries its own two-tab strip (form / results). Its value IS `openSection`, not a
  // second piece of state: `setOpenSection('routes')` means "show me the options", so the strip
  // inherits those actions and cannot drift. Clamped to 'plan' whenever
  // there is nothing to show, otherwise clearing a route (or changing resort) leaves a blank card.
  const hasOptions = !!plan && (!!plan.error || plan.routes.length > 0);
  const planTab: 'plan' | 'routes' = openSection === 'routes' && hasOptions ? 'routes' : 'plan';
  const canClearPlan = !navRoute && (!!fromNodeId || !!toNodeId || viaStops.length > 0 || timingMode !== 'now' || !!plan);
  const [reportInfoSlot, setReportInfoSlot] = useState<HTMLElement | null>(null);
  const clearPlanAction = canClearPlan && (
    <IconButton size="small" aria-label={t('app.plan.clear')} title={t('app.plan.clear')} onClick={clearPlan}
      sx={{ color: 'text.secondary', flexShrink: 0, width: 40, height: 40, marginInlineEnd: isMobile ? 1 : 0 }}>
      <DeleteOutlinedIcon sx={{ fontSize: 20 }} />
    </IconButton>
  );
  const arrivalResult = selected?.stats.timingMode === 'arrive_by' && selected.stats.startTime && compareArrivalPlan !== plan
    ? selected : null;
  const showRouteOnMap = () => {
    setPreviewDismissed(false);
    setDetailedPlan(null);
    setOpenSection('plan');
    setPanelOpen(false);
  };
  const showSelectedStepOnMap = () => {
    const coords = selectedRange ? routeFC.features.flatMap(({ properties, geometry }) =>
      properties.stepIndex >= selectedRange[0] && properties.stepIndex <= selectedRange[1] ? geometry.coordinates : []) : [];
    if (coords.length < 2) {
      notify(t('route.stepMapUnavailable'), 'info');
      return;
    }
    setFollowing(false);
    setFitRequest({ coords, seq: ++fitSeq.current });
    if (isMobile) {
      setPreviewDismissed(false);
      setPanelOpen(false);
    }
  };
  const toggleRouteDetails = (index: number) => {
    setSelectedRange(null);
    if (detailedPlan === plan && index === selectedRoute) {
      setDetailedPlan(null);
    } else {
      setSelectedRoute(index);
      setDetailedPlan(plan);
    }
  };
  const planTitle = planTab === 'plan' ? t('app.plan.title')
    : plan?.error ? t('app.routes.noRouteTitle')
    : arrivalResult ? t('app.routes.arriveResultTitle')
    : t('app.routes.compare');
  const showSec = (key: string) =>
    !isMobile || (key === 'routes' ? mobileTab === 'plan' : mobileTab === key);
  const selectMobileTab = (v: string) => {
    setStatsFocus(null);
    if (panelOpen && v === mobileTab) { closePanel(); return; }
    setOpenSection(v);
    setPanelOpen(true);
  };
  const closePanel = () => {
    setLongestMap(current => current === 'pending' ? 'hidden' : current);
    setPanelOpen(false);
  };
  const shownStatsPoint = openSection === 'longest' && visibleResortTab === 'stats'
    && !globalView && !navRoute && !pinMode && !linkPinMode && !pickingPlacePin && !selectingApproachPin
    && (!isMobile || !panelOpen) ? statsFocus : null;
  const previewPlan = plan && plan.routes.length > 0 && !iconicMapPreview && !navRoute && !shownStatsPoint
    && !previewDismissed && (!isMobile || !panelOpen) ? plan : null;
  const planExplainsOutage = !navRoute && selected?.stats.operatingStatus?.applied === false
    && (previewPlan !== null || (planTab === 'routes' && (!isMobile || panelOpen)));
  const longestPreviewVisible = !!mapLongest && !selectingApproachPin && (!isMobile || !panelOpen);
  const longestExplainsOutage = longestSectionActive && currentLongest?.operatingStatus?.applied === false
    && (longestPreviewVisible || !isMobile || panelOpen);
  const shownSharedDestination = sharePrompt && sharePrompt.resortId === resortId && sharePrompt.nodeId === toNodeId
    && openSection === 'plan' && !plan && !globalView && !navRoute && !pinMode && !linkPinMode
    && !pickingPlacePin && !selectingApproachPin && (!isMobile || !panelOpen) ? sharePrompt : null;
  const sharedInspectionPoint = shownSharedDestination?.inspectionPoint;
  // The sheet carries a single title instead of the per-section accordion headers the desktop
  // column uses. Falls back to Plan so the header is never blank mid-transition.
  const sectionHeader = ({
    plan: { title: planTitle, icon: planTab === 'routes' ? <AltRouteIcon fontSize="small" /> : <SearchIcon fontSize="small" /> },
    longest: {
      title: visibleResortTab === 'stats' ? t('app.resort.resortStats')
        : visibleResortTab === 'longest' ? t(longestRuns?.length ? 'longest.resultsHeading' : 'longest.findHeading')
        : visibleResortTab === 'iconic' ? t(iconicScreen === 'detail' ? 'app.resort.iconicDetailsHeading'
          : iconicScreen === 'empty' ? 'app.resort.iconicEmpty' : 'app.resort.iconicCatalogHeading')
        : visibleResortTab === 'statusPilot' ? t('statusPilot.tab') : t('app.resort.explore'),
      icon: null,
    },
    closed: { title: t(wantsManagedStatus || closedKeys.length ? 'closed.overviewTitle' : 'closed.emptyTitle'), icon: <DoNotDisturbOnIcon fontSize="small" /> },
    prefs: { title: t('prefs.chooseFilters'), icon: <TuneIcon fontSize="small" /> },
  } as Record<string, { title: string; icon: ReactNode }>)[mobileTab]
    ?? { title: t('app.plan.title'), icon: <SearchIcon fontSize="small" /> };
  const editPlanDestination = () => {
    setOpenDestinationPicker(true);
    setOpenSection('plan');
  };
  const resortPlaces = places?.filter(place => place.resortId === resortId) ?? [];
  const hasSavedPlaces = resortPlaces.length > 0;
  const saveSelectedPoint = (point: OrderedPoint, label?: string | null) => {
    if (!point.nodeId || navRoute || globalView || effectiveGraph?.resortId !== resortId) return undefined;
    const anchor = savedPlaceAnchorForPoint(effectiveGraph, point.nodeId, point.anchor);
    if (!anchor) return undefined;
    const name = (label ?? point.label ?? nodeLabelFor(point.nodeId)).replace(/[\u2066-\u2069]/g, '').trim() || t('app.startPoint.pinned');
    return () => openSavedPlaces('create', { name, anchor });
  };
  const insertPicker = (target: InsertionTarget, label: string, end: 'start' | 'finish' | number) => (
    <PointPicker key={target} insertionLabel={label} label={label} end={end} points={points} valueNodeId={null}
      insertionHint={target === 'before-start' ? t('app.waypoints.prependHint')
        : target === 'after-destination' ? t('app.waypoints.extendHint') : undefined}
      pisteColors={pickerPisteColors} disabled={!!navRoute} hasSavedPlaces={hasSavedPlaces}
      onPickerOpened={beginPointPick}
      onPick={id => chooseDestination(target, id)} onUseLocation={() => pickLocationFor(target)}
      onPinMode={() => enterPinMode(target)} onSavedPlaces={() => openSavedPlaces(target)} pinActive={pinMode === target} />
  );
  const destinationPicker = <PointPicker
    label={t('app.plan.destination')} end="finish" points={points} valueNodeId={toNodeId} customLabel={toCustom}
    pisteColors={pickerPisteColors}
    onPick={id => chooseDestination('to', id)} onUseLocation={() => pickLocationFor('to')}
    onPinMode={() => enterPinMode('to')} onSavedPlaces={() => openSavedPlaces('to')} pinActive={pinMode === 'to'}
    onSavePoint={saveSelectedPoint(orderedPoints.at(-1)!, toLabel)}
    onPickerOpened={beginPointPick}
    disabled={!!navRoute} hasSavedPlaces={hasSavedPlaces}
    initialStage={openDestinationPicker ? 'choose' : undefined}
    onPickerClosed={openDestinationPicker ? () => setOpenDestinationPicker(false) : undefined}
    actions={(toNodeId || viaStops.length > 0) ? pointArrows(orderedPoints.length - 1, t('app.plan.destination')) : undefined}
  />;
  const startPicker = <PointPicker
    label={t('app.plan.startPoint')} end="start" points={points} valueNodeId={fromNodeId} customLabel={fromLabel}
    pisteColors={pickerPisteColors}
    onPick={id => chooseStartNode(id, null)} onUseLocation={() => pickLocationFor('from')}
    onPinMode={() => enterPinMode('from')} onSavedPlaces={() => openSavedPlaces('from')} pinActive={pinMode === 'from'}
    onSavePoint={saveSelectedPoint(orderedPoints[0], fromLabel)}
    onPickerOpened={beginPointPick}
    disabled={!!navRoute} hasSavedPlaces={hasSavedPlaces}
    actions={(fromNodeId || viaStops.length > 0) ? pointArrows(0, t('app.plan.startPoint')) : undefined}
  />;
  const selectResortTab = (tab: ResortTab) => {
    setStatsFocus(null);
    setFeaturedIconicId(undefined);
    setIconicScreen('catalog');
    if (tab !== 'iconic') setIconicSelection(null);
    if (tab === 'longest' && visibleResortTab !== 'longest') {
      // Entering from the task list is map-first; switching tabs on mobile stays in the sheet.
      setLongestMap(!isMobile || visibleResortTab === 'overview' ? 'pending' : 'hidden');
    }
    setResortTab(tab);
  };
  const showResortSwitcher = visibleResortTab !== 'overview' && (!isMobile || visibleResortTab !== 'statusPilot');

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
          <Box sx={{ flex: 1 }} />
          <ResortPicker resorts={index} selected={resortEntry} onSelect={selectResort} />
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
            liveStatus={openLiveStatusSettings ? { enabled: prefs.useLiveStatus } : undefined}
            menuId={overflowMenuId}
            anchor={overflowMenu?.source === 'appBar' || voiceMenuOpen ? overflowMenu.anchor : null}
            appBarMenuOpen={overflowMenu?.source === 'appBar'}
            onOpen={(anchor) => setOverflowMenu({ anchor, source: 'appBar' })}
            onClose={() => setOverflowMenu(null)}
            voiceGuidance={voiceGuidance}
            terrainTaps={{ enabled: prefs.inspectTerrain !== false,
              onToggle: () => setPrefs(p => ({ ...p, inspectTerrain: p.inspectTerrain === false })) }}
            onVoiceChange={onVoiceChange}
            onRetryVoice={(voicePath || nativePreview) && voiceStatus === 'retry' ? retryNavigationVoice : undefined}
            onOpenDialog={openMoreDialog}
          />
        </Toolbar>
      </AppBar>

      <div className="body">
        <PanelShell
          isMobile={isMobile}
          open={panelOpen}
          onClose={closePanel}
          onOpen={() => setPanelOpen(true)}
          title={sectionHeader.title}
          compactTitle={mobileTab === 'closed' || mobileTab === 'prefs' || (mobileTab === 'longest'
            && (visibleResortTab === 'longest' || (visibleResortTab === 'iconic' && iconicScreen === 'empty')))}
          icon={sectionHeader.icon}
          scrollKey={`${mobileTab}:${planTab}:${visibleResortTab}:${iconicScreen}`}
          headerLeading={mobileTab === 'longest' && (visibleResortTab === 'longest' || visibleResortTab === 'iconic' || visibleResortTab === 'stats') ? (
            <PanelBackButton label={t('app.resort.backToResort')} onClick={() => selectResortTab('overview')} />
          ) : undefined}
          headerAction={mobileTab === 'plan' ? clearPlanAction : mobileTab === 'longest' && visibleResortTab === 'statusPilot' ? (
            <Button size="small" color="inherit" sx={{ color: 'text.secondary', flexShrink: 0 }}
              onClick={() => selectResortTab('overview')}>
              {t('app.resort.backToResort')}
            </Button>
          ) : mobileTab === 'closed' ? <Box ref={setReportInfoSlot} sx={{ display: 'flex' }} /> : undefined}
        >
          {showSec('plan') && (
          <AccordionSection
            title={planTitle}
            headerAction={clearPlanAction}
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
              onChange={(_, v: 'plan' | 'routes') => { setOpenSection(v); setDetailedPlan(null); }}
              variant="fullWidth"
              sx={panelTabsSx}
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
            <Stack spacing={1}>
            {selected?.fixedDescentStart !== undefined && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {t('longest.editJunctions')}
              </Typography>
            )}
            <PlanRows key={resortId}>
            {fromNodeId && !startingOnLift && insertPicker('before-start', t('app.waypoints.prepend'), 'start')}
            {startPicker}
            {viaStops.map((stop, i) => (
              <Fragment key={stop.id}>
              {insertPicker(`before-${stop.id}`, t('app.waypoints.insertStop', { number: i + 1 }), i + 1)}
              <PointPicker
                label={t('app.waypoints.stop', { number: i + 1 })}
                end={i + 1}
                points={points}
                pisteColors={pickerPisteColors}
                valueNodeId={stop.nodeId}
                customLabel={stop.label ?? (stop.nodeId ? nodeLabelFor(stop.nodeId) : undefined)}
                onPick={(id) => chooseDestination(stop.id, id)}
                onUseLocation={() => pickLocationFor(stop.id)}
                onPinMode={() => enterPinMode(stop.id)}
                onSavedPlaces={() => openSavedPlaces(stop.id)}
                onSavePoint={saveSelectedPoint(stop)}
                onRemoveStop={() => {
                  startRequest.current++;
                  setViaStops(stops => stops.filter(existing => existing.id !== stop.id));
                  if (pinMode === stop.id || pinMode === `before-${stop.id}`) setPinMode(null);
                  invalidateItinerary();
                }}
                onPickerOpened={beginPointPick}
                hasSavedPlaces={hasSavedPlaces}
                pinActive={pinMode === stop.id}
                disabled={!!navRoute}
                actions={pointArrows(i + 1, t('app.waypoints.stop', { number: i + 1 }))}
              />
              </Fragment>
            ))}
            {insertPicker('before-destination', t('app.waypoints.insertStop', { number: viaStops.length + 1 }), viaStops.length + 1)}
            {destinationPicker}
            {toNodeId && insertPicker('after-destination', t('app.waypoints.extend'), 'finish')}
            <PlanRow label={t('app.plan.departure')} detail={timingMode === 'now' ? t('app.plan.now') : t('app.plan.arrivalSummary', { time: fmtClock(arriveTime) })}
              edit={{ label: t('picker.change') }}
              disabled={!!navRoute} opensDialog onClick={() => setTimingDialog('mode')} />
            </PlanRows>
            {startingOnLift && <Typography variant="caption" color="text.secondary">
              {t('app.waypoints.liftStartStaysFirst')}
            </Typography>}
            <PlanDialog open={timingDialog !== null && !navRoute} onClose={() => setTimingDialog(null)}
              id="plan-timing-title" title={t(timingDialog === 'arrival' ? 'app.plan.arriveBy' : 'app.plan.chooseTiming')}>
              <DialogContent dividers sx={{ px: 1.5, py: 1.25 }}>
                {timingDialog === 'arrival' ? <>
                  <Typography variant="caption" color="text.secondary">{t('app.plan.deviceTime')}</Typography>
                  <ArriveTimePicker value={draftArrival} onChange={setDraftArrival} />
                </> : (
                  <PlanRows>
                    <PlanRow label={t('app.plan.leaveNow')} pressed={timingMode === 'now'}
                      trailing={timingMode === 'now' ? t('app.routes.selected') : undefined} onClick={() => {
                      setTimingMode('now'); setTimingDialog(null);
                    }} />
                    <PlanRow label={t('app.plan.arriveBy')} pressed={timingMode === 'arrive_by'}
                      trailing={timingMode === 'arrive_by' ? t('app.routes.selected') : undefined} disabled={startingOnLift} onClick={() => {
                      setDraftArrival(arriveTime); setTimingDialog('arrival');
                    }} />
                  </PlanRows>
                )}
              </DialogContent>
              {timingDialog === 'arrival' && (
                <DialogActions>
                  <Button variant="contained" fullWidth disabled={startingOnLift || !draftArrival} onClick={() => {
                    setTimingMode('arrive_by'); setArriveTime(draftArrival); setTimingDialog(null);
                  }}>{t('app.plan.useArrival', { time: fmtClock(draftArrival) })}</Button>
                </DialogActions>
              )}
            </PlanDialog>

            {fromNodeId && toNodeId && (
              <Button
                variant="contained"
                size="large"
                fullWidth
                onClick={() => findRoute()}
                loading={searchPending !== null}
                loadingPosition="start"
                disabled={!graph || !!navRoute}
                sx={{ borderRadius: '9px' }}
              >
                {t(searchPending === null ? 'app.plan.find' : 'closed.checkingReport')}
              </Button>
            )}
            </Stack>
            {/* "Share my location" is not part of planning - it is a safety utility you want most
                when you are NOT filling this form - so it lives on the map FAB stack instead. */}
          </div>
          )}
          </Box>

          <Box role="tabpanel" id="plan-panel-routes" aria-labelledby="plan-tab-routes" hidden={planTab !== 'routes'}>
          {planTab === 'routes' && plan && (
            <>
              {plan.error && (
                <Stack spacing={1}>
                  <Alert severity="warning" variant="outlined">{tr(t, plan.error)}</Alert>
                  <PlanRows>
                    <PlanRow label={t('app.routes.reviewFilters')} detail={t('app.routes.filtersHint')} onClick={() => setOpenSection('prefs')} />
                    <PlanRow label={t('app.routes.checkClosures')} onClick={() => setOpenSection('closed')} />
                    <PlanRow label={t('app.routes.chooseAnotherDestination')} onClick={editPlanDestination} opensDialog />
                  </PlanRows>
                </Stack>
              )}

              {plan.routes.length > 0 && (
                arrivalResult ? (
                  <Stack spacing={0.875}>
                    <PlanFeature label={t('app.routes.departureNeeded')} title={t('preview.leave', { time: fmtClock(arrivalResult.stats.startTime) })}
                      hint={arrivalResult.stats.arriveTime && t('app.routes.estimatedArrival', { time: fmtClock(arrivalResult.stats.arriveTime) })} />
                    <PlanMetrics readings={[
                      [t('app.routes.distance'), fmtDistance(arrivalResult.stats.totalDistanceM)],
                      [t('app.routes.travelTime'), fmtDuration(arrivalResult.stats.totalDurationS)],
                      [t('app.routes.liftUse'), liftText(t, arrivalResult.stats)],
                    ]} />
                    <Button variant="contained" fullWidth onClick={() => { setCompareArrivalPlan(plan); setDetailedPlan(plan); }}
                      sx={{ borderRadius: '9px' }}>{t('app.routes.reviewSelected')}</Button>
                    <Box><Button size="small" onClick={() => setCompareArrivalPlan(plan)}>{t('app.routes.backToCompare')}</Button></Box>
                  </Stack>
                ) : (
                  <RouteComparison routes={plan.routes} selectedIndex={selectedRoute} showTitle={false} closingInfo={closingInfo}
                    points={fromLabel && toLabel ? { start: fromLabel, finish: toLabel, stops: viaStops.length } : undefined}
                    onEditPoints={() => setOpenSection('plan')}
                    expandedIndex={detailedPlan === plan ? selectedRoute : null}
                    onToggleDetails={toggleRouteDetails}
                    expandedDetails={detailedPlan === plan && (
                      <RouteOptions
                        routes={plan.routes}
                        detailOnly
                        inlineDetail
                        selectedIndex={selectedRoute}
                        onSelect={(i) => { setSelectedRoute(i); setSelectedRange(null); }}
                        selectedRange={selectedRange}
                        onStepClick={handleStepClick}
                        onShowStepOnMap={!navRoute ? showSelectedStepOnMap : undefined}
                        onMarkClosed={markClosed}
                        personalTerrain={{
                          avoided: avoidedKeys, closed: closedKeys, canAvoid: !navRoute, onAvoid: toggleAvoided,
                          onToggleClosure: (key, label) => closedKeys.includes(key) ? reopenClosure(key) : markClosed(key, label),
                        }}
                        onNavigate={!navRoute ? startNav : undefined}
                        closingInfo={closingInfo}
                      />
                    )}
                    onMap={showRouteOnMap} />
                ))}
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
            {visibleResortTab === 'overview' ? (
              <Box>
                {!isMobile && <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 800, mb: 0.75 }}>{t('app.resort.explore')}</Typography>}
                {openSection === 'longest' && (panelOpen || !isMobile) && (
                  <IconicRoutesPanel key={resortId} resortId={resortId} graph={routingGraph}
                    featured={{
                      preferredId: resortId === MADONNA_STATUS_RESORT ? 'spinale-direttissima' : undefined,
                      onView: route => {
                        selectResortTab('iconic');
                        setFeaturedIconicId(route.id);
                      },
                    }} />
                )}
                <PanelTaskList tasks={[
                  { id: 'longest', label: t('longest.find'), icon: <EmojiEventsIcon fontSize="small" />, onClick: () => selectResortTab('longest') },
                  { id: 'iconic', label: t('app.resort.iconicHeading'), icon: <StarIcon fontSize="small" />, onClick: () => selectResortTab('iconic') },
                  { id: 'stats', label: t('app.resort.resortStats'), icon: <BarChartIcon fontSize="small" />, onClick: () => selectResortTab('stats') },
                  ...(showStatusPilot ? [{ id: 'statusPilot', label: t('statusPilot.tab'), icon: <InfoOutlinedIcon fontSize="small" />,
                    onClick: () => selectResortTab('statusPilot') }] : []),
                ]} />
              </Box>
            ) : showResortSwitcher && (
              <Box sx={isMobile ? { position: 'sticky', top: '-10px', mt: '-10px', pt: '10px', zIndex: 1, bgcolor: 'background.paper', pb: 0.75, mb: 0.75 } : undefined}>
                {!isMobile && <Button size="small" onClick={() => selectResortTab('overview')} sx={{ mb: 0.5 }}>
                  {t('app.resort.explore')}
                </Button>}
                <Tabs
                  aria-label={t('app.resort.title')}
                  value={visibleResortTab}
                  onChange={(_, v: ResortTab) => selectResortTab(v)}
                  variant={showStatusPilot && !isMobile ? 'scrollable' : 'fullWidth'}
                  sx={isMobile ? [panelTabsSx, { mb: 0 }] : panelTabsSx}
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
                  {showStatusPilot && !isMobile && (
                    <Tab value="statusPilot" id="resort-tab-status-pilot" aria-controls="resort-panel-status-pilot"
                         label={t('statusPilot.tab')} />
                  )}
                </Tabs>
              </Box>
            )}

          <Box role="tabpanel" id="resort-panel-longest" aria-labelledby="resort-tab-longest" hidden={visibleResortTab !== 'longest'}>
          {visibleResortTab === 'longest' && (
          <LongestRunPanel
            runs={longestRuns}
            index={longestIdx}
            allowPoling={prefs.allowPoling}
            onAllowPolingChange={value => setPrefs(p => ({ ...p, allowPoling: value }))}
            mapUnavailable={!!status && 'detail' in status}
            onPrev={() => stepLongest(-1)}
            onNext={() => stepLongest(1)}
            onShowOnMap={showLongestOnMap}
          />
          )}
          </Box>

          <Box role="tabpanel" id="resort-panel-iconic" aria-labelledby="resort-tab-iconic" hidden={visibleResortTab !== 'iconic'}>
            {visibleResortTab === 'iconic' && (
              <IconicRoutesPanel key={resortId} resortId={resortId} graph={routingGraph} selectedId={iconicMapPreview?.route.id} initialRouteId={featuredIconicId}
                onBackToResort={isMobile ? undefined : () => selectResortTab('overview')}
                onScreenChange={setIconicScreen}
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
            <ResortStatsPanel graph={effectiveGraph} pointCount={points.length}
              onLocate={navRoute || globalView ? undefined : (point, end) => {
                setStatsFocus({ ...point, end });
                if (isMobile) setPanelOpen(false);
              }} />
          )}
          </Box>
          {showStatusPilot && (
            <Box role={isMobile ? undefined : 'tabpanel'} id="resort-panel-status-pilot" aria-labelledby={isMobile ? undefined : 'resort-tab-status-pilot'}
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
            resortName={resortEntry?.name}
            closable={closable}
            onClose={closeFromPicker}
            parts={closedParts}
            openedKeys={openedKeys} openedParts={openedParts} partlyOpened={partlyOpened}
            onRemoveOpened={keys => applyOpened(keys, false)}
            onReopen={reopenClosures}
            onReopenAll={undoAllMarks}
            onLocate={locateClosure}
            liveStatusRefresh={wantsManagedStatus ? { refresh: statusTrial.refresh, busy: statusTrial.busy } : undefined}
            localStatusTrial={statusTrial.enabled}
            reportedClosures={reportedClosures}
            liveStatusApplied={statusTrial.enabled && statusTrial.usableReport}
            waitingForLiveStatus={waitingForLiveStatus}
            infoSlot={isMobile ? reportInfoSlot : undefined}
            operatorReport={wantsManagedStatus && (
              <ErrorBoundary fallback={(retry) => (
                <Alert severity="warning" action={<Button color="inherit" size="small" onClick={retry}>{t('liveStatus.retryDisplay')}</Button>}>
                  {t('liveStatus.displayError')}
                </Alert>
              )}>
                {wantsListedStatus && listed ? <ListedStatusReport resort={listed} trial={listedTrial} />
                  : wantsSellaStatus ? <SellaStatusReport preview={sellaTrial.preview}
                  routingAvailable={sellaTrial.usableReport} reviewedItems={sellaTrial.assessment.reviewedItems}
                  heldItems={sellaTrial.assessment.heldItems} />
                  : <MadonnaStatusPilot preview={madonnaTrial.preview} trial={madonnaTrial} />}
              </ErrorBoundary>
            )}
          />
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
            titleInShell={isMobile}
            onLiveStatusSettings={openLiveStatusSettings}
            avoidedTerrain={{
              items: avoidedKeys.map(key => ({ key, label: closable.find(item => item.key === key)?.label
                ?? tr(t, closureLabel(key)) })),
              onRemove: toggleAvoided, canRemove: !navRoute,
            }}
            renderSpeeds={openByDefault => <MeasuredSpeedsPanel measured={measured} estimatedByColor={estimatedByColor}
              minSamples={MIN_SAMPLES} onApply={applyMeasured} onReset={resetMeasured} openByDefault={openByDefault}
              standalone appliedColors={prefs.useMeasuredSpeeds
                ? (['green', 'blue', 'red', 'black'] as const).filter(color => prefs.speeds.skiSpeedByColor[color] != null) : []}
              canReset={!navRoute && !androidState?.active && !androidState?.starting} />}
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
            zoom={deepLinkActive && deepLink.zoom != null ? deepLink.zoom : deepLinkActive ? 12 : OPENING_MIN_ZOOM}
            opening={opening}
            geo={effectiveGeo}
            routeFC={iconicMapPreview ? EMPTY_ROUTE_FEATURES : routeFC}
            selectedRange={selectedRange}
            from={mapFocusGeometry || iconicMapPreview ? null : pointFor(fromNodeId)}
            to={mapFocusGeometry || iconicMapPreview || sharedInspectionPoint ? null : pointFor(toNodeId)}
            waypoints={mapFocusGeometry || iconicMapPreview ? undefined : viaMarkers}
            iconicWaypoints={iconicMarkers}
            linkFrom={linkEndPos(linkFrom)}
            linkTo={linkEndPos(linkTo)}
            focusGeometry={iconicMapPreview ? null : mapFocusGeometry}
            closedGeometry={closedGeometry}
            openedGeometry={openedGeometry}
            avoidedLabels={avoidedLabels}
            terrainSelection={visibleTerrain && inspectedTerrain ? {
              point: visibleTerrain.point, kind: inspectedTerrain.edge.kind,
              lines: inspectedTerrain.line.map(edge => edge.geometry.map(point => [point.lon, point.lat])),
              branches: inspectedTerrain.edges.filter(edge => !inspectedTerrain.line.includes(edge))
                .map(edge => edge.geometry.map(point => [point.lon, point.lat])),
            } : undefined}
            onInspectTerrain={canInspectTerrain ? inspectTerrain : undefined}
            onInspectionZoomOut={visibleTerrain ? dismissTerrain : undefined}
            fitRequest={fitRequest}
            inspectionPoint={sharedInspectionPoint ?? shownStatsPoint}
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
            satelliteAllowed={appConfig.satellite}
            onSelectResort={selectResort}
            globalView={globalView}
            onEnterGlobalView={handleEnterGlobalView}
            resortFrameSeq={resortFrameSeq}
            allowOffPiste={prefs.allowOffPiste}
          />
          {visibleTerrain && (
            <TerrainInspector candidates={visibleTerrain.candidates} selected={inspectedTerrain}
              onSelect={key => setTerrainTap(current => current ? { ...current, key } : null)} onDismiss={dismissTerrain}
              avoided={!!inspectedTerrain && avoidedKeys.includes(inspectedTerrain.key)}
              manualClosed={!!inspectedTerrain && closedKeys.includes(inspectedTerrain.key)} reported={inspectedReport}
              part={inspectedPart && { closed: partClosed, lengthM: inspectedPart.lengthM, onToggle: togglePart }}
              opening={inspectedOpen && { tappedShut: inspectedOpen.tappedShut, tappedOpen: inspectedOpen.tappedOpen,
                wholeOpen: inspectedOpen.whole.open, partOpen: inspectedOpen.part?.open, onToggle: toggleOpened }}
              reason={inspectedReason} retrievedAt={inspectedRetrieval} timeZone={getResort(resortId)?.timezone}
              onAvoid={() => { if (inspectedTerrain) toggleAvoided(inspectedTerrain.key); }}
              onCloseToday={() => {
                if (!inspectedTerrain) return;
                if (closedKeys.includes(inspectedTerrain.key)) reopenClosure(inspectedTerrain.key);
                else markClosed(inspectedTerrain.key);
              }}
              onReport={() => {
                if (!inspectedTerrain) return;
                const { edge } = inspectedTerrain;
                setReportSubject({
                  terrain: `${edge.kind === 'lift' ? 'Lift' : 'Piste'} ${terrainName(edge) ?? 'without a name'}`, point: visibleTerrain.point,
                });
              }} mobile={isMobile} dir={dir} />
          )}
          {waitingPlace && (
            <SharedPlaceWaitingCard key={openedLink} dir={dir}
              name={sharedName(waitingPlace.toName) ?? t('app.sharePrompt.unnamed')}
              resort={waitingPlace.resortId !== resortId ? getResort(waitingPlace.resortId ?? '')?.name : undefined}
              onSave={waitingPlace.toLat != null && places && getResort(waitingPlace.resortId ?? '') ? () => saveWaitingPlace(waitingPlace) : undefined}
              onOpen={exitNav} onDone={closeWaitingPlace} />
          )}
          {shownSharedDestination && (
            <SharedDestinationCard
              name={shownSharedDestination.name ?? t('app.sharePrompt.unnamed')} dir={dir} isMobile={isMobile}
              onShowOnMap={() => {
                setFollowing(false);
                setSharePrompt({ ...shownSharedDestination, inspectionPoint: { ...shownSharedDestination.point } });
              }}
              onDismiss={() => setSharePrompt(null)} onNavigate={() => navigateToShared(shownSharedDestination.nodeId)}
              androidApp={OFFERS_ANDROID_APP && appConfig.androidApp ? { url: PLAY_STORE_URL, watch: appConfig.watchApp } : undefined}
            />
          )}
          {status && !navRoute && !resumeOffer && !pinMode && !linkPinMode && !pickingPlacePin && !selectingApproachPin && (
            <Paper variant="outlined" dir={dir} sx={{
              position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 6,
              ...('detail' in status
                ? { bottom: isMobile ? 'calc(66px + env(safe-area-inset-bottom, 0px))' : 16, width: 'min(380px, calc(100% - 20px))' }
                : { top: 12, width: 'min(410px, calc(100% - 112px))' }),
              p: 1.375, borderRadius: '15px', boxShadow: 4,
            }}>
              {'detail' in status ? (
                <>
                  <Typography variant="subtitle2" role="alert">{t('app.status.loadFailedTitle')}</Typography>
                  <Typography variant="body2" color="text.secondary">{t('app.status.loadFailedHelp')}</Typography>
                  <Button variant="contained" fullWidth sx={{ mt: 1 }} onClick={() => {
                    if (status.kind === 'errorResorts') {
                      setIndexStatus({ kind: 'loadingResorts' }); setIndexRetry(value => value + 1);
                    } else {
                      setMapRetry(value => value + 1);
                    }
                  }}>{t('app.status.retry')}</Button>
                </>
              ) : <Stack direction="row" spacing={1} role="status" sx={{ alignItems: 'center' }}>
                <CircularProgress size={16} aria-hidden />
                <Typography variant="body2">{t(`app.status.${status.kind}`)}</Typography>
              </Stack>}
            </Paper>
          )}
          {offline && !offlineDismissed && !status && !statusNotice && !navRoute && !resumeOffer && !pinMode && !linkPinMode
            && !pickingPlacePin && !selectingApproachPin && (
            <Paper variant="outlined" dir={dir}
              sx={{ position: 'absolute', bottom: isMobile ? 'calc(66px + env(safe-area-inset-bottom, 0px))' : 16,
                insetInline: 0, mx: 'auto', width: 'min(380px, calc(100% - 20px))', zIndex: 6, borderRadius: '15px', p: 1.375, boxShadow: 4 }}>
              <Alert severity="warning" sx={{ py: 0.5 }}>
                <Typography variant="subtitle2">{t('app.status.offlineTitle')}</Typography>
                <Typography variant="body2">{t('app.status.offlineHelp')}</Typography>
              </Alert>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 0.5 }}>
                <Button size="small" onClick={() => setOfflineDismissed(true)}>{t('common.dismiss')}</Button>
              </Box>
            </Paper>
          )}
          {shownStatsPoint && (
            <Paper variant="outlined" dir={dir} sx={{
              position: 'absolute', insetInline: 0, mx: 'auto', bottom: isMobile ? 'calc(66px + env(safe-area-inset-bottom, 0px))' : 16,
              width: 'fit-content', maxWidth: 'calc(100% - 108px)', zIndex: 6, px: 1.25, py: 0.75, borderRadius: 3, boxShadow: 4,
            }}>
              <Typography variant="subtitle2" role="status">
                {t(`app.resort.${shownStatsPoint.end}`)} · {t('units.m', { value: Math.round(shownStatsPoint.meters) })}
              </Typography>
              {shownStatsPoint.name && <Typography variant="body2"><bdi>{shownStatsPoint.name}</bdi></Typography>}
              {shownStatsPoint.offPiste && <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>{t('app.resort.offPiste')}</Typography>}
              <Button size="small" onClick={() => {
                setStatsFocus(null);
                setPanelOpen(true);
              }}>{t('app.resort.backToStats')}</Button>
            </Paper>
          )}
          {/* Peripheral, unmissable marker that the position on screen is not real. */}
          {previewMode && <div className="preview-frame" aria-hidden="true" />}
          {globalView && !globalViewHintDismissed && !status && !navRoute && !pinMode && !linkPinMode
            && !pickingPlacePin && !selectingApproachPin && !resumeOffer && (
            <MapHint testId="global-view-hint" dir={dir} text={t('app.globalHint')} onDismiss={() => setGlobalViewHintDismissed(true)} />
          )}
          {!tapHintSeen && canInspectTerrain && !visibleTerrain && !plan && !status && !statusNotice && !popup && (!isMobile || !panelOpen) && (
            <MapHint testId="tap-hint" dir={dir} text={t('terrain.tapForDetails')} onDismiss={finishTapHint} />
          )}
          {statusNotice && (
            <LiveStatusNotice key={`${resortId}:${statusNotice.key}`} notice={statusNotice}
              severity={liveStatusOutage || !statusTrial.usableReport ? 'warning' : 'info'}
              visible={!planExplainsOutage && !longestExplainsOutage && !globalView && !pinMode && !linkPinMode && !pickingPlacePin && !selectingApproachPin && !resumeOffer}
              navigating={!!navRoute} preview={previewMode} dir={dir} busy={statusTrial.busy} onRefresh={statusTrial.refresh} />
          )}
          {pinMode && <Paper variant="outlined" dir={dir} sx={{
            position: 'absolute', insetInline: 0, mx: 'auto', zIndex: 7,
            ...(pinMiss ? { bottom: isMobile ? 'calc(66px + env(safe-area-inset-bottom, 0px))' : 16, width: 'min(380px, calc(100% - 20px))' }
              : { top: 12, width: 'max-content', maxWidth: 'calc(100% - 112px)' }),
            p: 1, borderRadius: '15px',
            bgcolor: 'background.paper', textAlign: 'center', boxShadow: 4,
          }}>
            {pinMiss ? <Alert severity="warning" sx={{ py: 0.5, textAlign: 'start' }}>
              <Typography variant="subtitle2">{t('app.pinRecovery.title')}</Typography>
              <Typography variant="caption">{t('app.pinRecovery.hint')}</Typography>
            </Alert> : <Box role="status">
              <Typography variant="subtitle2">{t('app.pinRecovery.pickTitle')}</Typography>
              <Typography variant="caption" color="text.secondary">{t('app.pinHintPoint', { which: isStartTarget(pinMode) ? t('app.plan.startPoint')
                : pinMode === 'to' || pinMode === 'after-destination' ? t('app.plan.destination')
                  : t('app.waypoints.stop', { number: pinMode === 'before-destination' ? viaStops.length + 1
                    : viaStops.findIndex(stop => stop.id === pinMode || `before-${stop.id}` === pinMode) + 1 }) })}</Typography>
            </Box>}
            <Box sx={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 0.5 }}>
              {pinMiss && <Button size="small" onClick={() => setPinMiss(false)}>{t('app.pinRecovery.again')}</Button>}
              <Button size="small" color="inherit" onClick={cancelRoutePin}>{t('common.cancel')}</Button>
            </Box>
          </Paper>}
          {linkPinMode && <UtilityMapPickHint dir={dir} onCancel={cancelLinkPin}
            hint={t('app.pinHintLink', { which: linkPinMode === 'from' ? t('app.link.fromWord') : t('app.link.toWord') })} />}
          {pickingPlacePin && (
            <UtilityMapPickHint dir={dir} onCancel={finishPlacePin} hint={t('savedPlaces.pinHint')} />
          )}
          {selectingApproachPin && (
            <UtilityMapPickHint dir={dir} onCancel={returnFromApproachPin} hint={t('app.approach.pinHint')} />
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
            ref={mapActionColumn}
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
                sx={[mapControlButtonSx, locateActive && following && {
                  bgcolor: 'primary.main', color: 'primary.contrastText', borderColor: 'primary.main',
                  '&:hover': { bgcolor: 'primary.dark' },
                  '&.Mui-focusVisible': { outlineColor: 'primary.contrastText' },
                }]}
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
                aria-haspopup="dialog" aria-expanded={shareOpen} aria-controls={shareOpen ? sharePopoverId : undefined}
                onClick={() => setShareOpen(true)}
                sx={mapControlButtonSx}
              >
                <IosShareIcon />
              </Fab>
            </Tooltip>
            <SharePointPopover id={sharePopoverId} open={shareOpen} anchorEl={() => mapActionColumn.current}
              dir={dir} destination={toLabel} onClose={() => setShareOpen(false)} onShareLocation={shareMyLocation}
              onShareDestination={toNodeId ? () => {
                  const coord = pointFor(toNodeId);
                  if (coord) sharePlace(coord, toLabel ?? t('app.share.thisSpot'));
                  else { setShareOpen(false); notify(t('app.notice.shareNoDest'), 'warning'); }
                } : undefined}
              places={places?.filter(place => place.resortId === resortId)}
              onSharePlace={id => {
                const place = places?.find(item => item.id === id);
                if (place) sharePlace(place.point, place.name);
              }}
            />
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
                legKind={navData?.legKind}
                arrived={navArrived}
                destinationLabel={navDestinationLabel}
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
                rerouting={rerouting}
                onReroute={() => setRerouteRequest(navRoute)}
                routeWarning={navRestrictionNotice}
                closing={closingNotice}
                onReviewRoute={() => setReviewedNavRoute(navRoute)}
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
            <IconicLandmarksPreview route={iconicMapPreview.route} catalogName={iconicMapPreview.name} dir={dir}
              onDetails={() => setPanelOpen(true)} onDismiss={() => setIconicSelection(null)} onSki={() => {
                const { route } = iconicMapPreview;
                if (!route.routing) return;
                setApproachPin(null);
                setLongestApproach(null);
                setIconicStart({ route, entry: route.loop ? null : route.routing.entryNodes[0] });
              }} />
          )}
          {previewPlan && (
            <div dir={dir}>
              <RoutePreview
                routes={previewPlan.routes}
                closingInfo={closingInfo}
                selectedIndex={selectedRoute}
                onSelect={(i) => { setSelectedRoute(i); setSelectedRange(null); }}
                onStart={startNav}
                onDetails={() => { setCompareArrivalPlan(previewPlan); setDetailedPlan(previewPlan); setOpenSection('routes'); setPanelOpen(true); }}
                onDismiss={() => setPreviewDismissed(true)}
                bottom={isMobile ? 'calc(64px + env(safe-area-inset-bottom, 0px))' : 16}
              />
            </div>
          )}
          {longestRuns && longestPreviewVisible && (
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
                  setLongestMap('hidden');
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
            sx={{
              px: 0.5, gap: 0.25,
              '& .MuiBottomNavigationAction-root': { minWidth: 0, borderRadius: 2, my: 0.5 },
              '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': {
                fontSize: '0.75rem', fontWeight: 650,
              },
            }}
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

      {popup && (typeof popup === 'object' && 'assumedOpenResortId' in popup ? (
        <Snackbar
          key={popup.assumedOpenResortId}
          open={!shownSharedDestination && !waitingPlace && !status && !offline && !pinMode && !linkPinMode && !pickingPlacePin && !selectingApproachPin}
          autoHideDuration={15000}
          onClose={(_, reason) => { if (reason !== 'clickaway') setPopup(null); }}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          sx={isMobile && !navRoute ? { bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))' } : mapCenteredSx(isMobile)}
        >
          <Box>
            <ResortClosureNotice dir={dir} officialUrl={getResort(popup.assumedOpenResortId)?.infoUrl}
              onDismiss={() => setPopup(current => current === popup ? null : current)}
              onOpenClosed={navRoute ? undefined : () => {
                setOpenSection('closed'); setPanelOpen(true); setPopup(null);
              }} />
          </Box>
        </Snackbar>
      ) : (
        <Snackbar
          open
          autoHideDuration={7000}
          onClose={(_, reason) => { if (reason !== 'clickaway') setPopup(null); }}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          sx={{ ...mapCenteredSx(isMobile), ...(waitingPlace && { '&&': { bottom: 'calc(212px + env(safe-area-inset-bottom, 0px))' } }) }}
        >
          <Alert
            onClose={() => setPopup(null)}
            severity={typeof popup === 'string' ? 'info' : popup.severity}
            sx={{
              borderRadius: '15px', boxShadow: 4, whiteSpace: 'pre-line',
              maxWidth: 'min(380px, calc(100vw - 24px))',
            }}
          >
            {typeof popup === 'string' ? popup : popup.text}
          </Alert>
        </Snackbar>
      ))}

      <LateStartDialog closing={navRoute ? null : lateStart} info={closingInfo} centerOnMap={!isMobile}
        onClose={() => setLateStart(null)} onNavigate={() => beginNav(true)} />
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
          <DialogTitle id="resume-navigation-title">
            {t(requiresResumeReport && !resumeReportReady && resumeMapReady && !waitingForLiveStatus
              ? 'app.resume.needsStatusTitle' : 'app.resume.title')}
          </DialogTitle>
          <DialogContent>
            <Typography id="resume-navigation-description" variant="body2" sx={{ mb: 1.5 }}>
              {t('app.resume.description', { resort: bidiName(resortEntry?.name ?? getResort(resumeOffer.resortId)?.name) })}
            </Typography>
            <PlanFeature label={t('app.resume.previousRoute')}
              title={<><bdi>{resumeOffer.from.label ?? t('app.startPoint.pinned')}</bdi> {dir === 'rtl' ? '\u2190' : '\u2192'} <bdi>{resumeOffer.to.label ?? t('app.startPoint.pinned')}</bdi></>}
              hint={resumeOffer.stops.length > 0 ? t('app.resume.remaining', { count: resumeOffer.stops.length - resumeOffer.passed }) : undefined} />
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
      <PlanDialog open={!!navRoute && reviewedNavRoute === navRoute && !!navRestrictionNotice}
        onClose={() => setReviewedNavRoute(null)} id="nav-review-route-title"
        title={t('app.routes.detailsTitle')} centerOnMap={!isMobile}>
        <DialogContent dividers>
          {navRestrictionNotice && <Alert severity="warning" sx={{ mb: 1 }}>{tr(t, navRestrictionNotice)}</Alert>}
          <Box component="ol" sx={{ m: 0, paddingInlineStart: 3 }}>
            {navRoute?.steps.filter(step => step.toLeg >= firstRemainingLeg).map(step => (
              <Typography component="li" variant="body2" key={step.fromLeg} sx={{ py: 0.5 }}>{tr(t, step.label)}</Typography>
            ))}
          </Box>
        </DialogContent>
      </PlanDialog>
      <PlanDialog open={!!iconicStart && !selectingApproachPin} onClose={() => {
        startRequest.current++; setApproachPin(null); setIconicStart(null);
      }}
        id="iconic-start-title" centerOnMap={!isMobile} compact
        title={t(iconicStart?.route.loop === false ? 'app.resort.iconicDescentStart' : 'app.resort.iconicJoinCircuit')}>
        <DialogContent sx={{ px: 1.625, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
          {iconicStart && <>
            {iconicStart.route.loop ? (
              <Box component="dl" sx={{ m: 0, mb: 1, py: 0.75, px: 1.25, border: 1, borderColor: 'divider', borderRadius: '8px' }}>
                <Typography component="dt" variant="caption" color="text.secondary">{t('app.resort.iconicDirectionLabel')}</Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 700 }}>
                  {t(`app.resort.iconicDirection.${iconicStart.route.direction}`)}
                </Typography>
              </Box>
            ) : (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {t('app.resort.iconicDescentHint')}
              </Typography>
            )}
            {approachChoices('iconic', !!iconicStart.locating, planIconicFromLocation, iconicStart.route.loop ? {
              locationLabel: iconicStart.entry ? t('picker.myLocation') : t('app.resort.iconicNearestEntry'),
              locationDetail: iconicStart.entry ? t('app.approach.gpsChoiceHint') : t('app.resort.iconicNearestFromLocation'),
              between: <>
                <PlanRow compact label={t('app.resort.iconicEntry')} disabled={!effectiveGraph || iconicStart.locating}
                  detail={iconicStart.entry
                    ? <bdi>{iconicStart.route.waypoints.find(p => p.nodeId === iconicStart.entry)?.name}</bdi> : undefined}
                  disclosure={{ expanded: !!iconicStart.showEntries, controls: 'iconic-marked-entries' }}
                  trailing={iconicStart.showEntries ? <ExpandLessIcon fontSize="small" color="action" /> : <ExpandMoreIcon fontSize="small" color="action" />}
                  onClick={() => setIconicStart({ ...iconicStart, showEntries: !iconicStart.showEntries })} />
                <Box id="iconic-marked-entries" hidden={!iconicStart.showEntries} sx={{ pl: 1.25 }}>
                  {iconicStart.showEntries && [
                    { id: null, label: t('app.resort.iconicNearestEntry') },
                    ...(iconicStart.route.routing?.entryNodes ?? []).map(id => ({
                      id, label: <bdi>{iconicStart.route.waypoints.find(p => p.nodeId === id)?.name ?? nodeLabelFor(id)}</bdi>,
                    })),
                  ].map(({ id, label }) => (
                    <PlanRow compact key={id ?? 'nearest'} label={label} pressed={iconicStart.entry === id} trailing={false}
                      disabled={iconicStart.locating} onClick={() => {
                        setApproachPin(null);
                        setIconicStart({ ...iconicStart, entry: id, error: undefined, showEntries: false });
                      }} />
                  ))}
                </Box>
              </>,
            } : undefined)}
            {iconicStart.route.loop && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {t('app.resort.iconicLoopReturn')}
              </Typography>
            )}
            {iconicStart.error && <Alert severity="warning" sx={{ mt: 1 }}>{t(iconicStart.error)}</Alert>}
            {(!iconicStart.route.loop || iconicStart.entry) && <Button fullWidth variant="contained"
              disabled={!effectiveGraph || !iconicStart.entry || iconicStart.locating}
              sx={{ mt: 1, minHeight: 38, borderRadius: '9px', fontSize: '0.75rem', fontWeight: 730 }} onClick={() => {
                setApproachPin(null);
                if (iconicStart.entry && effectiveGraph) planSelectedCircuit(iconicStart, effectiveGraph, iconicStart.entry);
              }}>{t(iconicStart.route.loop ? 'app.resort.iconicLoopOnly' : 'app.resort.iconicDescentOnly')}</Button>}
          </>}
        </DialogContent>
      </PlanDialog>
      <PlanDialog
        open={!!longestApproach && !!currentLongest && !selectingApproachPin}
        onClose={() => { startRequest.current++; setApproachPin(null); setLongestApproach(null); }}
        id="longest-approach-title" title={t('app.approach.title')} centerOnMap={!isMobile} compact
      >
        <DialogContent sx={{ px: 1.625, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
          {approachChoices('longest', longestApproach === 'locating', guideToDescent)}
          {longestApproach && longestApproach !== 'offer' && longestApproach !== 'locating' && (
            <Alert severity="warning" sx={{ mt: 1 }}>{t(`app.approach.${longestApproach}`)}</Alert>
          )}
          <Button fullWidth variant="contained" disabled={!effectiveGraph || longestApproach === 'locating'}
            sx={{ mt: 1, minHeight: 38, borderRadius: '9px', fontSize: '0.75rem', fontWeight: 730 }} onClick={() => {
            setApproachPin(null);
            if (effectiveGraph && currentLongest) planSelectedDescent(currentLongest, effectiveGraph, currentLongest.startNodeId);
          }}>{t('longest.descentOnly')}</Button>
        </DialogContent>
      </PlanDialog>
      <PlanDialog open={startChoices.length > 0} onClose={() => setStartChoices([])}
        id="route-start-choice" title={t('app.pinRecovery.chooseExact')}>
        <DialogContent dividers sx={{ px: 1.5, py: 1.25 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>{t('app.pinRecovery.chooseHint')}</Typography>
          {startChoices.some(({ edge }) => edge.kind === 'lift') && (
            <Typography variant="body2" sx={{ mb: 1.5 }}>{t('app.startPoint.confirmLift')}</Typography>
          )}
          <PlanRows>{startChoices.map(candidate => (
            <PlanRow key={candidate.edge.id} label={<bdi>{startCandidateLabel(candidate)}</bdi>}
              detail={candidate.edge.kind === 'lift' ? t(`liftType.${candidate.edge.liftType ?? 'unknown'}`)
                : candidate.edge.color && t(`color.${candidate.edge.color}`)}
              onClick={() => chooseEdgePoint(candidate, choiceTarget)} />
          ))}</PlanRows>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setStartChoices([]); enterPinMode(choiceTarget); }}>{t('app.pinRecovery.backToMap')}</Button>
          <Button onClick={() => setStartChoices([])}>{t('common.cancel')}</Button>
        </DialogActions>
      </PlanDialog>
      <CustomLinkPanel
            open={linksOpen} onClose={() => closeMoreDialog('links', () => setLinksOpen(false))}
            back={moreBack('links', () => setLinksOpen(false))} centerOnMap={!isMobile} dir={dir}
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
            tryAdd={addCustomLink}
            onDelete={deleteCustomLinks}
            onLocate={(g) => { setFocusGeometry(g); closeMoreDialog('links', () => setLinksOpen(false)); }}
            onClear={clearCustomLinks}
      />

      {LIVE_STATUS_AVAILABLE && (
        <LiveStatusSettingsDialog open={liveStatusSettingsOpen} useLiveStatus={prefs.useLiveStatus}
          supported={reportingResorts} unsupported={RESORTS.filter(resort => !reportingResorts.includes(resort))}
          onClose={() => closeMoreDialog('liveStatus', () => setLiveStatusSettingsOpen(false))}
          back={moreBack('liveStatus', () => setLiveStatusSettingsOpen(false))}
          onChange={useLiveStatus => setPrefs(p => ({ ...p, useLiveStatus }))} />
      )}
      <AboutDialog open={aboutOpen} onClose={() => closeMoreDialog('about', () => setAboutOpen(false))}
        back={moreBack('about', () => setAboutOpen(false))} dir={dir} centerOnMap={!isMobile}
        version={isAndroidApp ? { platform: 'android', info: androidVersion } : { platform: 'web', value: import.meta.env.VITE_WEB_VERSION }} />
      {reportSubject && <ReportProblemDialog onClose={() => closeMoreDialog('report', () => setReportSubject(null))}
        back={moreBack('report', () => setReportSubject(null))} dir={dir} centerOnMap={!isMobile}
        details={reportDetails(reportSubject, resortEntry?.name,
          isAndroidApp ? androidVersion ? `${androidVersion.name} (${androidVersion.code})` : '' : import.meta.env.VITE_WEB_VERSION ?? 'dev',
          isAndroidApp ? androidVersion?.system ?? 'Android' : browserLabel(navigator.userAgent))} />}
      {savedDataOpen && <SavedDataDialog onClose={() => closeMoreDialog('backup', () => setSavedDataOpen(false))}
        back={moreBack('backup', () => setSavedDataOpen(false))} centerOnMap={!isMobile}
        canChange={!navRoute && !androidState?.active && !androidState?.starting} />}
      {placesMode && places && <SavedPlacesDialog key={placesMode} open={!pickingPlacePin} centerOnMap={!isMobile}
        points={graph?.resortId === resortId ? points : []}
        places={resortPlaces}
        full={places.length >= MAX_SAVED_PLACES}
        canAdd={!navRoute && !globalView && effectiveGraph?.resortId === resortId}
        pin={placePin}
        onClose={() => closeMoreDialog('places', closePlaces)}
        back={placesMode === 'manage' ? moreBack('places', closePlaces) : undefined}
        onResetPin={() => setPlacePin(null)}
        fixedPlace={placesMode === 'create' ? placeToSave ?? undefined : undefined}
        onPick={placesMode === 'manage' || placesMode === 'create' ? undefined : useSavedPlace}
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
