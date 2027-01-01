import type { LiftType } from '../types/domain.ts';
import type { ListedReviewedEntry } from './listedAssessment.ts';
import { decodeLine } from './polyline.ts';
import type { ReviewedFeature } from './reviewedFeatures.ts';

/** Compact, static form of a reviewed registry. Lines are encoded polylines, simplified to 2 m. */
export type LiftPart = readonly [mapName: string | null, type: LiftType, download: boolean, line: string, way?: number];
export type LiftPin = readonly [
  id: string, area: string, name: string, category: string | null, parts: readonly LiftPart[],
  /** 1: the parts are one service in several mapped ways, pinned by way ID. 'branched': pieces that meet at a station. */
  joined?: 1 | 'branched' | null,
  /** Other rows for this same lift. It closes only while all of them agree. */
  peers?: readonly string[] | null,
  /** Way IDs of other stages with the same map name, each matched to its own row. Only with `joined: 1`. */
  siblings?: readonly number[],
];
export type PisteWay = readonly [id: number, mapName: string | null, mapRef: string | null, line: string, connectorOnly?: 1];
export type PistePin = readonly [
  id: string, area: string, name: string, category: string | null, ways: readonly PisteWay[],
  options?: {
    readonly itinerary?: true; readonly components?: readonly (readonly number[])[];
    /** Same-label ways that belong to another report row, or to none. */
    readonly others?: readonly number[];
    /** Mapped areas with this piste's label; the links the app builds inside them close with it. */
    readonly areas?: readonly (readonly [id: number, mapName: string | null, mapRef: string | null, ring: string])[];
    readonly toleranceM?: number; readonly peers?: readonly string[];
  },
];

export function listedRegistry(lifts: readonly LiftPin[], pistes: readonly PistePin[]): readonly ListedReviewedEntry[] {
  return [
    ...lifts.map(([id, area, name, category, parts, joined, peers, siblings]): ListedReviewedEntry => {
      const source = { id, kind: 'lift' as const, area, name, category };
      if (joined === 'branched') {
        const [[mapName, liftType, download, line, way], ...rest] = parts;
        return { source, feature: {
          kind: 'lift', name: mapName ?? name, liftName: mapName, liftType, download, line: decodeLine(line), liftWayId: way,
          branches: rest.map(part => decodeLine(part[3])),
        } };
      }
      if (joined) {
        return { source, feature: {
          kind: 'lift-ways', liftType: parts[0][1], download: parts[0][2], siblings,
          ways: parts.map(([mapName, , , line, way]) => ({ id: way!, name: mapName, line: decodeLine(line) })),
        } };
      }
      const [feature, ...rest] = parts.map(([mapName, liftType, download, line, way]): ReviewedFeature => ({
        kind: 'lift', name: mapName ?? name, liftName: mapName, liftType, download, line: decodeLine(line), liftWayId: way,
      }));
      return { source, feature, parts: rest, peers: peers ?? undefined };
    }),
    ...pistes.map(([id, area, name, category, ways, options]): ListedReviewedEntry => {
      const pisteRef = ways.find(way => way[2] !== null)?.[2] ?? '';
      return {
        source: { id, kind: 'piste', area, name, category }, peers: options?.peers,
        outlines: options?.areas?.map(([area, mapName, mapRef, ring]) => ({ id: area, name: mapName, ref: mapRef, ring: decodeLine(ring) })),
        feature: {
          kind: 'piste', pisteName: ways.find(way => way[1] !== null)?.[1] ?? '', pisteRef, guardUnnumbered: true,
          exclusiveRef: pisteRef !== '', offPiste: options?.itinerary, components: options?.components,
          outlines: [...options?.others ?? [], ...options?.areas?.map(entry => entry[0]) ?? []], toleranceM: options?.toleranceM,
          ways: ways.map(([way, mapName, mapRef, line, connectorOnly]) => ({
            id: way, pisteName: mapName, pisteRef: mapRef, line: decodeLine(line), connectorOnly: !!connectorOnly || undefined,
          })),
        },
      };
    }),
  ];
}
