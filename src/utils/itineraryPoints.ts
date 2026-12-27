import type { EdgeStart } from '../routing/routeStart';

export interface OrderedPoint {
  id?: `via-${number}`;
  nodeId: string | null;
  label?: string;
  anchor?: EdgeStart;
}

export type InsertionTarget = 'before-start' | 'after-destination' | 'before-destination' | `before-via-${number}`;

export function insertItineraryPoint(points: readonly OrderedPoint[], target: InsertionTarget, point: OrderedPoint): OrderedPoint[] | null {
  const start = points[0];
  const finish = points.at(-1);
  if (!point.nodeId || !start || !finish || points.length < 2) return null;
  if (point.anchor?.candidate.edge.kind === 'lift' && target !== 'before-start') return null;
  const index = target === 'before-start' ? (start.nodeId && start.anchor?.candidate.edge.kind !== 'lift' ? 0 : -1)
    : target === 'after-destination' ? (finish.nodeId ? points.length : -1)
    : target === 'before-destination' ? points.length - 1
    : points.findIndex(existing => existing.id && `before-${existing.id}` === target);
  if (index < 0) return null;
  return [...points.slice(0, index), point, ...points.slice(index)];
}
