import type { GraphEdge, ResortGraph, TextRef } from '../types/domain.ts';
import { isMappedSkiOutEdge } from './skiOutPrefix';

/** Canonical closure key for a piste (ref + name so different runs sharing a ref stay distinct). */
export function pisteClosureKey(edge: Pick<GraphEdge, 'pisteRef' | 'pisteName'>): string | null {
  const ref = edge.pisteRef;
  const name = edge.pisteName;
  if (ref && name) return `piste:${ref}~${name}`;
  if (name) return `piste:${name}`;
  if (ref) return `piste:${ref}`;
  return null;
}

/** Canonical closure key for a lift. */
export function liftClosureKey(edge: GraphEdge): string | null {
  return edge.liftName ? `lift:${edge.liftName}` : null;
}

/**
 * All closure keys that identify an edge. Marking any of these keys "closed" removes
 * this edge from routing. Every edge also has an `edge:<id>` key so unnamed segments can
 * still be closed individually.
 */
export function edgeClosureKeys(edge: GraphEdge): string[] {
  const keys: string[] = [`edge:${edge.id}`];
  if (!edge.custom && !edge.synthetic && edge.legacyClosureKeys) keys.push(...edge.legacyClosureKeys);
  if (edge.routeStartParentId) keys.push(`edge:${edge.routeStartParentId}`);
  if (edge.kind === 'lift') {
    const k = liftClosureKey(edge);
    if (k) keys.push(k);
  }
  // Real piste flats/reverse traverses keep their source-way identity even when typed connector.
  if (edge.kind === 'piste' || (edge.kind === 'connector' && edge.srcWayId != null && !edge.custom)) {
    const k = pisteClosureKey(edge);
    if (k) keys.push(k);
    // A reviewed display label must not clear a closure saved under the original label.
    const original = edge.sourcePisteLabel && pisteClosureKey(edge.sourcePisteLabel);
    if (original && original !== k) keys.push(original);
  }
  return keys;
}

/** Resolve human closure keys to the set of edge ids they close. */
export function resolveClosedEdgeIds(graph: ResortGraph, closedKeys: Iterable<string>): Set<string> {
  const closed = new Set(closedKeys);
  const ids = new Set<string>();
  if (closed.size === 0) return ids;
  for (const e of graph.edges) {
    if (edgeClosureKeys(e).some((k) => closed.has(k))) ids.add(e.id);
  }
  return ids;
}

/** Combined lon/lat geometry of every edge a closure key affects (for locating on the map). */
export function geometryForClosure(graph: ResortGraph, key: string): [number, number][] {
  const coords: [number, number][] = [];
  for (const e of graph.edges) {
    if (edgeClosureKeys(e).includes(key)) {
      for (const p of e.geometry) coords.push([p.lon, p.lat]);
    }
  }
  return coords;
}

export function coincidentPisteGroups(edges: readonly GraphEdge[]): GraphEdge[][] {
  const groups = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    if (!isMappedSkiOutEdge(edge) || edge.srcWayId == null || !edge.color || edge.color === 'unknown'
      || edge.geometry.length < 2 || !pisteClosureKey(edge)) continue;
    const key = JSON.stringify([edge.from, edge.to, edge.color, edge.geometry.map(p => [p.lon, p.lat])]);
    const group = groups.get(key);
    if (group) group.push(edge);
    else groups.set(key, [edge]);
  }
  return [...groups.values()].filter(group => new Set(group.map(pisteClosureKey)).size > 1
    && new Set(group.map(edge => edge.srcWayId)).size > 1);
}

interface SharedClosureDisplay {
  manualKeys: readonly string[];
  reportedOpenEdgeIds: ReadonlySet<string>;
  shareableClosedEdgeIds: ReadonlySet<string>;
}

/** A closed stretch as the map draws it. */
export interface ClosedLine { key: string; kind: 'piste' | 'lift' | 'connector'; color?: GraphEdge['color']; label?: string; coords: [number, number][] }

/** One polyline per affected edge. An eligible open twin affects only display, never routing. */
export function closedGeometries(
  graph: ResortGraph, closedKeys: Iterable<string>, shared?: SharedClosureDisplay,
): [number, number][][] {
  return closedLines(graph, closedKeys, shared).map(line => line.coords);
}

