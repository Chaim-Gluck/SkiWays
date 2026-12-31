import type { PisteColor } from '../types/domain';

/** Easiest to hardest. */
export const BAND_COLORS = ['green', 'blue', 'red', 'black'] as const;
export type BandColor = (typeof BAND_COLORS)[number];

/**
 * The preferred colours after the maximum difficulty changes. Lowering it drops what is above. Raising it
 * extends the band only when the hardest colour allowed so far was preferred; an easier taste stays.
 */
export function preferredForMax(preferred: readonly PisteColor[], from: PisteColor, to: BandColor): PisteColor[] {
  const selected = BAND_COLORS.flatMap((color, i) => preferred.includes(color) ? [i] : []);
  if (!selected.length) return [...preferred];
  const ceiling = BAND_COLORS.indexOf(to);
  const raised = ceiling > BAND_COLORS.findIndex(color => color === from);
  const last = raised && preferred.includes(from) ? ceiling : Math.min(selected[selected.length - 1], ceiling);
  return BAND_COLORS.slice(Math.min(selected[0], ceiling), last + 1);
}
