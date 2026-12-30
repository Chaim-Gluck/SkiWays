import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../i18n/language-context';
import maplibregl, { type StyleSpecification, type FilterSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import rtlTextPluginUrl from '@mapbox/mapbox-gl-rtl-text/mapbox-gl-rtl-text.min.js?url';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import LayersIcon from '@mui/icons-material/Layers';
import CloseIcon from '@mui/icons-material/Close';
import CheckIcon from '@mui/icons-material/Check';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import TerrainIcon from '@mui/icons-material/Terrain';
import SatelliteAltIcon from '@mui/icons-material/SatelliteAlt';
import { Legend } from './Legend';
import { mapControlButtonSx } from './panelStyles';
import { TERRAIN_MIN_ZOOM, TERRAIN_TAP_ZOOM, terrainHits, TERRAIN_TAP_RADIUS, type TerrainTap, type TerrainHit } from '../utils/terrainInspection';
import { joinLines } from '../utils/joinLines';
import type { ClosedLine } from '../routing/closures';
import { routeDirectionLines } from '../utils/routeDirection';
import { openingView } from '../utils/openingView';
import {
  CLOSED_EDGE_WIDTH, CLOSED_FILL_WIDTH, CLOSURE_BADGE, LIFT_WIDTH, MAP_INK, MARKED_PISTE_FILTER, PISTE_INK, PISTE_WIDTH,
  ROUTE_CASING_WIDTH, ROUTE_CHEVRON_SPACING, SATELLITE_PISTE_CASING_WIDTH,
} from './mapInk';
import { pinEl, pinOffset, LINK_PIN_SCALE } from './pinGlyphs';
import type { GeoFeatureCollection, ResortIndexEntry } from '../data/resortData';
import type { LivePosition } from '../hooks/useLiveLocation';
import { resortFlagCode, flagImageData } from '../utils/flags';

const BASE_STYLE: StyleSpecification = {
  version: 8,
  // fonts.openmaptiles.org stopped serving glyphs: it now answers every {fontstack}/{range}.pbf
  // with an HTML landing page under a 200, so MapLibre parsed HTML as protobuf and logged
  // "Unable to load glyph range … Error: Unimplemented type: 4" once per codepoint, then drew each
  // label with its local fallback instead of the real font. OpenFreeMap serves the same Noto stacks
  // as real application/x-protobuf, including the Hebrew range (1280-1535) the RTL locale needs.
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    topo: {
      type: 'raster',
      tiles: [
        'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://b.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://c.tile.opentopomap.org/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      maxzoom: 17,
      attribution: 'Map data: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, SRTM | Map style: © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC-BY-SA</a>)',
    },
    satellite: {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
    dem: {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 15,
      attribution: 'Elevation: Terrain Tiles (AWS Open Data)',
    },
  },
  layers: [
    // A flat fill under everything, so the moment before Liberty's style arrives reads as "map
    // loading" rather than as a white page. Liberty draws its own background over this.
    { id: 'base-void', type: 'background', paint: { 'background-color': '#eef1f5' } },
    { id: 'base-topo', type: 'raster', source: 'topo', layout: { visibility: 'none' } },
    { id: 'base-satellite', type: 'raster', source: 'satellite', layout: { visibility: 'none' } },
    { id: 'hillshade', type: 'hillshade', source: 'dem', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35 } },
  ],
};

export type BaseMap = 'standard' | 'topo' | 'satellite';
const BASE_CHOICES = [
  ['standard', MapOutlinedIcon],
  ['topo', TerrainIcon],
  ['satellite', SatelliteAltIcon],
] as const;

/**
 * The "standard" base is OpenFreeMap "Liberty", a VECTOR style.
 *
 * It replaced `tile.openstreetmap.org`, whose usage policy is about server capacity rather than
 * rights: the data is free, but the tile servers are donation-funded, best-effort, withdrawable
 * without notice, and - the part that actually decided it - forbid offline use outright, which the
 * offline-pwa work needs. OpenFreeMap needs no API key, publishes no usage limit, and was already a
 * dependency (it serves our `glyphs` above), so this adds no new host.
 *
 * Measured over one 1200x800 viewport at z14: 197 KB against the raster's 617 KB, and because the
 * vector tiles stop at z14 and everything beyond re-renders client-side, zooming in to inspect a
 * junction costs NOTHING where raster needed a fresh set per zoom level.
 *
 * It is spliced into the live style rather than swapped in with `setStyle`. `setStyle` would tear
 * down every source and layer we add on load - including the images registered with `addImage` for
 * the resort flags - and re-adding all of that on `styledata` is a do-no-harm violation for what is
 * purely a change of base map.
 */
const LIBERTY_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
/** Marks every layer spliced in from Liberty, so the base switch can toggle them as one group. */
const LIBERTY_PREFIX = 'lib-';

/**
 * Splice Liberty's sources and layers into an already-running map, under `beforeId`.
 *
 * Resolves to the ids added, or an empty array if it could not load - a base map that fails to fetch
 * must leave the map exactly as it was, never a blank screen. Idempotent: a second call is a no-op,
 * so switching back and forth does not re-add anything.
 */
async function loadLibertyLayers(map: maplibregl.Map, beforeId: string): Promise<string[]> {
  const style = (await (await fetch(LIBERTY_STYLE_URL)).json()) as StyleSpecification;

  // Liberty's vector source is `openmaptiles`; none of our source names can collide with it, so the
  // layers' `source` references carry over unchanged.
  for (const [id, src] of Object.entries(style.sources ?? {})) {
    if (!map.getSource(id)) map.addSource(id, src);
  }
  // Icon layers draw nothing without a sprite, and BASE_STYLE deliberately sets only `glyphs`.
  if (style.sprite && typeof style.sprite === 'string') map.setSprite(style.sprite);

  const added: string[] = [];
  for (const layer of style.layers ?? []) {
    const id = LIBERTY_PREFIX + layer.id;
    if (map.getLayer(id)) { added.push(id); continue; }
    map.addLayer(
      { ...layer, id, layout: { ...('layout' in layer ? layer.layout : {}), visibility: 'none' } } as never,
      beforeId,
    );
    added.push(id);
  }
  return added;
}

const EMPTY_FC: GeoFeatureCollection = { type: 'FeatureCollection', features: [] };

/**
 * Every marker we draw is app CHROME, so the mountain may never hide it.
 *
 * With 3D terrain on, MapLibre treats a marker as a thing standing on the ground and fades it to
 * `opacityWhenCovered` (default **0.2**) whenever the DEM surface is between it and the camera.
 * That is right for a pin marking a physical place and wrong for everything we have: the nav arrow
 * IS the skier, and at pitch 62 with 1.4x exaggeration the ridge the skier is about to ski over
 * sits directly in the line of sight, so switching to 3D mid-descent made the arrow and its run
 * pill vanish. Losing your own position marker on a mountain is the one failure this app must not
 * have. The A/B pins and custom-link dots are the same case - they say "the route starts here",
 * not "an object is standing here".
 */
const MARKER_ALWAYS_VISIBLE = { opacityWhenCovered: 1 } as const;

function updateEndpointPin(map: maplibregl.Map, marker: maplibregl.Marker | null, point: LonLat | null | undefined,
  kind: 'start' | 'finish', scale = 1): maplibregl.Marker | null {
  if (!point) {
    marker?.remove();
    return null;
  }
  if (!marker) {
    return new maplibregl.Marker({
      element: pinEl(kind, scale), offset: pinOffset(scale), subpixelPositioning: true, ...MARKER_ALWAYS_VISIBLE,
    }).setLngLat([point.lon, point.lat]).addTo(map);
  }
  // addTo() removes and reinserts an existing marker. Leave it attached through camera gestures and playback ticks.
  const { lng, lat } = marker.getLngLat();
  if (lng !== point.lon || lat !== point.lat) marker.setLngLat([point.lon, point.lat]);
  return marker;
}

/** Camera tilt with 3D terrain on. One constant, so the terrain toggle and the follow camera
 *  cannot disagree about it. 60 is MapLibre's own default `maxPitch`, so anything above it was
 *  silently clamped and only ever read as a larger number than the camera actually used. */
const NAV_PITCH_3D = 60;

/** Zoom ceiling with 3D terrain on, and the ordinary one to restore when it goes off. The `dem`
 *  source stops at zoom 15, so 16 is already half a level past the last real elevation sample and
 *  nothing beyond it adds relief - only mesh and drape work over data that cannot resolve it. */
const MAX_ZOOM_3D = 16;
const MAX_ZOOM_2D = 22;

/**
 * Register MapLibre's RTL text plugin once per page. Without it, right-to-left scripts
 * (Hebrew, Arabic — e.g. Mount Hermon's labels) render reversed/disconnected. Deferred, so the
 * plugin is only fetched when RTL text actually appears. Bundled locally to stay offline-friendly.
 */
let rtlTextPluginRequested = false;
function ensureRtlTextPlugin(): void {
  if (rtlTextPluginRequested) return;
  rtlTextPluginRequested = true;
  try {
    const status = maplibregl.getRTLTextPluginStatus?.();
    if (status && status !== 'unavailable') return; // already set by another map instance
    void Promise.resolve(maplibregl.setRTLTextPlugin(rtlTextPluginUrl, true /* lazy */)).catch(() => {
      // Plugin load/register failure is non-fatal — labels just fall back to default shaping.
    });
  } catch {
    // setRTLTextPlugin throws if already registered — safe to ignore.
  }
}

const SLOPE_COLOR_EXPR: maplibregl.ExpressionSpecification = [
  'match',
  ['get', 'color'],
  'green', PISTE_INK.green,
  'blue', PISTE_INK.blue,
  'red', PISTE_INK.red,
  'black', PISTE_INK.black,
  PISTE_INK.unknown,
];

/** Highlight-filter for the currently selected step's leg-index range. */
function rangeFilter(range: [number, number] | null): maplibregl.FilterSpecification {
  if (!range) return ['==', ['get', 'stepIndex'], -1];
  return ['all', ['>=', ['get', 'stepIndex'], range[0]], ['<=', ['get', 'stepIndex'], range[1]]];
}

function userLocEl(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'user-loc';
  el.innerHTML =
    '<svg class="ul-arrow" viewBox="0 0 32 32" width="38" height="38" aria-hidden="true">' +
    '<path d="M16 3 27 23 16 19 5 23Z" fill="#176fdb" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>' +
    '<span class="ul-dot"></span>';
  return el;
}

/**
 * The "you are on this run" pill, anchored under the nav arrow rather than parked in the overlay.
 *
 * Map-anchored because "what am I on" is a fact about a place: reading it a few pixels under the
 * puck costs no eye travel, and when the user pans off themselves the label leaves with them
 * instead of continuing to caption a spot that is no longer on screen. `viewport` alignment on both
 * axes so it stays upright and legible whatever the bearing and pitch - the arrow rotates, the name
 * must not.
 */
function navChipEl(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'nav-run-chip';
  return el;
}

/** Bigger directional arrow used while actively navigating a route. */
function navArrowEl(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'nav-arrow';
  el.innerHTML =
    '<svg viewBox="0 0 24 24" width="46" height="46">' +
    '<path d="M12 1 L20 21 L12 16.5 L4 21 Z" fill="#ff6d00" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  return el;
}

/**
 * A small map-aligned direction arrow (white with a dark halo), pointing +x (east) at
 * rotation 0 — this is MapLibre's line-symbol convention (the icon's horizontal axis is
 * aligned to the line tangent), so a +x arrow follows the line direction. `double` draws
 * a two-headed arrow (shaft with a head at each end) for lifts that run both ways.
 * Returned as ImageData for map.addImage (rendered at pixelRatio 2).
 */
function arrowImage(double: boolean): ImageData {
  const S = 30;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cy = S / 2;
  const paths = () => {
    if (double) {
      ctx.beginPath();
      ctx.moveTo(6, cy);
      ctx.lineTo(24, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(11, cy - 5);
      ctx.lineTo(6, cy);
      ctx.lineTo(11, cy + 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(19, cy - 5);
      ctx.lineTo(24, cy);
      ctx.lineTo(19, cy + 5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(7, cy);
      ctx.lineTo(22, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16, cy - 6);
      ctx.lineTo(23, cy);
      ctx.lineTo(16, cy + 6);
      ctx.stroke();
    }
  };
  ctx.strokeStyle = 'rgba(15,20,28,0.92)';
  ctx.lineWidth = 7;
  paths();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  paths();
  return ctx.getImageData(0, 0, S, S);
}

/**
 * Circled red X marking a closed run or lift.
 *
 * Drawn as a white disc with a red ring and cross so it reads over snow, forest and
 * satellite alike — the arrow glyphs' dark-halo trick goes muddy in red. Repeated along the line
 * rather than placed once: a single badge mid-run disappears the moment you zoom past it, which is
 * the same defect that made `line-center` wrong for lift labels.
 */
function closedImage(opened = false): ImageData {
  const { size, radius, ringWidth, crossWidth, fill } = CLOSURE_BADGE;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  ctx.beginPath();
  ctx.arc(cx, cx, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = ringWidth;
  ctx.strokeStyle = opened ? MAP_INK.opened.color : MAP_INK.closed.color;
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.lineWidth = crossWidth;
  const d = radius * 0.5;
  ctx.beginPath();
  if (opened) {
    ctx.lineJoin = 'round';
    ctx.moveTo(cx - d, cx + d * 0.05);
    ctx.lineTo(cx - d * 0.25, cx + d * 0.75);
    ctx.lineTo(cx + d, cx - d * 0.7);
  } else {
    ctx.moveTo(cx - d, cx - d);
    ctx.lineTo(cx + d, cx + d);
    ctx.moveTo(cx + d, cx - d);
    ctx.lineTo(cx - d, cx + d);
  }
  ctx.stroke();
  return ctx.getImageData(0, 0, size, size);
}

/** Lift types that realistically carry riders down as well as up (double-headed arrow). */
const TWO_WAY_LIFTS = ['gondola', 'cable_car', 'funicular', 'mixed_lift'];

/** Wrap a coordinate list as a single-LineString FeatureCollection. */
function lineFC(coords: [number, number][]): GeoFeatureCollection {
  if (coords.length < 2) return EMPTY_FC;
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }],
  } as unknown as GeoFeatureCollection;
}

/** Wrap several coordinate lists as a multi-feature LineString FeatureCollection. */
function linesFC(lines: readonly [number, number][][] | undefined): GeoFeatureCollection {
  const usable = (lines ?? []).filter((l) => l.length >= 2);
  if (!usable.length) return EMPTY_FC;
  return {
    type: 'FeatureCollection',
    features: usable.map((coords) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: coords },
    })),
  } as unknown as GeoFeatureCollection;
}

