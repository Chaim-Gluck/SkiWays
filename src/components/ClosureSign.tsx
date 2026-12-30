import type { SVGProps } from 'react';
import Box from '@mui/material/Box';
import DownhillSkiingIcon from '@mui/icons-material/DownhillSkiing';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { GondolaIcon } from './GondolaIcon';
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

/** The start of every row in the Closed tab: what happened, then whether it is a lift or a piste. */
export function ClosureLeading({ kind, sign }: { kind: 'lift' | 'piste'; sign: 'closed' | 'opened' | 'later' }) {
  const Kind = kind === 'lift' ? GondolaIcon : DownhillSkiingIcon;
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
      {sign === 'later' ? <ScheduleIcon aria-hidden sx={{ fontSize: 18, color: 'warning.main' }} /> : <ClosureSign opened={sign === 'opened'} />}
      <Kind aria-hidden sx={{ fontSize: 18, color: 'text.secondary' }} />
    </Box>
  );
}
