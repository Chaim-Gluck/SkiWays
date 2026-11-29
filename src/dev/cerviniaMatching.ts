import type { GraphEdge, GraphNode, LiftType, ResortGraph } from '../types/domain.ts';
import { liftClosureKey, pisteClosureKey } from '../routing/closures.ts';
import type { PilotRow } from './cerviniaStatus.ts';

export type MatchState = 'exact' | 'review' | 'ambiguous' | 'unmatched' | 'notApplicable' | 'unavailable';
export type MatchReason = 'fullName' | 'alias' | 'numberOnly' | 'nameOnly' | 'typeMismatch'
  | 'unknownType' | 'extent' | 'multiple' | 'notFound' | 'notAlpine' | 'graphUnavailable';
export type CandidateWarning = 'sharedLiftName' | 'sharedRef' | 'fragmented' | 'connectorOnly' | 'plumbing' | 'connectorOwnership';

export interface PilotMapCandidate {
  id: string;
  key: string;
  kind: 'lift' | 'piste';
  name: string;
  ref: string | null;
  label: string;
  liftType?: LiftType;
  edgeCount: number;
  connectorCount: number;
  lowM: number;
  highM: number;
  center: { lon: number; lat: number };
  warnings: CandidateWarning[];
}

export interface PilotMapCatalog {
  available: boolean;
  generatedAt: string | null;
  candidates: PilotMapCandidate[];
}

export interface PilotMapMatch {
  state: MatchState;
  reason: MatchReason;
  candidates: PilotMapCandidate[];
}

type MatchingPoint = GraphNode['point'] & { ele: number };

function normalized(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[\u2010-\u2015]/g, '-')
    .replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
}

function edgeComponents(edges: GraphEdge[]): GraphEdge[][] {
  const adjacent = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    for (const node of [edge.from, edge.to]) {
      const group = adjacent.get(node) ?? [];
      group.push(edge);
      adjacent.set(node, group);
    }
  }
  const seen = new Set<GraphEdge>();
  const components: GraphEdge[][] = [];
  for (const edge of edges) {
    if (seen.has(edge)) continue;
    const component: GraphEdge[] = [];
    const pending = [edge];
    seen.add(edge);
    while (pending.length) {
      const current = pending.pop()!;
      component.push(current);
      for (const node of [current.from, current.to]) {
        for (const next of adjacent.get(node) ?? []) {
          if (!seen.has(next)) { seen.add(next); pending.push(next); }
        }
      }
    }
    components.push(component);
  }
  return components;
}

function describeCandidate(key: string, kind: 'lift' | 'piste', edges: GraphEdge[], nodes: Map<string, MatchingPoint>): PilotMapCandidate {
  const first = kind === 'piste' ? edges.find(edge => edge.pisteRef) ?? edges[0] : edges[0];
  const name = (kind === 'lift' ? first.liftName : first.pisteName) ?? '';
  const ref = kind === 'piste' ? first.pisteRef ?? null : null;
  const nodeIds = [...new Set(edges.flatMap(edge => [edge.from, edge.to]))].sort();
  const points = nodeIds.map(id => nodes.get(id)!);
  const lowM = Math.min(...points.map(point => point.ele));
  const highM = Math.max(...points.map(point => point.ele));
  const minLon = Math.min(...points.map(point => point.lon));
  const maxLon = Math.max(...points.map(point => point.lon));
  const minLat = Math.min(...points.map(point => point.lat));
  const maxLat = Math.max(...points.map(point => point.lat));
  const pistes = edges.filter(edge => edge.kind === 'piste');
  const pisteWays = new Set(pistes.map(edge => edge.srcWayId).filter(id => id != null));
  const warnings: CandidateWarning[] = [];
  if (kind === 'piste') {
    if (!pistes.length) warnings.push('connectorOnly');
    if (edgeComponents(edges).length > 1) warnings.push('fragmented');
    if (edges.some(edge => edge.area || edge.skeletonArm || edge.spineDuplicate)) warnings.push('plumbing');
    if (edges.some(edge => edge.kind === 'connector' && (edge.srcWayId == null || !pisteWays.has(edge.srcWayId)))) {
      warnings.push('connectorOwnership');
    }
  }
  return {
    // UI identity only; node membership separates coincident components. Never persisted.
    id: JSON.stringify([key, first.liftType, nodeIds]),
    key, kind, name, ref, label: [ref, name].filter(Boolean).join(' \u00b7 '),
    liftType: kind === 'lift' ? first.liftType : undefined,
    edgeCount: edges.length, connectorCount: edges.filter(edge => edge.kind === 'connector').length,
    lowM, highM, center: { lon: (minLon + maxLon) / 2, lat: (minLat + maxLat) / 2 }, warnings,
  };
}