/** Closed stretches, joined so the signs are evenly spaced along the whole closure. */
function closedFC(lines: readonly ClosedLine[] | undefined): GeoFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: joinLines(lines ?? []).map(({ kind, color, label, coords }) => ({
      type: 'Feature', properties: { kind, color, label }, geometry: { type: 'LineString', coordinates: coords },
    })),
  } as unknown as GeoFeatureCollection;
}

/** The drawn pistes joined by number, so a number can sit anywhere along the piste. */
function pisteNamesFC(pistes: GeoFeatureCollection): GeoFeatureCollection {
  const named = pistes.features.flatMap(feature => {
    const { geometry } = feature;
    const properties: typeof feature.properties & { offPiste?: boolean } = feature.properties;
    const label = properties.ref || properties.name;
    return properties.kind === 'piste' && label && geometry.type === 'LineString'
      ? [{ key: `${label}|${!!properties.offPiste}`, label, offPiste: !!properties.offPiste, coords: geometry.coordinates as [number, number][] }] : [];
  });
  return {
    type: 'FeatureCollection',
    features: joinLines(named).map(({ label, offPiste, coords }) => ({
      type: 'Feature', properties: { kind: 'piste', label, offPiste }, geometry: { type: 'LineString', coordinates: coords },
    })),
  } as unknown as GeoFeatureCollection;
}

function liftNamesFC(lifts: GeoFeatureCollection): GeoFeatureCollection {
  const named = lifts.features.flatMap(({ properties: { name }, geometry }) => name && geometry.type === 'LineString'
    ? [{ key: name, coords: geometry.coordinates as [number, number][] }] : []);
  return {
    type: 'FeatureCollection',
    features: joinLines(named).map(({ key, coords }) => ({
      type: 'Feature', properties: { kind: 'lift', name: key }, geometry: { type: 'LineString', coordinates: coords },
    })),
  } as unknown as GeoFeatureCollection;
}

/** Geodesic circle polygon (ring of lon/lat) of `radiusM` metres for the accuracy halo. */
function circlePolygon(lon: number, lat: number, radiusM: number, n = 48): [number, number][] {
  const latR = radiusM / 110540;
  const lonR = radiusM / (111320 * Math.cos((lat * Math.PI) / 180) || 1e-6);
  const ring: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI;
    ring.push([lon + lonR * Math.cos(t), lat + latR * Math.sin(t)]);
  }
  return ring;
}

export interface LonLat {
  lon: number;
  lat: number;
}

export interface RouteFeatureCollection {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: { color: string | null; kind: string; stepIndex: number; synthetic: boolean; custom: boolean };
    geometry: { type: 'LineString'; coordinates: [number, number][] };
  }[];
}

/** Render payload for active navigation (snapped position + travelled/remaining geometry). */
export interface NavRender {
  lon: number;
  lat: number;
  bearing: number;
  traveled: [number, number][];
  remaining: [number, number][];
}

/** Below this zoom the map shows one dot+label per resort; at/above it, the selected resort's
 * full slopes/lifts. Keeps the "whole-of-Europe" overview cheap (only centres, always loaded). */
const RESORT_MARKER_MAXZOOM = 8.5;
/** Everything drawn under the hovered name. An unnamed line only gets the pointer: it would light up every other one. */
const hoverFilter = (hit?: TerrainHit): maplibregl.FilterSpecification => hit?.name || hit?.ref ? ['all',
  ['==', ['get', 'kind'], hit.kind], ['!=', ['get', 'synthetic'], true], ['!=', ['get', 'custom'], true],
  ['==', ['to-string', ['get', 'name']], hit.name ?? ''], ['==', ['to-string', ['get', 'ref']], hit.ref ?? ''],
] : ['==', ['get', 'kind'], ''];

/**
 * Global-vs-resort is an explicit MODE, not a proximity guess.
 *
 * Zooming out past `RESORT_MARKER_MAXZOOM` enters global view, and you stay there — flags visible
 * at every zoom, no resort drawn — until you pick a resort from the list or click its flag. The
 * earlier zoom-only behaviour looked broken from either side: zooming in past the threshold made a
 * non-selected resort's flag vanish with nothing in its place, and the A/B pins kept rendering at
 * a fixed pixel size over a resort that had shrunk to a few dozen pixels, so the pins were bigger
 * than the mountain.
 */
const GLOBAL_VIEW_LAYERS_HIDDEN = [
  'route-casing',
  'route-line',
  'route-synthetic',
  'route-custom',
  'route-step',
  'focus-line',
  'nav-traveled',
  'nav-remaining-casing',
  'nav-remaining',
];

/**
 * Below this zoom the A/B pins and custom-link dots are hidden. They are drawn at a fixed pixel
 * size, so once a 10 km resort is under ~150 px across a pin covers a meaningful part of it. This
 * has to sit ABOVE `RESORT_MARKER_MAXZOOM`: at 8.5 a resort is already only ~30 px wide, so gating
 * on the mode threshold alone would still leave a band where the pin dwarfs the mountain.
 * Deliberately NOT applied to the route line, which is thin and stays readable when zoomed out —
 * and hiding it could blank a long route that "fit to route" had just framed at a low zoom.
 */
const PIN_MINZOOM = 10.5;

/** Detailed slope/lift layers hidden below the marker zoom so dots cleanly replace them. */
const RESORT_DETAIL_LAYERS = [
  'areas-fill',
  'areas-outline',
  'connectors',
  'synthetic-links',
  'custom-links',
  'pistes-satellite-casing',
  'pistes-line',
  'pistes-offpiste-line',
  'lifts-line',
  'closed-edge',
  'closed-line',
  'closed-badges',
  'closed-lift-badges',
  'opened-badges',
];

/** Build the resort-marker GeoJSON; multi-country resorts are grouped by their first country. */
function resortsFC(resorts: ResortIndexEntry[], selectedId: string | undefined) {
  return {
    type: 'FeatureCollection' as const,
    features: resorts.map((r) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [r.center.lon, r.center.lat] },
      properties: {
        id: r.id,
        // The flag label is 10-13 px map text that wraps at 10 ems, so a name spelling out the
        // sub-areas would stack into a multi-line block under a tiny flag and collide with its
        // neighbours. Use the compact label here; the dropdown still shows the full name.
        name: r.shortName ?? r.name,
        country: r.country.split('/')[0].trim(),
        code: resortFlagCode(r.country),
        selected: r.id === selectedId,
      },
    })),
  };
}

/** Register a flag icon for every distinct resort flag code (single or split), plus a fallback.
 * Idempotent, so it can run on load and whenever the resort list changes. */
function ensureResortFlagImages(map: maplibregl.Map, resorts: ResortIndexEntry[]): void {
  const codes = new Set<string>(['']);
  for (const r of resorts) codes.add(resortFlagCode(r.country));
  for (const code of codes) {
    const name = `flag-${code}`;
    if (!map.hasImage(name)) map.addImage(name, flagImageData(code), { pixelRatio: 2 });
  }
}

type MapWaypoint = LonLat & {
  number: number;
  iconic?: { name: string; direction: 'clockwise' | 'counterclockwise' | 'descent' };
};

