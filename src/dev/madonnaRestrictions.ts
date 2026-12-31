import type { GraphEdge, GraphNode, ResortGraph } from '../types/domain.ts';
import { haversineM } from '../utils/geo.ts';
import { coincidentPisteGroups } from '../routing/closures';
import { sharedOpenParts } from './sharedParts';
import { assessMadonnaObservation, madonnaReading, madonnaReportLife, settleTraining, type MadonnaPreview, type MadonnaRow } from './madonnaStatus.ts';
import {
  MADONNA_REVIEWED_MAPPINGS, MADONNA_REVIEW_HOLDS,
  type MadonnaReviewedMapping, type MadonnaSourceIdentity,
} from './madonnaReviewedMappings.ts';
import { nextOpening } from './reportLife.ts';
import { resolveReviewedFeature, REVIEWED_GEOMETRY_TOLERANCE_M } from './reviewedFeatures.ts';
import { fetchedTimestamp } from './statusClock.ts';
import { meetsReviewedGrade } from './reviewedPisteGrades';
import { resolveReviewedPartialAccess, resolveReviewedSkiOut, resolveSharedPiste } from './reviewedSharedPistes';

export type MadonnaReviewHold = 'activity' | 'identity' | 'extent' | 'unmapped' | 'grade'
  | 'source-changed' | 'graph-changed' | 'conflict' | 'not-reviewed';

export interface ReviewedMadonnaItem {
  sourceId: string;
  rowIds: readonly string[];
  name: string;
  kind: 'lift' | 'piste';
  edgeIds: readonly string[];
  mappedSectionsOnly?: true;
  state: 'open' | 'closed' | 'partial' | 'unknown';
  restrictedEdgeIds?: readonly string[];
  mappedPartialOpenEdgeIds?: readonly string[];
  inferredSkiOutEdgeIds?: readonly string[];
  inferredPisteAccessEdgeIds?: readonly string[];
  skiOutNeedsReview?: true;
  canShowSharedOpen?: true;
  canShareClosureOverlay?: true;
  hours?: string;
}

export interface MadonnaRoutingAssessment {
  reason: ReturnType<typeof assessMadonnaObservation>['reason'] | 'no-graph';
  sourceAt: null;
  fetchedAt: number | null;
  validUntil: number | null;
  nextOpening?: number | null;
  refreshRecommended: boolean;
  reviewedItems: readonly ReviewedMadonnaItem[];
  unreviewedCount: number;
  heldItems: readonly { sourceId: string; reason: MadonnaReviewHold }[];
  closedEdgeIds: readonly string[];
  closedKeys: readonly string[];
}

function rowId(row: MadonnaSourceIdentity): string {
  return JSON.stringify([row.kind, row.sourceId]);
}

function sameSource(row: MadonnaRow, expected: MadonnaSourceIdentity): boolean {
  return row.id === rowId(expected) && row.sourceId === expected.sourceId && row.kind === expected.kind
    && row.area === expected.area && row.ref === expected.ref && row.name === expected.name
    && row.sourceType === expected.sourceType;
}

function partialRestrictions(
  mapping: MadonnaReviewedMapping, rows: readonly MadonnaRow[], edges: GraphEdge[],
  graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] {
  const rule = mapping.partialOpening;
  if (!rule || !rows.every(row => row.note === rule.note)) return edges;
  const lower = edges.filter(edge => edge.srcWayId === rule.lowerWay);
  const upper = edges.filter(edge => edge.srcWayId !== rule.lowerWay);
  const junctions = new Set(upper.flatMap(edge => [edge.from, edge.to]));
  const border = [...new Set(lower.flatMap(edge => [edge.from, edge.to]))].filter(id => junctions.has(id));
  if (border.length !== 1 || !lower.some(edge => edge.kind === 'piste' && edge.from === border[0])
    || !upper.some(edge => edge.kind === 'piste' && edge.to === border[0])) return edges;
  const point = nodes.get(border[0])!.point;
  if (haversineM(point, { lon: rule.junction[0], lat: rule.junction[1], ele: null }) > REVIEWED_GEOMETRY_TOLERANCE_M
    || !graph.edges.some(edge => edge.from === border[0] && edge.pisteRef === rule.exitRef
      && edge.srcWayId === rule.exitWay
      && edge.kind === 'piste' && !edge.synthetic && !edge.custom && !edge.offPiste && !edge.area
      && !edge.skeletonArm && !edge.spineDuplicate)) return edges;
  return lower;
}

