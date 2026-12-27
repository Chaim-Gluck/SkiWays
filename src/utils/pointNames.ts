import type { MeaningfulPoint } from '../types/domain';

export function pointNameForNode(points: readonly MeaningfulPoint[], nodeId: string): string | undefined {
  return points.find(point => point.nodeId === nodeId)?.name;
}