interface MapViewProps {
  center: LonLat;
  zoom: number;
  geo: GeoFeatureCollection | null;
  routeFC: RouteFeatureCollection | null;
  selectedRange: [number, number] | null;
  from: LonLat | null;
  to: LonLat | null;
  waypoints?: MapWaypoint[];
  iconicWaypoints?: MapWaypoint[];
  linkFrom: LonLat | null;
  linkTo: LonLat | null;
  focusGeometry: [number, number][] | null;
  /**
   * Every currently-closed run/lift piece. Drawn hollow, in its own colour,
   * with repeating ⊘ badges so the map agrees with the closures the user has marked — without it,
   * closing a run changed the routing silently and the map still showed it as skiable.
   */
  closedGeometry?: ClosedLine[];
  /** Reported closures the skier marked open: drawn as open, with a green tick to show whose word it is. */
  openedGeometry?: ClosedLine[];
  /** `branches` share the name but aren't part of the line the card describes. */
  terrainSelection?: { point: LonLat; kind: string; lines: [number, number][][]; branches: [number, number][][] };
  onInspectTerrain?: (tap: TerrainTap) => void;
  onInspectionZoomOut?: () => void;
  avoidedLabels?: { kind: string; point: [number, number] }[];
  /**
   * True while the shown position comes from Preview mode rather than the GPS. Marks both markers
   * with a dashed ring — deliberately a SHAPE difference, not a recolour, so it survives greyscale
   * and colour-blindness and cannot be confused with the orange nav arrow.
   */
  positionSimulated?: boolean;
  previewSkipBoundary?: number;
  /**
   * One-shot "frame this geometry" request. Unlike `focusGeometry` this only moves the camera —
   * it draws nothing and hides no markers — so a planned route can be framed while its own line
   * and the A/B pins stay as they are. `seq` makes each request distinct, so asking to frame the
   * same route twice (e.g. hitting Find route again) still re-fits after the user has panned away.
   */
  fitRequest: { coords: [number, number][]; seq: number } | null;
  inspectionPoint?: LonLat | null;
  onMapClick?: (p: LonLat, distancePx: (point: LonLat) => number) => void;
  userPosition: LivePosition | null;
  following: boolean;
  navigationActive: boolean;
  nav: NavRender | null;
  /**
   * The current run's name and colour, drawn as a pill under the nav arrow. Comes from
   * `navRunChip()` in NavOverlay, so the colour vocabulary lives in one place. Null whenever there
   * is nothing honest to say - no name, or a state (waiting, off-route) that cannot know.
   */
  navLabel?: { text: string; color: string } | null;
  navHeadingUp: boolean;
  resorts?: ResortIndexEntry[];
  selectedResortId?: string;
  /** Our server can switch the satellite photos off without an app update. */
  satelliteAllowed: boolean;
  onSelectResort?: (id: string) => void;
  /** True while the map is in global (flags-only) view. Owned by App so the picker can leave it. */
  globalView?: boolean;
  /** Fired when the user zooms out past the threshold and the map enters global view. */
  onEnterGlobalView?: () => void;
  /** Bumped by App on every resort selection, so re-picking the current resort still re-frames. */
  resortFrameSeq?: number;
  /** Lift and piste lines to open the resort on; null while they load or a shared link sets the view. */
  opening?: [number, number][][] | null;
  /**
   * The router's off-piste opt-in. Only used to *follow* it: flipping the preference pushes the
   * off-piste layer to match, so opting in can never leave the router crossing terrain the map
   * isn't drawing. The user is still free to toggle the layer afterwards.
   */
  allowOffPiste?: boolean;
}

/** On a phone the bottom nav covers the foot of the map, so frame the terrain above it. */
function openingViewFor(map: maplibregl.Map | null, lines: [number, number][][]) {
  if (!map) return null;
  const { clientWidth, clientHeight } = map.getContainer();
  const side = window.innerWidth <= 820 ? 16 : 40;
  return openingView(lines, clientWidth, clientHeight,
    { top: side, left: side, right: side, bottom: side + (window.innerWidth <= 820 ? 64 : 0) });
}