export function buildPilotMapCatalog(graph: ResortGraph | null): PilotMapCatalog {
  const unavailable: PilotMapCatalog = { available: false, generatedAt: null, candidates: [] };
  if (!graph || graph.resortId !== 'cervinia-zermatt') return unavailable;
  const nodes = new Map<string, MatchingPoint>();
  for (const node of graph.nodes) {
    const { lon, lat, ele } = node.point;
    if (typeof ele !== 'number' || ![lon, lat, ele].every(Number.isFinite)) return unavailable;
    nodes.set(node.id, { ...node.point, ele });
  }
  const liftGroups = new Map<string, { key: string; edges: GraphEdge[] }>();
  const pistes = new Map<string, GraphEdge[]>();
  for (const edge of graph.edges) {
    if (edge.synthetic || edge.custom) continue;
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) return unavailable;
    if (edge.kind === 'lift') {
      const key = liftClosureKey(edge);
      if (!key) continue;
      const id = JSON.stringify([key, edge.liftType]);
      const group = liftGroups.get(id) ?? { key, edges: [] };
      group.edges.push(edge);
      liftGroups.set(id, group);
    } else {
      const key = pisteClosureKey(edge);
      if (!key || (edge.kind === 'connector' && edge.srcWayId == null)) continue;
      const group = pistes.get(key) ?? [];
      group.push(edge);
      pistes.set(key, group);
    }
  }
  const candidates: PilotMapCandidate[] = [];
  for (const group of liftGroups.values()) {
    for (const component of edgeComponents(group.edges)) {
      candidates.push(describeCandidate(group.key, 'lift', component, nodes));
    }
  }
  for (const [key, edges] of pistes) candidates.push(describeCandidate(key, 'piste', edges, nodes));
  for (const candidate of candidates) {
    if (candidate.kind === 'lift' && candidates.some(other =>
      other !== candidate && other.kind === 'lift' && normalized(other.name) === normalized(candidate.name))) {
      candidate.warnings.push('sharedLiftName');
    }
    if (candidate.kind === 'piste' && candidate.ref && candidates.some(other =>
      other !== candidate && other.kind === 'piste' && other.ref === candidate.ref)) {
      candidate.warnings.push('sharedRef');
    }
  }
  candidates.sort((a, b) => a.id.localeCompare(b.id));
  return { available: true, generatedAt: graph.generatedAt, candidates };
}

interface ReviewAlias {
  sector: string;
  sourceType: string;
  sourceName: string;
  targetKey: string;
}

// Explicit research suggestions, always labelled for review. Never an automatic closure map.
const REVIEW_ALIASES: readonly ReviewAlias[] = [
  { sector: 'CERVINIA IMPIANTI', sourceType: 'TPH', sourceName: 'FU Breuil-Plan Maison', targetKey: 'lift:Plan Maison' },
  { sector: 'CERVINIA IMPIANTI', sourceType: 'TC', sourceName: 'TC Breuil-Plan Maison', targetKey: 'lift:Plan Maison' },
  { sector: 'CERVINIA IMPIANTI', sourceType: 'TR', sourceName: 'Tappeto Plan Maison', targetKey: 'lift:Plan Maison' },
  { sector: 'CERVINIA IMPIANTI', sourceType: 'TPH', sourceName: 'Plateau Rosa', targetKey: 'lift:Funivia del Plateau Rosa' },
  { sector: 'ZERMATT', sourceType: 'TPH', sourceName: 'Trockener steg - Klein Matterhorn', targetKey: 'lift:Trockener Steg - Matterhorn glacier paradise' },
  { sector: 'ZERMATT', sourceType: 'TC', sourceName: '3S Matterhorn Glacier Ride', targetKey: 'lift:Trockener Steg - Klein Matterhorn Glacier Ride' },
  { sector: 'ZERMATT', sourceType: 'TC', sourceName: '3S Matterhorn Glacier Ride II', targetKey: 'lift:Matterhorn Glacier Ride II' },
  { sector: 'ZERMATT', sourceType: 'TSD', sourceName: 'Furggsattel', targetKey: 'lift:Furggsattel Gletscherbahn' },
  { sector: 'ZERMATT', sourceType: 'A', sourceName: '87 Verbindungspist', targetKey: 'piste:87~Verbindungspiste' },
  { sector: 'ZERMATT', sourceType: 'A', sourceName: '88 Testa 2', targetKey: 'piste:88~Testa II' },
  { sector: 'ZERMATT', sourceType: 'A', sourceName: '83 Plateau-Rosa', targetKey: 'piste:83~Plateau Rosa' },
  { sector: 'ZERMATT', sourceType: 'A', sourceName: '84 Ventina Gletscher', targetKey: 'piste:84~Ventina Glacier' },
  { sector: 'ZERMATT', sourceType: 'A', sourceName: '85 Matter Gletscher Paradise', targetKey: 'piste:85~Matterhorn Glacier Paradise' },
];

