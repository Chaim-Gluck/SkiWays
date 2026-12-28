import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { PisteColor } from '../types/domain';
import { COLOR_HEX } from './navChip';

export interface ColorDistance { color: PisteColor; distanceM: number }

export function PisteDot({ color }: { color?: PisteColor }) {
  return <Box component="span" aria-hidden sx={{
    display: 'inline-block', width: 10, height: 10, flexShrink: 0, borderRadius: '50%',
    bgcolor: color ? COLOR_HEX[color] : 'transparent', border: '1px solid', borderColor: 'text.secondary',
  }} />;
}

export function PisteColors({ colors }: { colors: readonly ColorDistance[] }) {
  const { t, i18n } = useTranslation();
  if (!colors.length) return null;
  const names = colors.map(({ color }) => t(`color.${color}`));
  const parts = new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language, { type: 'unit', style: 'short' })
    .formatToParts(names);
  let colorIndex = 0;
  return <Box component="span">
    {parts.map(part => {
      if (part.type === 'literal') return part.value;
      const { color } = colors[colorIndex++];
      return <Box key={color} component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
        <PisteDot color={color} />{part.value}
      </Box>;
    })}
  </Box>;
}

export function PisteColorMix({ colors, distance }: {
  colors: readonly ColorDistance[];
  distance: (meters: number) => string;
}) {
  const { t } = useTranslation();
  if (!colors.length) return null;
  return (
    <Box>
      <Typography component="h4" variant="subtitle2">{t('iconicDetails.colors')}</Typography>
      <Box aria-hidden sx={{
        display: 'flex', height: 9, borderRadius: 1, overflow: 'hidden', border: '1px solid', borderColor: 'divider', my: 0.5,
      }}>
        {colors.map(({ color, distanceM }) => (
          <Box key={color} sx={{ flexGrow: distanceM, flexBasis: 0, bgcolor: COLOR_HEX[color] }} />
        ))}
      </Box>
      <Box component="ul" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, p: 0, m: 0, listStyle: 'none' }}>
        {colors.map(({ color, distanceM }) => (
          <Typography component="li" variant="caption" key={color} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <PisteDot color={color} />{t(`color.${color}`)} <bdi>{distance(distanceM)}</bdi>
          </Typography>
        ))}
      </Box>
    </Box>
  );
}