export function MapView({
  center, zoom, geo, routeFC, selectedRange, from, to, waypoints, iconicWaypoints,
  linkFrom, linkTo, focusGeometry, closedGeometry, openedGeometry, fitRequest, inspectionPoint, onMapClick, previewSkipBoundary,
  terrainSelection, onInspectTerrain, onInspectionZoomOut, avoidedLabels,
  userPosition, following, navigationActive, nav, navLabel, navHeadingUp, resorts, selectedResortId, satelliteAllowed, onSelectResort, positionSimulated = false,
  globalView = false, onEnterGlobalView, resortFrameSeq = 0, opening, allowOffPiste = false,
}: MapViewProps) {
  const { t } = useTranslation();
  // The map shell is pinned LTR, so the panels that hold prose have to ask for the reading
  // direction back explicitly.
  const { rtl } = useLanguage();
  const dir = rtl ? 'rtl' : 'ltr';
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [loaded, setLoaded] = useState(false);
  const fromMarker = useRef<maplibregl.Marker | null>(null);
  const toMarker = useRef<maplibregl.Marker | null>(null);
  const linkFromMarker = useRef<maplibregl.Marker | null>(null);
  const linkToMarker = useRef<maplibregl.Marker | null>(null);
  const lastPreviewSkip = useRef<number | undefined>(undefined);

  const [chosenBase, setBase] = useState<BaseMap>('standard');
  const base = chosenBase === 'satellite' && !satelliteAllowed ? 'standard' : chosenBase;
  const [is3D, setIs3D] = useState(false);
  // Bumped when the map settles after a terrain change, so the follow camera can re-frame once the
  // DEM has actually raised the ground under it.
  const [terrainSeq, setTerrainSeq] = useState(0);
  const [showPistes, setShowPistes] = useState(true);
  const [showAvoided, setShowAvoided] = useState(false);
  const [showLifts, setShowLifts] = useState(true);
  const [showAreas, setShowAreas] = useState(false);
  // Off-piste defaults OFF so the map agrees with the router, which refuses these edges unless
  // `allowOffPiste` is set. Drawing unpatrolled freeride terrain by default would advertise it.
  const [showOffPiste, setShowOffPiste] = useState(allowOffPiste);
  const [showLabels, setShowLabels] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(false);

  // One-way sync: the preference drives the layer, never the reverse. Opting into off-piste routing
  // reveals the terrain (otherwise the route line crosses snow with no run drawn under it); opting
  // back out hides it again. Keyed on the preference alone, so toggling the layer by hand sticks.
  useEffect(() => {
    setShowOffPiste(allowOffPiste);
  }, [allowOffPiste]);

  // Live location + navigation are driven by props (shared hook lives in App).
  const userMarker = useRef<maplibregl.Marker | null>(null);
  const navMarker = useRef<maplibregl.Marker | null>(null);
  const navChip = useRef<maplibregl.Marker | null>(null);

  // Keep latest data/handlers in refs so the map's async 'load' handler never
  // captures stale values (this is what previously left overlays blank on first load).
  const geoRef = useRef(geo);
  geoRef.current = geo;
  const closedGeoRef = useRef(closedGeometry);
  closedGeoRef.current = closedGeometry;
  const openedGeoRef = useRef(openedGeometry);
  openedGeoRef.current = openedGeometry;
  const routeRef = useRef(routeFC);
  routeRef.current = routeFC;
  const stepRef = useRef(selectedRange);
  stepRef.current = selectedRange;
  const clickCb = useRef(onMapClick);
  clickCb.current = onMapClick;
  const inspectCb = useRef(onInspectTerrain);
  inspectCb.current = onInspectTerrain;
  const zoomOutCb = useRef(onInspectionZoomOut);
  zoomOutCb.current = onInspectionZoomOut;
  // Latest follow inputs in refs, so the one-time map 'load' handlers can implement
  // "suspend auto-centering while the user interacts, then recentre after they stop".
  const followingRef = useRef(following);
  followingRef.current = following;
  const userPosRef = useRef(userPosition);
  userPosRef.current = userPosition;
  const navRef = useRef(nav);
  navRef.current = nav;
  const navHeadingUpRef = useRef(navHeadingUp);
  navHeadingUpRef.current = navHeadingUp;
  const resortsRef = useRef(resorts);
  resortsRef.current = resorts;
  const selectedResortIdRef = useRef(selectedResortId);
  selectedResortIdRef.current = selectedResortId;
  const onSelectResortRef = useRef(onSelectResort);
  onSelectResortRef.current = onSelectResort;
  const globalViewRef = useRef(globalView);
  globalViewRef.current = globalView;
  const onEnterGlobalViewRef = useRef(onEnterGlobalView);
  onEnterGlobalViewRef.current = onEnterGlobalView;
  /** A resort was picked before its terrain loaded. Dropped once anything else moves the camera. */
  const openingPending = useRef(false);
  /** Pins are hidden below PIN_MINZOOM; tracked as state so the marker effects can react. */
  const [pinsVisible, setPinsVisible] = useState(true);
  /**
   * True while OUR OWN camera animation is in flight. Without it, leaving global view deadlocks:
   * the re-framing easeTo starts at the zoomed-out level, the zoom handler sees a low zoom with
   * `globalView` already false, and flips straight back into global view.
   */
  const cameraGuard = useRef(false);
  const followSuspended = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasFollowing = useRef(following);
  const wasNav = useRef<boolean>(!!nav);
  // Default camera zoom for follow-me mode, and how long after the last user gesture we
  // wait before recentring back onto the user.
  const FOLLOW_ZOOM = 15;
  const FOLLOW_RESUME_MS = 4000;
  /**
   * While navigating heading-up, the skier sits BELOW the centre of the map, not on it.
   *
   * Centring the puck spends half the screen on ground already skied. Every turn-by-turn app
   * offsets the camera for this reason: what you need is what is ahead, and behind you is only
   * worth the glance that confirms the line you came down. Expressed as a fraction of the map's
   * height rather than a pixel count so it holds on a phone and on a desktop pane alike, and
   * applied as easeTo's `offset` (the target's position relative to the container centre) rather
   * than as map `padding`, because padding is global state that would then silently skew every
   * unrelated `fitBounds` in the component.
   *
   * Only ever applied in heading-up navigation. North-up has no forward direction on screen, so
   * there is no "ahead" to bias toward and an offset would just be off-centre.
   */
  const NAV_LOOKAHEAD_FRAC = 0.22;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    ensureRtlTextPlugin();
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASE_STYLE,
      center: [center.lon, center.lat],
      zoom,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    // MapLibre auto-compacts the credit when the map is narrow (<=640px) but renders it already
    // OPEN, so on a phone it wraps to two lines and pushes the zoom/compass that much further off
    // the corner. Collapse it to the (i) whenever the compact class is present - that keys the
    // behaviour to MapLibre's own width rule, so the full credit still shows on a desktop map
    // where there is room for it. The (i) toggle is untouched, so nothing is hidden from the user.
    const collapseAttrib = () => {
      map.getContainer()
        .querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')
        ?.classList.remove('maplibregl-compact-show');
    };
    collapseAttrib();
    map.once('idle', collapseAttrib);
    map.on('resize', collapseAttrib);
    mapRef.current = map;
    // Dev-only handle. The map is a ref inside this component, so there is otherwise no way to ask
    // it anything from the console or from a browser-automation probe - which meant a rendering
    // question could only be guessed at. Never exposed in a production build.
    if (import.meta.env.DEV) (window as unknown as { __skimap?: maplibregl.Map }).__skimap = map;

    map.on('load', () => {
      // Our pistes, lifts and areas are compiled from OpenStreetMap, which is ODbL and requires
      // attribution independently of whichever base map is showing. Until this was set the credit
      // rode on the base map's own string, so selecting satellite left the map crediting only Esri
      // while every run and lift drawn on it was OSM-derived. MapLibre shows a source's attribution
      // only while that source is in use, so putting it here makes the credit follow OUR DATA.
      const OSM_DATA_ATTRIB = 'Ski data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
      map.addSource('pistes', { type: 'geojson', data: EMPTY_FC, attribution: OSM_DATA_ATTRIB });
      map.addSource('areas', { type: 'geojson', data: EMPTY_FC });
      map.addSource('lifts', { type: 'geojson', data: EMPTY_FC });
      map.addSource('route', { type: 'geojson', data: EMPTY_FC });
      map.addSource('route-direction', { type: 'geojson', data: EMPTY_FC });
      map.addSource('terrain-selection', { type: 'geojson', data: EMPTY_FC });
      map.addSource('avoided-terrain', { type: 'geojson', data: EMPTY_FC });
      map.addSource('focus', { type: 'geojson', data: EMPTY_FC });

      // Area polygons (wide open bowls/aprons): translucent fill + outline, OFF by default.
      map.addLayer({
        id: 'areas-fill',
        type: 'fill',
        source: 'areas',
        layout: { visibility: 'none' },
        paint: { 'fill-color': SLOPE_COLOR_EXPR, 'fill-opacity': 0.25 },
      });
      map.addLayer({
        id: 'areas-outline',
        type: 'line',
        source: 'areas',
        layout: { visibility: 'none' },
        paint: { 'line-color': SLOPE_COLOR_EXPR, 'line-width': 1.5, 'line-opacity': 0.9 },
      });

      map.addLayer({
        id: 'connectors',
        type: 'line',
        source: 'pistes',
        filter: ['all', ['==', ['get', 'kind'], 'connector'], ['!=', ['get', 'synthetic'], true]],
        paint: { 'line-color': MAP_INK.connector.color, 'line-width': 2, 'line-dasharray': MAP_INK.connector.dash, 'line-opacity': 0.85 },
      });
      // Synthetic (app-added bridges) links: clearly artificial dotted magenta.
      map.addLayer({
        id: 'synthetic-links',
        type: 'line',
        source: 'pistes',
        filter: ['all', ['==', ['get', 'synthetic'], true], ['!=', ['get', 'custom'], true]],
        paint: { 'line-color': MAP_INK.synthetic.color, 'line-width': 3, 'line-dasharray': MAP_INK.synthetic.dash, 'line-opacity': 1 },
      });
      // User custom links: dotted cyan (clearly yours).
      map.addLayer({
        id: 'custom-links',
        type: 'line',
        source: 'pistes',
        filter: ['==', ['get', 'custom'], true],
        paint: { 'line-color': MAP_INK.custom.color, 'line-width': 3, 'line-dasharray': MAP_INK.custom.dash, 'line-opacity': 1 },
      });
      map.addLayer({
        id: 'pistes-satellite-casing',
        type: 'line',
        source: 'pistes',
        filter: MARKED_PISTE_FILTER,
        layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#fff', 'line-width': SATELLITE_PISTE_CASING_WIDTH, 'line-opacity': 0.7 },
      });
      map.addLayer({
        id: 'pistes-line',
        type: 'line',
        source: 'pistes',
        filter: MARKED_PISTE_FILTER,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': PISTE_WIDTH, 'line-color': SLOPE_COLOR_EXPR },
      });
      // Off-piste (piste:difficulty=freeride|extreme) gets its OWN layer purely so it can be
      // dashed: `line-dasharray` is not a data-driven property in MapLibre, so a single layer
      // cannot dash a subset. Drawn dashed and thinner in its slope colour, matching the
      // convention that anything a skier must not treat as ordinary marked terrain is visually
      // distinct. Solid black here was a safety bug - 310 km fleet-wide read as patrolled runs.
      map.addLayer({
        id: 'pistes-offpiste-line',
        type: 'line',
        source: 'pistes',
        filter: ['all', ['==', ['get', 'kind'], 'piste'], ['==', ['get', 'offPiste'], true]],
        layout: { visibility: 'none' },
        paint: {
          'line-width': 2,
          'line-color': SLOPE_COLOR_EXPR,
          'line-dasharray': MAP_INK.offPiste.dash,
          'line-opacity': 0.85,
        },
      });
      map.addLayer({
        id: 'lifts-line',
        type: 'line',
        source: 'lifts',
        layout: { 'line-join': 'round' },
        paint: { 'line-color': MAP_INK.lift.color, 'line-width': LIFT_WIDTH, 'line-dasharray': MAP_INK.lift.dash },
      });

      // Route: translucent orange "selection" casing underneath, then the route in its
      // real slope colors on top, then a bright highlight for a clicked step.
      map.addLayer({
        id: 'route-casing',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': MAP_INK.route, 'line-width': ROUTE_CASING_WIDTH, 'line-opacity': 0.72 },
      });
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-width': 3,
          'line-color': [
            'case',
            ['==', ['get', 'kind'], 'lift'], '#7b1fa2',
            ['==', ['get', 'kind'], 'connector'], '#455a64',
            SLOPE_COLOR_EXPR,
          ],
        },
      });
      map.addLayer({
        id: 'route-synthetic',
        type: 'line',
        source: 'route',
        filter: ['all', ['==', ['get', 'synthetic'], true], ['!=', ['get', 'custom'], true]],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': '#e040fb', 'line-width': 5, 'line-dasharray': [0.6, 1.2] },
      });
      map.addLayer({
        id: 'route-custom',
        type: 'line',
        source: 'route',
        filter: ['==', ['get', 'custom'], true],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': '#00e5ff', 'line-width': 5, 'line-dasharray': [1, 1] },
      });
      map.addLayer({
        id: 'route-step',
        type: 'line',
        source: 'route',
        filter: ['==', ['get', 'stepIndex'], -1],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.95 },
      });
      if (!map.hasImage('route-chevron')) {
        const size = 18, pixelRatio = 2;
        const stroke = 1.35;
        const halfSpan = (ROUTE_CASING_WIDTH - stroke) / 2;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size * pixelRatio;
        const ctx = canvas.getContext('2d')!;
        ctx.scale(pixelRatio, pixelRatio);
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(6, size / 2 - halfSpan);
        ctx.lineTo(12, size / 2);
        ctx.lineTo(6, size / 2 + halfSpan);
        ctx.lineWidth = 2.1;
        ctx.strokeStyle = '#783c19';
        ctx.stroke();
        ctx.lineWidth = stroke;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        map.addImage('route-chevron', ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio });
      }
      map.addLayer({
        id: 'route-direction',
        type: 'symbol',
        source: 'route-direction',
        minzoom: 11,
        layout: {
          'symbol-placement': 'line', 'symbol-spacing': ROUTE_CHEVRON_SPACING, 'icon-image': 'route-chevron',
          'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-keep-upright': false,
          // Treat chevrons as route ink. Labels can draw above them without leaving long gaps.
          'icon-allow-overlap': true, 'icon-ignore-placement': true,
        },
        paint: { 'icon-opacity': 0.92 },
      });
      const selectionInk = MAP_INK.terrainSelection;
      map.addLayer({
        id: 'terrain-selection-halo', type: 'line', source: 'terrain-selection',
        filter: ['==', '$type', 'LineString'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': selectionInk.color, 'line-width': selectionInk.width, 'line-gap-width': selectionInk.gap,
          'line-opacity': ['case', ['==', ['get', 'branch'], true], selectionInk.opacity * 0.3, selectionInk.opacity],
          'line-blur': selectionInk.blur,
        },
      }, 'pistes-line');
      for (const kind of ['piste', 'lift'] as const) map.addLayer({
        id: `terrain-hover-${kind}`, type: 'line', source: `${kind}s`, filter: hoverFilter(),
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': selectionInk.color, 'line-width': 11, 'line-opacity': 0.35, 'line-blur': 2 },
      }, 'pistes-line');
      map.addLayer({
        id: 'terrain-selection-point', type: 'circle', source: 'terrain-selection',
        filter: ['==', '$type', 'Point'],
        paint: { 'circle-radius': 5, 'circle-color': '#16233d', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
      });
      map.addLayer({
        id: 'avoided-terrain', type: 'symbol', source: 'avoided-terrain', minzoom: TERRAIN_MIN_ZOOM,
        layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-padding': 6 },
        paint: { 'text-color': '#fff', 'text-halo-color': '#34475e', 'text-halo-width': 2 },
      });
      // Focus highlight for a located custom link (bright yellow halo on top).
      map.addLayer({
        id: 'focus-line',
        type: 'line',
        source: 'focus',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffeb3b', 'line-width': 8, 'line-opacity': 0.9 },
      });

      // Live-location accuracy halo (updated while tracking).
      map.addSource('user-accuracy', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'user-accuracy-fill',
        type: 'fill',
        source: 'user-accuracy',
        paint: { 'fill-color': '#1a73e8', 'fill-opacity': 0.12 },
      });
      map.addLayer({
        id: 'user-accuracy-line',
        type: 'line',
        source: 'user-accuracy',
        paint: { 'line-color': '#1a73e8', 'line-opacity': 0.35, 'line-width': 1 },
      });

      // Navigation progress: travelled (dimmed) + remaining (bright) route split.
      map.addSource('nav-traveled', { type: 'geojson', data: EMPTY_FC });
      map.addSource('nav-remaining', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'nav-traveled',
        type: 'line',
        source: 'nav-traveled',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#7a8a99', 'line-width': 7, 'line-opacity': 0.8 },
      });
      map.addLayer({
        id: 'nav-remaining-casing',
        type: 'line',
        source: 'nav-remaining',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#0b3d66', 'line-width': 11, 'line-opacity': 0.9 },
      });
      map.addLayer({
        id: 'nav-remaining',
        type: 'line',
        source: 'nav-remaining',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#37b6ff', 'line-width': 6 },
      });

      // Piste/lift labels + direction arrows: only when zoomed in. Arrows and text are
      // SEPARATE symbol layers on purpose — an icon-only layer follows the line
      // (icon-rotation-alignment: map), while a text-only layer stays readable. Combining
      // them stops the icon from rotating to the line. Geometry is emitted downhill for
      // pistes and base→top for lifts, so a +x arrow (icon-keep-upright:false) points the
      // right way; two-way lifts get a double-headed arrow.
      if (!map.hasImage('ski-arrow')) map.addImage('ski-arrow', arrowImage(false), { pixelRatio: 2 });
      if (!map.hasImage('ski-arrow2')) map.addImage('ski-arrow2', arrowImage(true), { pixelRatio: 2 });

      map.addLayer({
        id: 'piste-arrows',
        type: 'symbol',
        source: 'pistes',
        filter: ['==', ['get', 'kind'], 'piste'],
        minzoom: 12,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 130,
          'icon-image': 'ski-arrow',
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-keep-upright': false,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 17, 0.85],
          'icon-allow-overlap': false,
        },
      });
      map.addLayer({
        id: 'lift-arrows',
        type: 'symbol',
        source: 'lifts',
        minzoom: 12,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 130,
          'icon-image': ['case', ['in', ['get', 'liftType'], ['literal', TWO_WAY_LIFTS]], 'ski-arrow2', 'ski-arrow'],
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-keep-upright': false,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.55, 17, 0.95],
          'icon-allow-overlap': false,
        },
      });

      map.addSource('piste-names', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'piste-labels',
        type: 'symbol',
        source: 'piste-names',
        filter: ['==', ['get', 'kind'], 'piste'],
        minzoom: 12,
        layout: {
          'symbol-placement': 'line',
          // Zoom-scaled, not a flat 450: at 450 px a phone (~390 px wide) gets fewer than one label
          // per screen width, so a run crossing the view often carried no name at all and the user
          // had to zoom OUT to identify it — the opposite of what zooming in is for. Collision still
          // culls the surplus, so a tighter spacing only buys more chances for one to survive.
          'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 12, 90, 14, 130, 17, 180],
          'text-padding': 0,
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 17, 13],
          'text-max-angle': 75,
        },
        paint: {
          'text-color': '#0b1622',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.8,
        },
      });
      map.addSource('lift-names', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'lift-labels',
        type: 'symbol',
        source: 'lift-names',
        minzoom: 12,
        layout: {
          // NOT 'line-center'. That places exactly ONE label per lift, at its midpoint, so zooming
          // in until the midpoint left the viewport made the lift's name vanish entirely — you had
          // to zoom out to read it. Repeating along the line keeps a name on screen at any zoom.
          'symbol-placement': 'line',
          'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 12, 120, 14, 180, 17, 250],
          'text-padding': 0,
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 17, 13],
          'text-max-angle': 40,
        },
        paint: {
          'text-color': MAP_INK.lift.text,
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.8,
        },
      });

      // --- Closed runs and lifts. Marking something closed changed routing but drew nothing, so
      // the map contradicted the user's own input. The line is redrawn hollow in its own colour, so a
      // closed red piste can't pass for an open one and its difficulty still shows, with repeating
      // ⊘ badges that survive any zoom level. Added
      // after the piste/lift layers so they sit on top of them, but before the route and navigation
      // layers, which must stay the most prominent thing on the map.
      if (!map.hasImage('closed-x')) map.addImage('closed-x', closedImage(), { pixelRatio: 2 });
      map.addSource('closed', { type: 'geojson', data: EMPTY_FC });
      if (!map.hasImage('opened-check')) map.addImage('opened-check', closedImage(true), { pixelRatio: 2 });
      map.addSource('opened', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'closed-edge',
        type: 'line',
        source: 'closed',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', ['==', ['get', 'kind'], 'lift'], MAP_INK.lift.color,
            ['has', 'color'], SLOPE_COLOR_EXPR, MAP_INK.closed.unnamed],
          'line-width': CLOSED_EDGE_WIDTH,
        },
      }, 'piste-arrows');
      map.addLayer({
        id: 'closed-line',
        type: 'line',
        source: 'closed',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': MAP_INK.closed.fill,
          'line-width': CLOSED_FILL_WIDTH,
          'line-opacity': 0.9,
        },
      }, 'piste-arrows');
      for (const [id, source, lift] of [
        ['opened-badges', 'opened', false], ['closed-badges', 'closed', false], ['closed-lift-badges', 'closed', true],
      ] as const) map.addLayer({
        id,
        type: 'symbol',
        source,
        filter: [lift ? '==' : '!=', ['get', 'kind'], 'lift'],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': lift ? ['interpolate', ['linear'], ['zoom'], 12, 160, 17, 230]
            : ['interpolate', ['linear'], ['zoom'], 12, 95, 17, 130],
          // The signs would push the number or name off the line, so it travels with them.
          'icon-rotation-alignment': 'viewport',
          'text-rotation-alignment': 'viewport',
          'text-field': ['coalesce', ['get', 'label'], ''],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 17, 13],
          'text-anchor': 'left',
          'text-offset': [0.85, 0],
          // Upright, so a bend in the piste is no reason to drop the sign.
          'text-max-angle': 180,
          'text-optional': true,
          'icon-image': source === 'opened' ? 'opened-check' : 'closed-x',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.85, 17, 1.05],
          // A closure is a safety statement, so it must never be culled by label collision. Numbers
          // elsewhere make room for the sign instead.
          'icon-allow-overlap': true,
        },
        paint: { 'text-color': lift ? MAP_INK.lift.text : '#0b1622', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 },
      });

      // --- Resort overview markers: one dot + label per resort, shown only when zoomed out.
      // Uses just the resort centres (always loaded from the index), so the whole-Europe view is
      // cheap. Clicking a dot selects that resort (App reflects it in the picker and frames it).
      map.addSource('resorts', { type: 'geojson', data: EMPTY_FC });
      ensureResortFlagImages(map, resortsRef.current ?? []);
      // Highlight ring + faint tint behind the currently-selected resort's badge (added before the
      // flags so it sits underneath) — emphasises the active resort without resizing its marker.
      map.addLayer({
        id: 'resort-selected-glow',
        type: 'circle',
        source: 'resorts',
        maxzoom: RESORT_MARKER_MAXZOOM,
        filter: ['boolean', ['get', 'selected'], false],
        paint: {
          'circle-color': '#1565c0',
          'circle-opacity': 0.16,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 9, 8, 14],
          'circle-stroke-color': '#1565c0',
          'circle-stroke-width': 2,
          'circle-stroke-opacity': 0.95,
        },
      });
      map.addLayer({
        id: 'resort-flags',
        type: 'symbol',
        source: 'resorts',
        maxzoom: RESORT_MARKER_MAXZOOM,
        layout: {
          'icon-image': ['concat', 'flag-', ['get', 'code']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.53, 8, 0.94],
          'icon-allow-overlap': true,
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 8, 13],
          'text-offset': [0, 1.12],
          'text-anchor': 'top',
          'text-padding': 3,
          'text-optional': true,
        },
        paint: {
          'text-color': '#0b1622',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.8,
        },
      });
      // Hide the selected resort's detailed slopes/lifts below the marker zoom so the flags
      // cleanly replace them (labels/arrows are already minzoom 12).
      for (const id of RESORT_DETAIL_LAYERS) {
        if (map.getLayer(id)) map.setLayerZoomRange(id, RESORT_MARKER_MAXZOOM, 24);
      }
      map.on('click', 'resort-flags', (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) onSelectResortRef.current?.(String(id));
      });
      map.on('mouseenter', 'resort-flags', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'resort-flags', () => { map.getCanvas().style.cursor = ''; });

      // Apply whatever data is current now (fixes blank-on-first-load).
      const pistes = splitPistes(geoRef.current);
      (map.getSource('pistes') as maplibregl.GeoJSONSource).setData(pistes as never);
      (map.getSource('piste-names') as maplibregl.GeoJSONSource).setData(pisteNamesFC(pistes) as never);
      (map.getSource('areas') as maplibregl.GeoJSONSource).setData(splitAreas(geoRef.current) as never);
      const lifts = splitLifts(geoRef.current);
      (map.getSource('lifts') as maplibregl.GeoJSONSource).setData(lifts as never);
      (map.getSource('lift-names') as maplibregl.GeoJSONSource).setData(liftNamesFC(lifts) as never);
      (map.getSource('resorts') as maplibregl.GeoJSONSource).setData(
        resortsFC(resortsRef.current ?? [], selectedResortIdRef.current) as never,
      );
      (map.getSource('route') as maplibregl.GeoJSONSource).setData((routeRef.current ?? EMPTY_FC) as never);
      (map.getSource('closed') as maplibregl.GeoJSONSource).setData(closedFC(closedGeoRef.current) as never);
      (map.getSource('opened') as maplibregl.GeoJSONSource).setData(closedFC(openedGeoRef.current) as never);
      map.setFilter('route-step', rangeFilter(stepRef.current));
      setLoaded(true);
    });

    const hitsNear = ({ x, y }: { x: number; y: number }, r: number) => terrainHits(map.queryRenderedFeatures(
      [[x - r, y - r], [x + r, y + r]], { layers: ['pistes-line', 'pistes-offpiste-line', 'lifts-line'] }));
    // A mouse can show what is tappable before the click. Touch screens have no hover.
    if (window.matchMedia('(hover: hover)').matches) {
      let hovered = '';
      const hover = (hit?: TerrainHit) => {
        const next = hit ? JSON.stringify(hit) : '';
        if (next === hovered) return;
        hovered = next;
        map.getCanvas().style.cursor = hit ? 'pointer' : '';
        for (const kind of ['piste', 'lift'] as const) map.setFilter(`terrain-hover-${kind}`, hoverFilter(hit?.kind === kind ? hit : undefined));
      };
      map.on('mousemove', e => {
        if (!map.getLayer('terrain-hover-lift')) return;
        if (globalViewRef.current || !inspectCb.current || map.isMoving()) hover();
        else hover(hitsNear(e.point, 4)[0] ?? hitsNear(e.point, TERRAIN_TAP_RADIUS)[0]);
      });
      const leave = () => { if (hovered) hover(); };
      map.on('mouseout', leave);
      map.on('movestart', leave);
    }

    // In global view a click means "pick a resort", never "drop a pin" — the flag layer's own
    // handler deals with the former, so swallow everything else rather than placing an A/B point
    // at some arbitrary spot in Europe.
    map.on('click', (e) => {
      if (globalViewRef.current) return;
      const point = { lon: e.lngLat.lng, lat: e.lngLat.lat };
      clickCb.current?.(point,
        point => map.project([point.lon, point.lat]).dist(e.point));
      if (!inspectCb.current || !map.getLayer('lifts-line')) return;
      const hits = hitsNear(e.point, TERRAIN_TAP_RADIUS);
      if (map.getZoom() < TERRAIN_MIN_ZOOM) {
        // Most resorts open this far out, where neighbouring lines are too close to tell apart.
        // Going there answers the tap; doing nothing made the map look like a picture. The spot stays
        // under the finger, so tapping again opens it.
        if (!hits.length) return;
        openingPending.current = false;
        map.easeTo({ around: e.lngLat, zoom: TERRAIN_TAP_ZOOM, duration: 700 });
        return;
      }
      inspectCb.current({ hits, point, pixel: e.point, project: p => map.project([p.lon, p.lat]) });
    });
    // Zoom drives BOTH mode transitions. Entering global view is one-way here: only an explicit
    // resort selection leaves it again, which is the whole point of making it a mode.
    const syncZoomMode = () => {
      const z = map.getZoom();
      if (z < TERRAIN_MIN_ZOOM) zoomOutCb.current?.();
      setPinsVisible(z >= PIN_MINZOOM);
      if (z < RESORT_MARKER_MAXZOOM && !globalViewRef.current && !cameraGuard.current) {
        onEnterGlobalViewRef.current?.();
      }
    };
    map.on('zoom', syncZoomMode);
    map.on('moveend', () => { cameraGuard.current = false; });
    syncZoomMode();
    // While following, a user gesture (pan/pinch) should NOT drop follow mode. Instead we
    // suspend auto-centering, then recentre on the user once they stop interacting for a beat.
    // `originalEvent` is present only for real user gestures (absent for our own easeTo).
    const onUserGesture = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) openingPending.current = false;
      if (!e.originalEvent || !followingRef.current) return;
      followSuspended.current = true;
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => {
        followSuspended.current = false;
        if (!followingRef.current) return;
        const nv = navRef.current;
        const p = userPosRef.current;
        const c: [number, number] | null = nv ? [nv.lon, nv.lat] : p ? [p.lon, p.lat] : null;
        if (!c) return;
        const opts: maplibregl.EaseToOptions = { center: c, duration: 600 };
        if (nv && navHeadingUpRef.current) {
          opts.bearing = nv.bearing;
          opts.pitch = 55;
          opts.zoom = 16;
          opts.offset = [0, Math.round(map.getContainer().clientHeight * NAV_LOOKAHEAD_FRAC)];
        } else {
          opts.zoom = FOLLOW_ZOOM;
        }
        map.easeTo(opts);
      }, FOLLOW_RESUME_MS);
    };
    map.on('movestart', onUserGesture);
    map.on('zoomstart', onUserGesture);
    map.on('rotatestart', onUserGesture);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Data effects re-run once the map is loaded (loaded is a dependency).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const pistes = splitPistes(geo);
    (map.getSource('pistes') as maplibregl.GeoJSONSource | undefined)?.setData(pistes as never);
    (map.getSource('piste-names') as maplibregl.GeoJSONSource | undefined)?.setData(pisteNamesFC(pistes) as never);
    (map.getSource('areas') as maplibregl.GeoJSONSource | undefined)?.setData(splitAreas(geo) as never);
    const lifts = splitLifts(geo);
    (map.getSource('lifts') as maplibregl.GeoJSONSource | undefined)?.setData(lifts as never);
    (map.getSource('lift-names') as maplibregl.GeoJSONSource | undefined)?.setData(liftNamesFC(lifts) as never);
  }, [geo, loaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    (map.getSource('closed') as maplibregl.GeoJSONSource | undefined)?.setData(closedFC(closedGeometry) as never);
    (map.getSource('opened') as maplibregl.GeoJSONSource | undefined)?.setData(closedFC(openedGeometry) as never);
  }, [closedGeometry, openedGeometry, loaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    ensureResortFlagImages(map, resorts ?? []);
    (map.getSource('resorts') as maplibregl.GeoJSONSource | undefined)?.setData(
      resortsFC(resorts ?? [], selectedResortId) as never,
    );
  }, [resorts, selectedResortId, loaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    (map.getSource('route') as maplibregl.GeoJSONSource | undefined)?.setData((routeFC ?? EMPTY_FC) as never);
  }, [routeFC, loaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const lines = navigationActive || globalView ? [] : routeDirectionLines(routeFC?.features.map(feature => feature.geometry.coordinates) ?? []);
    (map.getSource('route-direction') as maplibregl.GeoJSONSource | undefined)?.setData(linesFC(lines) as never);
  }, [routeFC, loaded, navigationActive, globalView]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const lines = linesFC(terrainSelection?.lines);
    const branches = linesFC(terrainSelection?.branches).features.map(feature => ({ ...feature, properties: { branch: true } }));
    (map.getSource('terrain-selection') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: terrainSelection && !globalView && (terrainSelection.kind === 'lift' ? showLifts : showPistes) ? [...branches, ...lines.features, {
        type: 'Feature', properties: {},
        geometry: { type: 'Point', coordinates: [terrainSelection.point.lon, terrainSelection.point.lat] },
      }] : [],
    });
    (map.getSource('avoided-terrain') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: (showAvoided && !globalView ? avoidedLabels ?? [] : [])
        .filter(item => item.kind === 'lift' ? showLifts : showPistes)
        .map(({ point }) => ({ type: 'Feature', properties: { label: t('terrain.avoidedBadge') }, geometry: { type: 'Point', coordinates: point } })),
    });
  }, [loaded, terrainSelection, globalView, avoidedLabels, showAvoided, showPistes, showLifts, t]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setFilter('route-step', rangeFilter(selectedRange));
  }, [selectedRange, loaded]);

  // Locate/recenter a custom link when requested.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const src = map.getSource('focus') as maplibregl.GeoJSONSource | undefined;
    if (!focusGeometry || focusGeometry.length < 2) {
      src?.setData(EMPTY_FC as never);
      return;
    }
    src?.setData({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: focusGeometry } }],
    } as never);
    const b = new maplibregl.LngLatBounds(focusGeometry[0], focusGeometry[0]);
    for (const c of focusGeometry) b.extend(c);
    openingPending.current = false;
    map.fitBounds(b, { padding: 140, maxZoom: 16.5, duration: 700 });
  }, [focusGeometry, loaded]);

  // Frame a route without drawing anything (see `fitRequest`). On desktop the sidebar is a flex
  // sibling so the map is never underneath it and even padding is right; on mobile the bottom nav
  // and the route preview card overlay the map, so leave extra room at the bottom.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !fitRequest || fitRequest.coords.length < 2) return;
    openingPending.current = false;
    const b = new maplibregl.LngLatBounds(fitRequest.coords[0], fitRequest.coords[0]);
    for (const c of fitRequest.coords) b.extend(c);
    const mobile = typeof window !== 'undefined' && window.innerWidth <= 820;
    const padding = mobile ? { top: 72, bottom: 200, left: 32, right: 32 } : 90;
    cameraGuard.current = true;
    map.fitBounds(b, { padding, maxZoom: 16.5, duration: 700 });
  }, [fitRequest, loaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !inspectionPoint) return;
    const center: [number, number] = [inspectionPoint.lon, inspectionPoint.lat];
    const marker = new maplibregl.Marker({ color: '#1769b7', ...MARKER_ALWAYS_VISIBLE })
      .setLngLat(center).addTo(map);
    marker.getElement().setAttribute('aria-hidden', 'true');
    cameraGuard.current = true;
    openingPending.current = false;
    map.easeTo({ center, zoom: 15.5, duration: 650 });
    return () => { marker.remove(); };
  }, [inspectionPoint, loaded]);

  useEffect(() => {
    // In global view the camera is the user's to drive; only a resort selection re-frames.
    if (globalView) return;
    openingPending.current = opening !== undefined && !opening;
    cameraGuard.current = true;
    const view = opening && openingViewFor(mapRef.current, opening);
    mapRef.current?.easeTo(view || { center: [center.lon, center.lat], zoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lon, center.lat, zoom, globalView, resortFrameSeq]);

  // The picked resort's terrain has arrived; settle on it unless the camera already has another job.
  useEffect(() => {
    if (!opening || !loaded || !openingPending.current || globalView || following) return;
    openingPending.current = false;
    const view = openingViewFor(mapRef.current, opening);
    if (!view) return;
    cameraGuard.current = true;
    mapRef.current?.easeTo(view);
  }, [opening, loaded, globalView, following]);

  // Global vs resort view: flags at every zoom and nothing else, or the resort as usual.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const id of ['resort-flags', 'resort-selected-glow']) {
      if (map.getLayer(id)) map.setLayerZoomRange(id, 0, globalView ? 24 : RESORT_MARKER_MAXZOOM);
    }
    const hide = (id: string, hidden: boolean) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', hidden ? 'none' : 'visible');
    };
    for (const id of GLOBAL_VIEW_LAYERS_HIDDEN) hide(id, globalView);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalView, loaded]);

  const markersVisible = pinsVisible && !globalView;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    fromMarker.current = updateEndpointPin(map, fromMarker.current, markersVisible ? from : null, 'start');
    toMarker.current = updateEndpointPin(map, toMarker.current, markersVisible ? to : null, 'finish');
    linkFromMarker.current = updateEndpointPin(map, linkFromMarker.current, markersVisible ? linkFrom : null, 'start', LINK_PIN_SCALE);
    linkToMarker.current = updateEndpointPin(map, linkToMarker.current, markersVisible ? linkTo : null, 'finish', LINK_PIN_SCALE);
  }, [from, to, linkFrom, linkTo, markersVisible]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || globalView) return;
    const points = iconicWaypoints ?? (markersVisible ? waypoints : undefined);
    const markers = points?.map(({ lon, lat, number, iconic }) => {
      const element = document.createElement('span');
      element.className = 'waypoint-marker';
      element.textContent = String(number);
      if (iconic) {
        element.classList.add(`waypoint-marker--${iconic.direction}`);
        element.setAttribute('role', 'img');
        element.setAttribute('aria-label', t('app.resort.iconicWaypoint', { number, name: iconic.name }));
      } else {
        element.setAttribute('aria-label', t('app.waypoints.stop', { number }));
      }
      return new maplibregl.Marker({ element, ...MARKER_ALWAYS_VISIBLE }).setLngLat([lon, lat]).addTo(map);
    });
    return () => { markers?.forEach(marker => marker.remove()); };
  }, [waypoints, iconicWaypoints, markersVisible, globalView, t]);

  // Base-map switch: toggle visibility of the base layers. Topo and satellite are rasters baked into
  // BASE_STYLE; the standard base is Liberty, a vector style spliced in on first use, so this effect
  // is async and must re-check `base` after the await - a user can switch again while the style is
  // still downloading, and showing it then would override the choice they just made.
  const libertyIds = useRef<string[] | null>(null);
  const libertyLoading = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    let cancelled = false;

    map.setLayoutProperty('base-topo', 'visibility', base === 'topo' ? 'visible' : 'none');
    map.setLayoutProperty('base-satellite', 'visibility', base === 'satellite' ? 'visible' : 'none');

    const showLiberty = (visible: boolean) => {
      for (const id of libertyIds.current ?? []) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
      }
    };

    if (base !== 'standard') { showLiberty(false); return; }
    if (libertyIds.current) { showLiberty(true); return; }
    if (libertyLoading.current) return;

    libertyLoading.current = true;
    // Inserted before `hillshade`, the last layer in BASE_STYLE, so shaded relief and every data
    // layer we add on load still draw on top of it.
    loadLibertyLayers(map, 'hillshade')
      .then((ids) => {
        libertyIds.current = ids;
        if (!cancelled && base === 'standard') showLiberty(true);
      })
      .catch(() => { /* leave the flat background showing rather than crashing the map */ })
      .finally(() => { libertyLoading.current = false; });

    return () => { cancelled = true; };
  }, [base, loaded]);


  const terrainExaggeration = is3D && base === 'standard' && !navigationActive && !following && !globalView ? 1.5 : 1;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const terrain = map.getTerrain();
    if (is3D) {
      if (terrain?.source === 'dem' && terrain.exaggeration === terrainExaggeration) return;
      map.setTerrain({ source: 'dem', exaggeration: terrainExaggeration });
    } else {
      if (!terrain) return;
      map.setTerrain(null);
    }
    // Let the follow camera reframe after the new elevation surface is ready.
    const onIdle = () => setTerrainSeq((s) => s + 1);
    map.once('idle', onIdle);
    return () => { map.off('idle', onIdle); };
  }, [is3D, loaded, terrainExaggeration]);

  // Changing terrain depth must not reset pitch or the user's framing.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setLayoutProperty('hillshade', 'visibility', 'none');
    if (is3D) {
      // Past the DEM source's own `maxzoom` there is no more terrain to resolve, so zooming further
      // is pure cost - MapLibre keeps meshing and draping at a detail the elevation data cannot
      // supply. Capping is therefore free: it removes no relief the user could have seen, and it
      // closes the "zoom right in, then switch to 3D" path that wedged the renderer.
      map.setMaxZoom(MAX_ZOOM_3D);
      try {
        (map as { setSky?: (s: unknown) => void }).setSky?.({
          'sky-color': '#a4c8ff',
          'sky-horizon-blend': 0.5,
          'horizon-color': '#eaf2fb',
          'horizon-fog-blend': 0.5,
          'fog-color': '#f3f7fc',
          'fog-ground-blend': 0.7,
        });
      } catch { /* sky is cosmetic */ }
      map.easeTo({ pitch: NAV_PITCH_3D, duration: 600 });
    } else {
      map.setMaxZoom(MAX_ZOOM_2D);
      map.easeTo({ pitch: 0, duration: 600 });
    }
  }, [is3D, loaded]);

  // Overlay toggles: pistes/connectors and lifts. This effect is the single owner of visibility for
  // the resort layers, so global view is folded in here rather than fighting it from elsewhere.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const vis = (on: boolean) => (on && !globalView ? 'visible' : 'none');
    const pisteLayers = ['pistes-line', 'connectors', 'synthetic-links', 'custom-links'];
    for (const l of pisteLayers) map.setLayoutProperty(l, 'visibility', vis(showPistes));
    map.setLayoutProperty('pistes-satellite-casing', 'visibility', vis(showPistes && base === 'satellite'));
    map.setLayoutProperty('pistes-offpiste-line', 'visibility', vis(showPistes && showOffPiste));
    map.setLayoutProperty('lifts-line', 'visibility', vis(showLifts));
    for (const l of ['areas-fill', 'areas-outline']) map.setLayoutProperty(l, 'visibility', vis(showAreas));
    // Labels and arrows come off the same source, so hiding only the LINE would leave an off-piste
    // run's name and direction arrows floating over empty snow. Their filter has to follow the
    // toggle too.
    const pisteSymbolFilter: FilterSpecification = showOffPiste
      ? ['==', ['get', 'kind'], 'piste']
      : ['all', ['==', ['get', 'kind'], 'piste'], ['!=', ['get', 'offPiste'], true]];
    map.setFilter('piste-labels', pisteSymbolFilter);
    map.setFilter('piste-arrows', pisteSymbolFilter);
    const pisteLabelsOn = vis(showLabels && showPistes);
    const liftLabelsOn = vis(showLabels && showLifts);
    map.setLayoutProperty('piste-labels', 'visibility', pisteLabelsOn);
    map.setLayoutProperty('piste-arrows', 'visibility', pisteLabelsOn);
    map.setLayoutProperty('lift-labels', 'visibility', liftLabelsOn);
    map.setLayoutProperty('lift-arrows', 'visibility', liftLabelsOn);
  }, [showPistes, showLifts, showAreas, showLabels, showOffPiste, globalView, loaded, base]);

  // Live-location puck from the shared position stream.
  //
  // Suppressed while navigating: the nav arrow already represents the user, snapped to the route,
  // so drawing the raw puck too gives two arrows a few metres apart (and two accuracy halos) for
  // one skier. Every turn-by-turn app shows exactly one.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const acc = map.getSource('user-accuracy') as maplibregl.GeoJSONSource | undefined;
    if (!userPosition || nav) {
      userMarker.current?.remove();
      userMarker.current = null;
      acc?.setData(EMPTY_FC as never);
      return;
    }
    if (!userMarker.current) {
      userMarker.current = new maplibregl.Marker({ element: userLocEl(), rotationAlignment: 'map', ...MARKER_ALWAYS_VISIBLE });
    }
    const el = userMarker.current.getElement();
    const hasHeading = userPosition.heading != null;
    el.classList.toggle('has-heading', hasHeading);
    el.classList.toggle('simulated', positionSimulated);
    if (hasHeading) userMarker.current.setRotation(userPosition.heading as number);
    userMarker.current.setLngLat([userPosition.lon, userPosition.lat]).addTo(map);
    if (acc && userPosition.accuracy) {
      acc.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [circlePolygon(userPosition.lon, userPosition.lat, userPosition.accuracy)] },
      } as never);
    }
  }, [userPosition, loaded, positionSimulated, nav]);

  // Navigation render: travelled/remaining split + a nav arrow at the snapped point.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const trav = map.getSource('nav-traveled') as maplibregl.GeoJSONSource | undefined;
    const rem = map.getSource('nav-remaining') as maplibregl.GeoJSONSource | undefined;
    const routeLayers = ['route-casing', 'route-line', 'route-synthetic', 'route-custom', 'route-step'];
    if (!nav) {
      trav?.setData(EMPTY_FC as never);
      rem?.setData(EMPTY_FC as never);
      navMarker.current?.remove();
      navMarker.current = null;
      navChip.current?.remove();
      navChip.current = null;
      for (const l of routeLayers) if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', 'visible');
      if (map.getPitch() > 0 && !is3D) map.easeTo({ pitch: 0, bearing: 0, duration: 400 });
      return;
    }
    for (const l of routeLayers) if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', 'none');
    trav?.setData(lineFC(nav.traveled) as never);
    rem?.setData(lineFC(nav.remaining) as never);
    if (!navMarker.current) navMarker.current = new maplibregl.Marker({ element: navArrowEl(), rotationAlignment: 'map', ...MARKER_ALWAYS_VISIBLE });
    navMarker.current.getElement().classList.toggle('simulated', positionSimulated);
    navMarker.current.setRotation(nav.bearing);
    navMarker.current.setLngLat([nav.lon, nav.lat]).addTo(map);
    // The run pill hangs off the SAME position as the arrow, offset down in screen pixels, so it
    // tracks the puck for free. Removed rather than emptied when there is nothing to say: an empty
    // pill is still a painted rectangle under the arrow.
    if (!navLabel) {
      navChip.current?.remove();
      navChip.current = null;
    } else {
      if (!navChip.current) {
        navChip.current = new maplibregl.Marker({
          element: navChipEl(), anchor: 'top', offset: [0, 36],
          rotationAlignment: 'viewport', pitchAlignment: 'viewport',
          ...MARKER_ALWAYS_VISIBLE,
        });
      }
      const el = navChip.current.getElement();
      el.textContent = navLabel.text;
      el.style.background = navLabel.color;
      navChip.current.setLngLat([nav.lon, nav.lat]).addTo(map);
    }
  }, [nav, navLabel, loaded, is3D, positionSimulated]);

  // Follow-me camera (heading-up + tilted while navigating).
  useEffect(() => {
    const map = mapRef.current;
    const starting = following && !wasFollowing.current;
    wasFollowing.current = following;
    const endingNav = !nav && wasNav.current;
    wasNav.current = !!nav;
    if (previewSkipBoundary === undefined) lastPreviewSkip.current = undefined;
    if (!map || !loaded) return;
    const jumped = !!nav && previewSkipBoundary !== lastPreviewSkip.current && previewSkipBoundary !== undefined;
    if (jumped) {
      lastPreviewSkip.current = previewSkipBoundary;
      if (idleTimer.current) clearTimeout(idleTimer.current);
      followSuspended.current = false;
    }
    if (!jumped && (!following || followSuspended.current)) return;
    const center: [number, number] | null = nav
      ? [nav.lon, nav.lat]
      : userPosition
        ? [userPosition.lon, userPosition.lat]
        : null;
    if (!center) return;
    const opts: maplibregl.EaseToOptions = { center, duration: jumped ? 0 : 600 };
    // With terrain on, an easeTo re-queries the centre's ground height on EVERY frame, so the
    // camera's altitude moves under it while DEM tiles are still arriving. This effect fires once
    // per position tick, so each new ease interrupts the last mid-flight and the view bucks and
    // loses the skier. `freezeElevation` samples the height once, at the start. It is a no-op
    // without terrain, so it is set unconditionally rather than behind an `is3D` test.
    opts.freezeElevation = true;
    if (nav && navHeadingUp) {
      opts.bearing = nav.bearing;
      // 55 in BOTH 2D and 3D, deliberately. The terrain toggle tilts to NAV_PITCH_3D, but that is
      // the browsing tilt: navigating, the camera is close to the ground and a steeper pitch risks
      // clipping into an exaggerated DEM. This effect runs after the terrain one on the same
      // commit, so nav keeps its own tilt whichever way the toggle is set.
      opts.pitch = 55;
      opts.offset = [0, Math.round(map.getContainer().clientHeight * NAV_LOOKAHEAD_FRAC)];
      if (map.getZoom() < 15) opts.zoom = 16;
    } else if (endingNav && !is3D) {
      // Leaving navigation: flatten the heading-up tilt (our recentre easeTo would otherwise
      // cancel the nav-cleanup pitch reset and keep the map tilted).
      opts.pitch = 0;
      opts.bearing = 0;
    } else if (starting && map.getZoom() < FOLLOW_ZOOM) {
      // On starting to follow, zoom in to the default follow level (never zoom out).
      opts.zoom = FOLLOW_ZOOM;
    }
    map.easeTo(opts);
  }, [userPosition, nav, following, navHeadingUp, loaded, is3D, terrainSeq, previewSkipBoundary]);

  return (
    <div className="map-shell">
      <div ref={containerRef} className="map-canvas" />
      {/* Positioned with an inline style, not `sx`: the RTL emotion plugin rewrites left/right in
          generated CSS whatever the container's dir is, and these controls must stay put in Hebrew
          — MapLibre's own controls (its stylesheet, which the plugin never sees) do.

          While navigating on a PHONE they drop below the manoeuvre card, which is centred and nearly
          full width there and would otherwise sit on top of them. The offset comes from
          `--nav-banner-h`, published by NavOverlay from a ResizeObserver rather than guessed: the
          card is one to three lines depending on how long the run's name is, so any fixed number is
          wrong two-thirds of the time. The variable is the card's BOTTOM EDGE in this same
          coordinate frame, so the 6px is only the gap - matching the simulation chip's own top
          margin puts these level with it rather than below the whole overlay. On desktop they do not
          move at all: there the card is capped narrower and inset past this column, so it never
          reaches them and displacing them would be pure loss.

          The navigation-mode attribute remains present while waiting for a fix; `nav` does not.
          `top` is safe in `sx` (the RTL plugin rewrites the inline axis only); `left` is not. */}
      <Box
        style={{ position: 'absolute', left: 10 }}
        sx={{
        '--map-tools-top': '10px',
        '@media (max-width: 820px)': {
          '.app[data-nav] &': { '--map-tools-top': 'calc(var(--nav-banner-h, 0px) + 6px)' },
        },
        top: 'var(--map-tools-top)',
        zIndex: 5, display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'flex-start',
        // Stop short of the map's right-hand Fab column instead of running under it. The locate Fab
        // is size="small" (40px) at right:12, so it owns the last 52px; 10px left inset + 10px gap
        // gives 72. Without this the expanded Layers panel grows until it collides with the Fab on a
        // phone -- it wraps to three rows once there are five layer checkboxes. The Legend below is
        // capped at 240px of its own, so it is unaffected at any phone width.
        maxWidth: 'calc(100% - 72px)',
        maxHeight: 'calc(100% - var(--map-tools-top) - 10px)',
        overflowY: 'auto', overscrollBehavior: 'contain',
        '& > *': { flexShrink: 0 },
      }}>
      {!controlsOpen ? (
        <IconButton size="small" sx={mapControlButtonSx} onClick={() => setControlsOpen(true)}
          aria-label={t('layers.show')} title={t('layers.title')}>
          <LayersIcon fontSize="small" />
        </IconButton>
      ) : (
      <Paper
        elevation={3}
        dir={dir}
        sx={{
          p: 0.75, borderRadius: 2, border: 1, borderColor: 'divider',
          display: 'flex', flexDirection: 'column', gap: 0.75, bgcolor: 'var(--glass)',
          width: 284, maxWidth: '100%',
          backdropFilter: 'blur(3px)',
        }}
      >
            {/* The header is pinned LTR so the close X lands on the panel's top-left corner — the
                exact spot the collapsed icon occupied — in every language. Opening and closing is
                then one thumb position rather than two. */}
            <Box dir="ltr" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
              <IconButton size="small" onClick={() => setControlsOpen(false)} aria-label={t('layers.collapse')} sx={{ p: 0.25 }}>
                <CloseIcon fontSize="small" />
              </IconButton>
              <Typography dir={dir} variant="caption" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <LayersIcon fontSize="small" /> {t('layers.title')}
              </Typography>
            </Box>
            <Box role="group" aria-label={t('layers.groups.base')} sx={{ bgcolor: 'action.hover', borderRadius: 1.5, p: 0.5 }}>
              <Typography component="h3" variant="caption" sx={{ px: 0.5, fontWeight: 800 }}>{t('layers.groups.base')}</Typography>
              {BASE_CHOICES.filter(([id]) => id !== 'satellite' || satelliteAllowed).map(([id, Glyph]) => (
                <ButtonBase key={id} aria-pressed={base === id} onClick={() => setBase(id)} sx={{
                  width: '100%', justifyContent: 'flex-start', gap: 0.75, minHeight: 36, px: 0.75, borderRadius: 1,
                  bgcolor: base === id ? 'action.selected' : 'transparent',
                  '&:hover': { bgcolor: base === id ? 'action.selected' : 'action.hover' },
                  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
                }}>
                  <Glyph fontSize="small" aria-hidden sx={{ color: base === id ? 'primary.main' : 'text.secondary' }} />
                  <Typography component="span" variant="body2" sx={{ flex: 1, textAlign: 'start', fontWeight: base === id ? 750 : 600 }}>
                    {t(`layers.base.${id}`)}
                  </Typography>
                  {base === id && <CheckIcon fontSize="small" color="primary" aria-hidden />}
                </ButtonBase>
              ))}
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
              gap: 0.5, px: 0.75, py: 0.5, bgcolor: 'action.hover', borderRadius: 1.5 }}>
              <Typography component="h3" variant="caption" sx={{ fontWeight: 800 }}>{t('layers.groups.terrain')}</Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={is3D ? '3d' : '2d'}
                onChange={(_, v) => v && setIs3D(v === '3d')}
                title={t('layers.toggle3d')}
                aria-label={t('layers.groups.terrain')}
              >
                <ToggleButton value="2d" sx={{ px: 1.25, py: 0.25 }}>2D</ToggleButton>
                <ToggleButton value="3d" sx={{ px: 1.25, py: 0.25 }}>3D</ToggleButton>
              </ToggleButtonGroup>
            </Box>
            <Box role="group" aria-label={t('layers.groups.overlays')} sx={{ bgcolor: 'action.hover', borderRadius: 1.5, px: 0.75, py: 0.5 }}>
              <Typography component="h3" variant="caption" sx={{ fontWeight: 800 }}>{t('layers.groups.overlays')}</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 0.5 }}>
              {([['pistes', showPistes, setShowPistes], ['lifts', showLifts, setShowLifts], ['areas', showAreas, setShowAreas], ['offPiste', showOffPiste, setShowOffPiste], ['labels', showLabels, setShowLabels]] as const).map(
                ([key, checked, setter]) => (
                  <FormControlLabel
                    key={key}
                    sx={{ m: 0, minHeight: 32, ...(key === 'labels' && { gridColumn: '1 / -1' }) }}
                    control={<Checkbox size="small" sx={{ p: 0.5 }} checked={checked} onChange={(e) => setter(e.target.checked)} />}
                    label={t(`layers.${key}`)}
                    slotProps={{ typography: { variant: 'caption' } }}
                  />
                ),
              )}
                {!!avoidedLabels?.length && (
                  <FormControlLabel sx={{ m: 0, minHeight: 32, gridColumn: '1 / -1' }}
                    control={<Checkbox size="small" sx={{ p: 0.5 }} checked={showAvoided} onChange={e => setShowAvoided(e.target.checked)} />}
                    label={t('terrain.avoidedTitle')} slotProps={{ typography: { variant: 'caption' } }} />
                )}
              </Box>
            </Box>
      </Paper>
      )}
      <Legend />
      </Box>
    </div>
  );
}