export function closedLines(
  graph: ResortGraph, closedKeys: Iterable<string>, shared?: SharedClosureDisplay,
): ClosedLine[] {
  const closed = resolveClosedEdgeIds(graph, closedKeys);
  if (closed.size === 0) return [];
  if (shared?.reportedOpenEdgeIds.size && shared.shareableClosedEdgeIds.size) {
    const manual = resolveClosedEdgeIds(graph, shared.manualKeys);
    for (const group of coincidentPisteGroups(graph.edges)) {
      if (group.some(edge => manual.has(edge.id) || (closed.has(edge.id) && !shared.shareableClosedEdgeIds.has(edge.id)))) continue;
      const open = group.filter(edge => !closed.has(edge.id) && shared.reportedOpenEdgeIds.has(edge.id));
      for (const edge of group) {
        if (closed.has(edge.id) && open.some(peer => peer.srcWayId !== edge.srcWayId
          && pisteClosureKey(peer) !== pisteClosureKey(edge))) closed.delete(edge.id);
      }
    }
  }
  return graph.edges.filter(edge => closed.has(edge.id) && edge.geometry.length >= 2)
    .map(edge => ({
      key: [edge.kind === 'lift' ? liftClosureKey(edge) : pisteClosureKey(edge), edge.color].join('|'),
      kind: edge.kind, color: edge.color, label: edge.kind === 'lift' ? edge.liftName : edge.pisteRef, coords: edge.geometry.map(p => [p.lon, p.lat]),
    }));
}

/**
 * Human label for a closure key, as a catalogue key + params. The run/lift name inside it is
 * never translated; only the "Lift:" / "Run:" prefix is.
 */
export function closureLabel(key: string): TextRef {
  if (key.startsWith('lift:')) return { key: 'closure.lift', params: { name: key.slice(5) } };
  if (key.startsWith('piste:')) return { key: 'closure.run', params: { piste: key.slice(6).replace('~', ' \u00b7 ') } };
  return { key: 'closure.segment' };
}

/** One closable named lift or run, for the Closed panel's pickers. */
export interface ClosableItem {
  key: string;
  kind: 'lift' | 'piste';
  /** Display text: the OSM name, prefixed by the run's ref where it has one. Never translated. */
  label: string;
  color?: GraphEdge['color'];
  liftType?: GraphEdge['liftType'];
}

/** A closed list row: one lift or piste, or the closed part of a piste, which can be several pieces. */
export interface ClosureRow { key: string; keys: string[]; part?: ClosableItem }

export function closureRows(keys: readonly string[], parts: ReadonlyMap<string, ClosableItem>): ClosureRow[] {
  const rows: ClosureRow[] = [];
  const byPiste = new Map<string, ClosureRow>();
  for (const key of keys) {
    const part = parts.get(key);
    const known = part && byPiste.get(part.key);
    if (known) { known.keys.push(key); continue; }
    const row: ClosureRow = { key, keys: [key], ...(part && { part }) };
    if (part) byPiste.set(part.key, row);
    rows.push(row);
  }
  return rows;
}

/**
 * Every named lift and run in the graph, as closure keys the user can pick directly.
 *
 * Before this, the only way to close something was to route through it and click the sign on the
 * step - so a skier who already knew a lift was shut had to first plan a route over it, and a run
 * that no route happened to use could not be closed at all.
 *
 * Deliberately excludes **synthetic** edges as a *source* of names: those are links the app
 * invented (snap, rescue, ski-out, skeleton arms), not terrain anyone signposted, and offering them
 * as closable would present the app's own plumbing as if it were a run. A name that also exists on
 * a real edge still appears, and closing it still closes the synthetic copies, because
 * `resolveClosedEdgeIds` matches on the key rather than on this list.
 */
export function closableItems(graph: ResortGraph): ClosableItem[] {
  const byKey = new Map<string, ClosableItem>();
  for (const e of graph.edges) {
    if (e.synthetic || e.custom) continue;
    if (e.kind === 'lift') {
      const key = liftClosureKey(e);
      if (key && !byKey.has(key)) byKey.set(key, { key, kind: 'lift', label: e.liftName!, liftType: e.liftType });
    } else if (e.kind === 'piste') {
      const key = pisteClosureKey(e);
      if (!key) continue;
      // A run split across ways can carry the colour on one piece and not another, so fill in a
      // colour we learn later rather than trusting whichever edge we met first.
      const seen = byKey.get(key);
      if (seen) { if (!seen.color && e.color) seen.color = e.color; continue; }
      const label = e.pisteRef && e.pisteName ? `${e.pisteRef} \u00b7 ${e.pisteName}` : (e.pisteName ?? e.pisteRef!);
      byKey.set(key, { key, kind: 'piste', label, color: e.color });
    }
  }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...byKey.values()].sort((a, b) => collator.compare(a.label, b.label));
}