function mapReportedRunOut(
  rule: NonNullable<MadonnaReviewedMapping['reportedRunOut']>,
  edges: readonly GraphEdge[],
  feeder: readonly GraphEdge[],
  nodes: ReadonlyMap<string, GraphNode>,
): string[] {
  const near = (id: string, [lon, lat]: readonly [number, number]) => {
    const node = nodes.get(id);
    return !!node && haversineM(node.point, { lon, lat, ele: null }) <= REVIEWED_GEOMETRY_TOLERANCE_M;
  };
  if (edges.some(edge => edge.kind !== 'piste')) return [];
  const out = new Map(edges.map(edge => [edge.from, edge]));
  const inNodes = new Set(edges.map(edge => edge.to));
  if (out.size !== edges.length || inNodes.size !== edges.length) return [];
  const merge = edges.filter(edge => near(edge.from, rule.junction) && inNodes.has(edge.from)
    && feeder.some(incoming => incoming.kind === 'piste' && incoming.to === edge.from)
    && !feeder.some(onward => onward.from === edge.from));
  if (merge.length !== 1) return [];
  const ids = new Set<string>();
  for (let edge: GraphEdge | undefined = merge[0]; edge; edge = out.get(edge.to)) {
    if (ids.has(edge.id)) return [];
    ids.add(edge.id);
    if (!out.has(edge.to)) return ids.size < edges.length && near(edge.to, rule.end) ? [...ids].sort() : [];
  }
  return [];
}

function flagBlockedLiftExits(
  graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
  items: readonly ReviewedMadonnaItem[], closed: ReadonlySet<string>,
) {
  const outgoing = new Map<string, GraphEdge[]>();
  const byId = new Map<string, GraphEdge>();
  for (const edge of graph.edges) {
    byId.set(edge.id, edge);
    if (edge.routeStartParentId) continue;
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }
  for (const item of items) {
    if (item.kind !== 'lift' || item.state !== 'open') continue;
    if (item.edgeIds.some(id => {
      const lift = byId.get(id);
      if (!lift || lift.isDownload || lift.dropM <= 0 || nodes.get(lift.to)?.kind !== 'lift_station') return false;
      const exits = outgoing.get(lift.to);
      const exit = exits?.[0];
      return exits?.length === 1 && exit?.kind === 'piste' && !exit.synthetic && !exit.custom
        && !exit.offPiste && !exit.area && !exit.skeletonArm && closed.has(exit.id);
    })) item.skiOutNeedsReview = true;
  }
}

interface Registry {
  byId: Map<string, MadonnaReviewedMapping>;
  byOpaqueId: Map<string, MadonnaReviewedMapping>;
}
let registry: Registry | undefined;

function registryForUse(): Registry {
  if (!registry) {
    registry = { byId: new Map(), byOpaqueId: new Map() };
    for (const mapping of MADONNA_REVIEWED_MAPPINGS) for (const row of mapping.rows) {
      registry.byId.set(rowId(row), mapping);
      registry.byOpaqueId.set(row.sourceId, mapping);
    }
  }
  return registry;
}

/**
 * No activation, persistence, fetching or manual-closure merging. The caller must qualify this
 * result again at use time and use it for an arrive-by plan only up to nextOpening.
 */