function splitPistes(geo: GeoFeatureCollection | null): GeoFeatureCollection {
  if (!geo) return EMPTY_FC;
  const pistesEtc = geo.features.filter((f) => f.properties.kind !== 'lift' && f.properties.kind !== 'area');
  return { type: 'FeatureCollection', features: dedupePistes(pistesEtc) };
}
function splitAreas(geo: GeoFeatureCollection | null): GeoFeatureCollection {
  if (!geo) return EMPTY_FC;
  return { type: 'FeatureCollection', features: geo.features.filter((f) => f.properties.kind === 'area') };
}

type PisteFeature = GeoFeatureCollection['features'][number];

/**
 * OSM over-maps many runs as several near-parallel ways a few metres apart, and our
 * pipeline further splits each run into `piste` (steep) + `connector` (flat) edges —
 * so a single slope shows as 2–3 stacked lines. This collapses that visual noise for
 * RENDERING ONLY (the routing graph is untouched), in two passes:
 *   1. Geometric: pistes + connectors are de-duped together, grouped by colour; a line
 *      whose path is ≥70% covered by an already-kept same-colour line within ~15m is
 *      dropped. Pistes go first (longest first) so the colour-coded slope line survives.
 *   2. Named-shadow: OSM traces many runs as extra UNNAMED ways 20–40m off a named run.
 *      A remaining unnamed line whose path is ≥60% within ~30m of a same-colour NAMED
 *      survivor is dropped (the named line is the "real" one).
 * Named runs and standalone unnamed runs (no twin) are always kept; custom links are
 * never touched.
 */
