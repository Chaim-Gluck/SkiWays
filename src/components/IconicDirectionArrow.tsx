import RotateLeftIcon from '@mui/icons-material/RotateLeft';
import RotateRightIcon from '@mui/icons-material/RotateRight';
import type { IconicRouteOverview } from '../data/iconicRoutes';

const directionColors = {
  dark: { clockwise: '#ff9c60', counterclockwise: '#65d59d' },
  light: { clockwise: '#b6420b', counterclockwise: '#096644' },
} as const;

export function IconicDirectionArrow({ direction, titleAccess }: {
  direction: IconicRouteOverview['direction'];
  titleAccess?: string;
}) {
  if (direction === 'descent') return null;
  const Arrow = direction === 'clockwise' ? RotateRightIcon : RotateLeftIcon;
  return <Arrow titleAccess={titleAccess} sx={theme => ({
    fontSize: 20, flexShrink: 0, color: directionColors[theme.palette.mode][direction],
  })} />;
}