function sourceLiftTypes(type: string): readonly LiftType[] {
  switch (type) {
    case 'TPH': return ['cable_car'];
    case 'TC': return ['gondola'];
    case 'TSD':
    case 'TS': return ['chair_lift'];
    case 'TR': return ['magic_carpet'];
    case 'TK': return ['t_bar', 'drag_lift', 'platter', 'rope_tow'];
    default: return [];
  }
}

function choose(candidates: PilotMapCandidate[], reason: MatchReason, exact: boolean): PilotMapMatch {
  if (candidates.length > 1) return { state: 'ambiguous', reason: reason === 'fullName' ? 'multiple' : reason, candidates };
  if (!candidates.length) return { state: 'unmatched', reason: 'notFound', candidates };
  const extentUncertain = candidates[0].warnings.some(warning => warning !== 'sharedLiftName');
  return { state: exact && !extentUncertain ? 'exact' : 'review', reason: exact && extentUncertain ? 'extent' : reason, candidates };
}

export function matchPilotRow(row: PilotRow, catalog: PilotMapCatalog): PilotMapMatch {
  if (row.kind === 'piste' && row.sourceType !== 'A') return { state: 'notApplicable', reason: 'notAlpine', candidates: [] };
  if (!catalog.available) return { state: 'unavailable', reason: 'graphUnavailable', candidates: [] };
  const candidates = catalog.candidates.filter(candidate => candidate.kind === row.kind);
  const sourceName = normalized(row.name);
  const types = row.kind === 'lift' ? sourceLiftTypes(row.sourceType) : [];
  if (row.kind === 'lift') {
    const sameName = candidates.filter(candidate => normalized(candidate.name) === sourceName);
    if (sameName.length) {
      if (!types.length) return choose(sameName, 'unknownType', false);
      const typed = sameName.filter(candidate => candidate.liftType && types.includes(candidate.liftType));
      return typed.length ? choose(typed, 'fullName', true) : choose(sameName, 'typeMismatch', false);
    }
  } else {
    const fullName = candidates.filter(candidate =>
      normalized([candidate.ref, candidate.name].filter(Boolean).join(' ')) === sourceName);
    if (fullName.length) return choose(fullName, 'fullName', true);
  }
  const alias = REVIEW_ALIASES.find(alias =>
    alias.sector === row.sector && alias.sourceType === row.sourceType && alias.sourceName === row.name);
  if (alias) {
    const suggested = candidates.filter(candidate => candidate.key === alias.targetKey
      && (row.kind !== 'lift' || (candidate.liftType && types.includes(candidate.liftType))));
    if (suggested.length) return choose(suggested, 'alias', false);
  }
  if (row.kind === 'piste') {
    const parts = row.name.match(/^(\d+(?:\.\d+)?[a-z]?)\s+(.+)$/i);
    const name = normalized(parts?.[2] ?? row.name);
    const sameName = candidates.filter(candidate => candidate.name && normalized(candidate.name) === name);
    if (sameName.length) return choose(sameName, 'nameOnly', false);
    if (parts) return choose(candidates.filter(candidate => candidate.ref === parts[1]), 'numberOnly', false);
  }
  return { state: 'unmatched', reason: 'notFound', candidates: [] };
}
