import type { GraphEdge } from '../types/domain';
import { readSaved, writeSaved } from './savedStorage';

const KEY = (resortId: string) => `skiwaze.customEdges.${resortId}`;

export function loadCustomEdges(resortId: string): GraphEdge[] {
  try {
    const raw = readSaved(KEY(resortId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GraphEdge[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomEdges(resortId: string, edges: GraphEdge[]): void {
  try {
    writeSaved(KEY(resortId), JSON.stringify(edges));
  } catch {
    // ignore quota / private-mode errors
  }
}