export function assessMadonnaRouting(
  report: MadonnaPreview | null, graph: ResortGraph | null, nowMs: number,
): MadonnaRoutingAssessment {
  const snapshot = report && { ...report, items: report.items.map(row => settleTraining(row, nowMs, report.pageFetchedAt.pistes)) };
  const clock = assessMadonnaObservation(snapshot, nowMs);
  const liftsAt = snapshot ? fetchedTimestamp(snapshot.pageFetchedAt.lifts) : null;
  const pistesAt = snapshot ? fetchedTimestamp(snapshot.pageFetchedAt.pistes) : null;
  const fetchedAt = liftsAt !== null && pistesAt !== null ? Math.min(liftsAt, pistesAt) : null;
  const life = snapshot && clock.reason === 'ready' ? madonnaReportLife(snapshot) : null;
  const empty: MadonnaRoutingAssessment = {
    ...clock, nextOpening: life && nextOpening(life, nowMs), sourceAt: null, fetchedAt, reviewedItems: [], heldItems: [],
    unreviewedCount: snapshot?.items.length ?? 0, closedEdgeIds: [], closedKeys: [],
  };
  if (!snapshot) return empty;
  if (!graph || graph.resortId !== 'madonna-di-campiglio' || !graph.nodes.length || !graph.edges.length
      || new Set(graph.nodes.map(node => node.id)).size !== graph.nodes.length
      || new Set(graph.edges.map(edge => edge.id)).size !== graph.edges.length
      || graph.nodes.some(node => !node.id) || graph.edges.some(edge => !edge.id)) {
    return {
      ...empty, reason: 'no-graph',
      heldItems: snapshot.items.map(row => ({ sourceId: row.id, reason: 'graph-changed' })),
    };
  }
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const { byId, byOpaqueId } = registryForUse();
  const held = new Map<MadonnaRow, MadonnaReviewHold>();
  const groups = new Map<MadonnaReviewedMapping, MadonnaRow[]>();
  const counts = new Map<string, number>();
  for (const row of snapshot.items) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  for (const row of snapshot.items) {
    // Both claims matter: a forged tuple must not leave the genuine service active beside it.
    const claims = new Set([byId.get(row.id), byOpaqueId.get(row.sourceId)]);
    claims.delete(undefined);
    if (!claims.size) {
      const hold = MADONNA_REVIEW_HOLDS.find(item => rowId(item) === row.id || item.sourceId === row.sourceId);
      // A reference change alone does not turn a known zip line or itinerary into ski terrain.
      const sameActivity = hold?.reason === 'activity' && sameSource({ ...row, ref: hold.ref }, hold);
      held.set(row, hold ? (sameSource(row, hold) || sameActivity ? hold.reason : 'source-changed') : 'not-reviewed');
      continue;
    }
    for (const mapping of claims) {
      if (!mapping) continue;
      const rows = groups.get(mapping) ?? [];
      rows.push(row);
      groups.set(mapping, rows);
    }
  }

  const reviewed: { item: ReviewedMadonnaItem; rows: MadonnaRow[] }[] = [];
  for (const [mapping, rows] of groups) {
    if (rows.some(row => counts.get(row.id) !== 1
        || !mapping.rows.some(expected => sameSource(row, expected)))) {
      for (const row of rows) held.set(row, counts.get(row.id) !== 1 ? 'conflict' : 'source-changed');
      continue;
    }
    const edges = resolveReviewedFeature(mapping.feature, graph, nodes);
    if (!edges?.length || edges.some(edge => edge.area || edge.offPiste || edge.skeletonArm || edge.spineDuplicate)) {
      for (const row of rows) held.set(row, 'graph-changed');
      continue;
    }
    if (mapping.minimumGrade && edges.some(edge => !meetsReviewedGrade(edge.color, mapping.minimumGrade!))) {
      for (const row of rows) held.set(row, 'grade');
      continue;
    }
    // Retained missing metadata is never a vote. One remaining current duplicate can speak alone.
    const current = rows.filter(row => !row.missing);
    const states = current.map(row => madonnaReading(row).state);
    const state = states.length && states.every(value => value === states[0]) ? states[0] : 'unknown';
    if (current.length && state === 'unknown') for (const row of current) held.set(row, 'conflict');
    const first = mapping.rows[0];
    reviewed.push({
      rows,
      item: {
        sourceId: mapping.sourceId, rowIds: rows.map(row => row.id).sort(), kind: first.kind,
        name: first.kind === 'piste' ? `${first.ref} ${first.name}` : first.name,
        edgeIds: edges.map(edge => edge.id).sort(), state,
        ...(first.kind === 'lift' && current[0]?.hours && current.every(row => row.hours === current[0].hours)
          ? { hours: current[0].hours } : {}),
        ...(first.kind === 'piste' && state === 'open' && current.every(row => !row.note?.trim()) ? { canShowSharedOpen: true as const } : {}),
        ...(first.kind === 'piste' && (state === 'closed' || state === 'partial') && current.every(row => {
          const note = row.note?.trim().toLowerCase();
          return !note || (state === 'partial' && note === 'tratto finale chiuso');
        }) ? { canShareClosureOverlay: true as const } : {}),
        ...(mapping.mappedSectionsOnly ? { mappedSectionsOnly: true as const } : {}),
        ...(state === 'partial' ? {
          restrictedEdgeIds: partialRestrictions(mapping, current, edges, graph, nodes).map(edge => edge.id).sort(),
        } : {}),
      },
    });
  }
  // An accidental registry overlap must not let one source close another source's terrain.
  const owners = new Map<string, ReviewedMadonnaItem>();
  const overlapping = new Set<ReviewedMadonnaItem>();
  for (const { item } of reviewed) for (const id of item.edgeIds) {
    const previous = owners.get(id);
    if (previous) { overlapping.add(previous); overlapping.add(item); }
    owners.set(id, item);
  }
  const covered = new Set<MadonnaRow>();
  const reviewedItems = reviewed.filter(({ item, rows }) => {
    if (overlapping.has(item)) {
      for (const row of rows) held.set(row, 'graph-changed');
      return false;
    }
    for (const row of rows) covered.add(row);
    return true;
  }).map(({ item }) => item).sort((a, b) => a.sourceId.localeCompare(b.sourceId));
  const closedByItem = new Map<string, Set<string>>();
  if (clock.reason === 'ready') {
    const items = new Map(reviewedItems.map(item => [item.sourceId, item]));
    const rowsBySource = new Map([...groups].map(([mapping, rows]) => [mapping.sourceId, rows]));
    const byEdgeId = new Map(graph.edges.map(edge => [edge.id, edge]));
    const edgesFor = (record: ReviewedMadonnaItem) => record.edgeIds.map(id => byEdgeId.get(id)!);
    for (const item of reviewedItems) {
      closedByItem.set(item.sourceId, new Set(item.state === 'closed' ? item.edgeIds : item.restrictedEdgeIds));
    }
    for (const [mapping, rows] of groups) {
      const rule = mapping.reportedRunOut;
      const item = items.get(mapping.sourceId);
      if (!rule || item?.state !== 'partial' || !rows.filter(row => !row.missing)
        .every(row => row.note?.trim().toLowerCase() === rule.note)) continue;
      const feeder = items.get(rule.joinsFrom);
      if (feeder?.state !== 'open') continue;
      const openRunOut = mapReportedRunOut(rule, edgesFor(item), edgesFor(feeder), nodes);
      if (!openRunOut.length) continue;
      const remaining = closedByItem.get(item.sourceId)!;
      for (const id of openRunOut) remaining.delete(id);
      item.restrictedEdgeIds = [...remaining].sort();
      item.mappedPartialOpenEdgeIds = openRunOut;
    }
    for (const [mapping] of groups) {
      const rule = mapping.sharedPiste;
      const item = items.get(mapping.sourceId);
      if (!rule || !item || item.state === 'unknown') continue;
      const section = resolveSharedPiste(rule, graph, nodes);
      if (!section || section.some(edge => {
        const owner = owners.get(edge.id);
        return owner && (owner.sourceId !== rule.peerSourceId || overlapping.has(owner));
      })) continue;
      if (item.state === 'closed' || item.state === 'partial') {
        // A report limiting the continuation may also affect its shared start.
        for (const edge of section) closedByItem.get(item.sourceId)!.add(edge.id);
      } else if (items.get(rule.peerSourceId)?.state === 'closed' && section.every(edge =>
        edge.sourcePisteLabel?.pisteRef === rule.section.pisteRef
        && edge.sourcePisteLabel.pisteName === rule.section.pisteName
        && edge.pisteRef === rule.continuation.pisteRef && edge.pisteName === rule.continuation.pisteName)) {
        // Only a positively open continuation lifts the peer's blanket closure on the shared line.
        // A partial note, another source, or a manual closure cannot be cleared by this.
        for (const edge of section) closedByItem.get(rule.peerSourceId)!.delete(edge.id);
      }
    }
    for (const [mapping] of groups) {
      const rule = mapping.inferredSkiOut;
      const piste = items.get(mapping.sourceId);
      if (!rule || piste?.state !== 'open') continue;
      const lift = items.get(rule.liftSourceId);
      const owner = items.get(rule.ownerSourceId);
      if (lift?.kind !== 'lift' || lift.state !== 'open' || owner?.kind !== 'piste'
        || (owner.state !== 'closed' && owner.state !== 'partial')) continue;
      if ([piste, lift].some(item => rowsBySource.get(item.sourceId)?.some(row => !row.missing && row.note?.trim()))) continue;
      // A new or section-specific operator note must be reviewed before narrowing its closure.
      const ownerRows = (rowsBySource.get(owner.sourceId) ?? []).filter(row => !row.missing);
      if (!ownerRows.length || ownerRows.some(row => owner.state === 'closed'
        ? !!row.note?.trim() : row.note?.trim().toLowerCase() !== rule.ownerPartialNote || !rule.ownerPartialNote)) continue;
      const ownerClosures = closedByItem.get(owner.sourceId)!;
      const section = resolveReviewedSkiOut(graph, nodes, rule.branchAt, edgesFor(lift), edgesFor(owner), edgesFor(piste));
      if (!section.length || section.some(edge => !ownerClosures.has(edge.id)
        || [...closedByItem].some(([sourceId, ids]) => sourceId !== owner.sourceId && ids.has(edge.id)))) continue;
      for (const edge of section) ownerClosures.delete(edge.id);
      owner.restrictedEdgeIds = [...ownerClosures].sort();
      piste.inferredSkiOutEdgeIds = section.map(edge => edge.id).sort();
    }
    for (const [mapping, rows] of groups) {
      const rule = mapping.partialAccess;
      const piste = items.get(mapping.sourceId);
      if (!rule || piste?.state !== 'partial' || !rows.filter(row => !row.missing)
        .every(row => row.note?.trim().toLowerCase() === rule.note)) continue;
      const onward = items.get(rule.onwardSourceId);
      if (onward?.kind !== 'piste' || !onward.canShowSharedOpen) continue;
      const section = resolveReviewedPartialAccess(rule, nodes, edgesFor(piste), edgesFor(onward));
      const restricted = closedByItem.get(piste.sourceId)!;
      const sectionIds = new Set(section.map(edge => edge.id));
      if (!section.length || section.some(edge => !restricted.has(edge.id))) continue;
      const sharedIds = new Set(coincidentPisteGroups(graph.edges)
        .filter(group => group.some(edge => sectionIds.has(edge.id))).flatMap(group => group.map(edge => edge.id)));
      const conflicting = [...closedByItem].some(([sourceId, ids]) => sourceId !== piste.sourceId
        && [...ids].some(id => sectionIds.has(id) || sharedIds.has(id)));
      if (conflicting) continue;
      for (const id of sectionIds) restricted.delete(id);
      piste.restrictedEdgeIds = [...restricted].sort();
      piste.inferredPisteAccessEdgeIds = [...sectionIds].sort();
    }
  }
  const closed = new Set([...closedByItem.values()].flatMap(ids => [...ids]));
  if (closed.size) {
    const rowsOf = new Map([...groups].map(([mapping, rows]) => [mapping.sourceId, { mapping, rows: rows.filter(row => !row.missing) }]));
    const parts = sharedOpenParts(graph, reviewedItems.map(item => {
      const { mapping, rows } = rowsOf.get(item.sourceId)!;
      const notes = rows.map(row => row.note?.trim().toLowerCase()).filter(Boolean);
      return {
        ...item, open: item.state === 'open' && !!item.canShowSharedOpen,
        // A note that only names an open section doesn't say the rest is out of use.
        blanket: (item.state === 'closed' || item.state === 'partial') && notes.every(note => note === mapping.reportedRunOut?.note),
      };
    }), closed);
    for (const item of reviewedItems) {
      const open = parts.get(item.sourceId);
      if (!open) continue;
      for (const id of open) { closed.delete(id); closedByItem.get(item.sourceId)?.delete(id); }
      item.restrictedEdgeIds = [...closedByItem.get(item.sourceId) ?? []].sort();
      item.inferredPisteAccessEdgeIds = [...new Set([...item.inferredPisteAccessEdgeIds ?? [], ...open])].sort();
    }
  }
  // "Final section closed" and an open piece lower down: everything above that piece is open too. And the reverse.
  const edgesById = new Map(graph.edges.map(edge => [edge.id, edge]));
  for (const [mapping, rows] of groups) {
    const item = reviewedItems.find(entry => entry.sourceId === mapping.sourceId);
    const notes = new Set(rows.filter(row => !row.missing).map(row => row.note?.trim().toLowerCase()));
    const upward = notes.has('tratto finale chiuso');
    if (item?.state !== 'partial' || notes.size !== 1 || (!upward && !notes.has('tratto iniziale chiuso'))) continue;
    const own = item.edgeIds.map(id => edgesById.get(id)!).filter(edge => edge.kind === 'piste');
    const open = [...item.inferredPisteAccessEdgeIds ?? []];
    for (const id of open) {
      const edge = edgesById.get(id);
      for (const next of own) {
        if ((upward ? next.to === edge?.from : next.from === edge?.to) && closedByItem.get(item.sourceId)?.has(next.id)) {
          closedByItem.get(item.sourceId)!.delete(next.id);
          open.push(next.id);
          if (![...closedByItem.values()].some(ids => ids.has(next.id))) closed.delete(next.id);
        }
      }
    }
    if (!open.length) continue;
    item.restrictedEdgeIds = [...closedByItem.get(item.sourceId) ?? []].sort();
    item.inferredPisteAccessEdgeIds = open.sort();
  }
  if (closed.size) flagBlockedLiftExits(graph, nodes, reviewedItems, closed);
  const closedEdgeIds = [...closed].sort();
  return {
    ...empty, reviewedItems, unreviewedCount: snapshot.items.length - covered.size,
    heldItems: snapshot.items.filter(row => held.has(row)).map(row => ({ sourceId: row.id, reason: held.get(row)! })),
    closedEdgeIds, closedKeys: closedEdgeIds.map(id => `edge:${id}`),
  };
}