function isNamedRun(f: PisteFeature): boolean {
  const n = f.properties.name;
  return !!n && n !== 'Custom link' && n.trim() !== '';
}

function dedupePistes(features: PisteFeature[]): PisteFeature[] {
  const CELL = 8; // metres — grid cell; a 3×3 neighbour check merges lines within ~15m
  const occupied = new Set<string>();
  const order = features
    .map((f, i) => {
      const kind = f.properties.kind;
      const candidate = (kind === 'piste' || kind === 'connector') && f.properties.custom !== true;
      return { i, pri: kind === 'piste' ? 1 : 0, len: candidate ? approxLengthM(f) : -1 };
    })
    .filter((x) => x.len >= 0)
    .sort((a, b) => b.pri - a.pri || b.len - a.len);
  const dropped = new Set<number>();
  for (const { i } of order) {
    const f = features[i];
    const color = String(f.properties.color ?? '?');
    const cells = sampleCells(f, CELL);
    if (cells.length === 0) continue;
    let hit = 0;
    for (const [gx, gy] of cells) if (neighbourOccupied(occupied, color, gx, gy)) hit++;
    if (hit / cells.length >= 0.7) { dropped.add(i); continue; }
    for (const [gx, gy] of cells) occupied.add(`${color}:${gx}:${gy}`);
  }

  // Pass 2: drop surviving UNNAMED lines that closely shadow a same-colour NAMED survivor.
  const NAMED_CELL = 15; // ~30m tolerance with the 3×3 neighbour check
  const namedCells = new Set<string>();
  for (let i = 0; i < features.length; i++) {
    if (dropped.has(i)) continue;
    const f = features[i];
    const kind = f.properties.kind;
    if ((kind !== 'piste' && kind !== 'connector') || !isNamedRun(f)) continue;
    const color = String(f.properties.color ?? '?');
    for (const [gx, gy] of sampleCells(f, NAMED_CELL)) namedCells.add(`${color}:${gx}:${gy}`);
  }
  for (let i = 0; i < features.length; i++) {
    if (dropped.has(i)) continue;
    const f = features[i];
    const kind = f.properties.kind;
    if ((kind !== 'piste' && kind !== 'connector') || f.properties.custom === true || isNamedRun(f)) continue;
    const color = String(f.properties.color ?? '?');
    const cells = sampleCells(f, NAMED_CELL);
    if (cells.length === 0) continue;
    let hit = 0;
    for (const [gx, gy] of cells) if (neighbourOccupied(namedCells, color, gx, gy)) hit++;
    if (hit / cells.length >= 0.6) dropped.add(i);
  }

  return dropped.size ? features.filter((_, i) => !dropped.has(i)) : features;
}

