import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import { alpha } from '@mui/material/styles';
import { optionBPanelPalette } from '../themeStyles';
import type { RouteLabel } from '../types/domain';
import { routeLabelKey } from '../utils/routeLabels';

export function RouteObjectivePills({ labels }: { labels: readonly RouteLabel[] }) {
  const { t } = useTranslation();
  if (!labels.length) return null;

  return (
    <Box component="span" sx={{ display: 'flex', gap: 0.625, flexWrap: 'wrap' }}>
      {labels.map(label => (
        <Chip key={label} component="span" size="small" label={t(routeLabelKey(label))}
          sx={theme => {
            const palette = optionBPanelPalette[theme.palette.mode];
            return {
              height: 24, fontSize: '0.75rem', borderRadius: '999px', fontWeight: 700,
              bgcolor: palette.tint, color: palette.accent,
              border: '1px solid', borderColor: alpha(palette.accent, 0.58),
              '& .MuiChip-label': { px: 1 },
            };
          }} />
      ))}
    </Box>
  );
}
