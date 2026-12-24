import { createHash } from 'node:crypto';
import type { GraphEdge } from '../../src/types/domain';

function physicalKey(edge: GraphEdge): string {
  const way = edge.kind === 'lift' ? edge.liftWayId : edge.srcWayId;
  return JSON.stringify([
    edge.kind, edge.from, edge.to, way, edge.liftType, !!edge.isDownload,
    !!edge.area, !!edge.synthetic, !!edge.offPiste, !!edge.skeletonArm, !!edge.spineDuplicate,
    // Generated node ids can be reused at a different location.
    way === undefined || [edge.from, edge.to].some(id => !/^n\d+$/.test(id) || /^n100000000\d{4,}$/.test(id))
      ? edge.geometry.map(({ lon, lat }) => [lon, lat]) : null,
  ]);
}

export function preserveEdgeIds(current: GraphEdge[], previous: GraphEdge[]): GraphEdge[] {
  const old = new Map<string, string[]>();
  const reserved = new Set(previous.map(edge => edge.id));
  for (const edge of previous) {
    const key = physicalKey(edge);
    const group = old.get(key) ?? [];
    group.push(edge.id);
    old.set(key, group);
  }
  const keys = current.map(physicalKey);
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);

  return current.map((edge, i) => {
    const key = keys[i];
    const matches = old.get(key);
    if (matches?.length === 1 && counts.get(key) === 1) return { ...edge, id: matches[0] };
    // Never recycle a sequential id from a retired or split edge.
    const prefix = `w-${createHash('sha256').update(key).digest('hex').slice(0, 20)}`;
    let id = prefix;
    for (let n = 2; reserved.has(id); n++) id = `${prefix}-${n}`;
    reserved.add(id);
    return { ...edge, id };
  });
}