function approxLengthM(f: PisteFeature): number {
  const c = f.geometry.coordinates as [number, number][];
  let m = 0;
  for (let s = 0; s < c.length - 1; s++) {
    const dx = (c[s + 1][0] - c[s][0]) * Math.cos((c[s][1] * Math.PI) / 180) * 111320;
    const dy = (c[s + 1][1] - c[s][1]) * 110540;
    m += Math.hypot(dx, dy);
  }
  return m;
}

function sampleCells(f: PisteFeature, cell: number): [number, number][] {
  const c = f.geometry.coordinates as [number, number][];
  const cells: [number, number][] = [];
  const seen = new Set<string>();
  const push = (lon: number, lat: number) => {
    const gx = Math.round((lon * Math.cos((lat * Math.PI) / 180) * 111320) / cell);
    const gy = Math.round((lat * 110540) / cell);
    const k = `${gx},${gy}`;
    if (!seen.has(k)) { seen.add(k); cells.push([gx, gy]); }
  };
  for (let s = 0; s < c.length - 1; s++) {
    const [lon1, lat1] = c[s];
    const [lon2, lat2] = c[s + 1];
    const dx = (lon2 - lon1) * Math.cos((lat1 * Math.PI) / 180) * 111320;
    const dy = (lat2 - lat1) * 110540;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / cell));
    for (let t = 0; t <= steps; t++) {
      const u = t / steps;
      push(lon1 + (lon2 - lon1) * u, lat1 + (lat2 - lat1) * u);
    }
  }
  return cells;
}

function neighbourOccupied(occ: Set<string>, color: string, gx: number, gy: number): boolean {
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      if (occ.has(`${color}:${gx + dx}:${gy + dy}`)) return true;
  return false;
}
function splitLifts(geo: GeoFeatureCollection | null): GeoFeatureCollection {
  if (!geo) return EMPTY_FC;
  return { type: 'FeatureCollection', features: geo.features.filter((f) => f.properties.kind === 'lift') };
}
