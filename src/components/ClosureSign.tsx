import type { SVGProps } from 'react';
import { CLOSURE_BADGE, MAP_INK } from './mapInk';

/** The map's own sign: a red cross for closed, a green tick for marked open. */
export function ClosureSign({ opened = false, ...rest }: { opened?: boolean } & SVGProps<SVGSVGElement>) {
  const { size, radius, ringWidth, crossWidth, fill } = CLOSURE_BADGE;
  const center = size / 2;
  const lo = center - radius / 2;
  const hi = center + radius / 2;
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox={`0 0 ${size} ${size}`} stroke={opened ? MAP_INK.opened.color : MAP_INK.closed.color} {...rest}>
      <circle cx={center} cy={center} r={radius} fill={fill} strokeWidth={ringWidth} />
      <path d={opened ? `M${lo} ${center}L${center - 1.6} ${hi - 1.6}L${hi} ${lo + 2}` : `M${lo} ${lo}L${hi} ${hi} M${hi} ${lo}L${lo} ${hi}`}
        fill="none" strokeWidth={crossWidth} strokeLinecap="round" />
    </svg>
  );
}
