import { SNAKE_FACTOR } from '../config/speedModel';
import type { Route } from '../types/domain';

export type PreviewLeg = Pick<Route['legs'][number], 'kind' | 'color' | 'durationS'>;
type SkiColor = keyof typeof SNAKE_FACTOR;

export function previewPace(leg: PreviewLeg | undefined, rem: { distM: number; timeS: number } | undefined,
  trueMps: Readonly<Record<SkiColor, number>>) {
  const color = leg?.kind === 'piste' ? leg.color : null;
  if (color && color !== 'unknown') {
    return { advanceMps: trueMps[color] / SNAKE_FACTOR[color], displayMps: trueMps[color] };
  }
  const pace = rem && rem.timeS > 0 ? rem.distM / rem.timeS : 8;
  return { advanceMps: pace, displayMps: pace };
}

export function nextPreviewSkip(transitions: readonly { s: number; lenM: number }[], s: number, preview: boolean,
  lastBoundary = -1): { target: number; boundary: number } | null {
  if (!preview) {
    const devStep = transitions.find(tr => tr.s - Math.min(50, tr.lenM) > s + 1);
    return devStep ? { target: devStep.s - Math.min(50, devStep.lenM), boundary: devStep.s } : null;
  }
  // Rhino can retain a loop-local const across iterations. Find the boundary before computing its lead-in.
  const step = transitions.find(tr => tr.lenM > 0 && tr.s > s && tr.s > lastBoundary);
  if (!step) return null;
  const target = step.s - Math.min(50, step.lenM / 2, (step.s - s) / 2);
  return target > s ? { target, boundary: step.s } : null;
}
