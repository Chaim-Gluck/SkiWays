import type { LivePosition } from '../hooks/useLiveLocation';
import { createLockedNavigator, type LockedTrip } from '../routing/lockedNavigation';
import { createLockedPreview, type PreviewCommand } from '../routing/lockedPreview';

let navigator: ReturnType<typeof createLockedNavigator> | undefined;
let preview: ReturnType<typeof createLockedPreview> | undefined;

export function begin(payload: string): void {
  const trip = JSON.parse(payload) as LockedTrip;
  preview = trip.preview ? createLockedPreview(trip, trip.preview) : undefined;
  navigator = trip.preview ? undefined : createLockedNavigator(trip);
}

export function previewTick(deltaMs: number, now: number, blocked: boolean, voice: boolean,
  command: PreviewCommand | null, factor: number): string {
  if (!preview) throw new Error('Locked Preview has no route');
  return JSON.stringify(preview(deltaMs, now, blocked, voice, command ?? undefined, factor));
}

export function tick(fix: string, now: number, blocked: boolean, expiresAt: number | null): string {
  if (!navigator) throw new Error('Locked navigation has no route');
  return JSON.stringify(navigator(JSON.parse(fix) as LivePosition | null, now, blocked, expiresAt));
}
