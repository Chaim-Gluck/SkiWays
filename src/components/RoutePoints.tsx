import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { bidiName, nameWithoutHeight } from '../utils/format';
import { pinSvg } from './pinGlyphs';

interface RoutePoint { end: 'start' | 'finish' | 'stops'; label: string }

function PointRows({ points, strong }: { points: readonly RoutePoint[]; strong?: boolean }) {
  return (
    <Box component="span" aria-hidden sx={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 1, rowGap: 0.75, alignItems: 'center' }}>
      {points.map(({ end, label }) => [
        end === 'stops' ? <MoreVertIcon key={end} sx={{ fontSize: 18, justifySelf: 'center', color: 'text.secondary' }} />
          : <Box key={`${end}-pin`} component="span" sx={{ lineHeight: 0, justifySelf: 'center' }}
            dangerouslySetInnerHTML={{ __html: pinSvg(end, 0.5, false) }} />,
        <Typography key={`${end}-name`} component="span" variant="body2" sx={{ lineHeight: 1.3, overflowWrap: 'anywhere', fontWeight: strong ? 700 : undefined, color: end === 'stops' ? 'text.secondary' : undefined }}>
          <bdi>{nameWithoutHeight(label)}</bdi>
        </Typography>,
      ])}
    </Box>
  );
}

/** Where the compared routes run, with the same pins as the map. Tapping it goes back to the points. */
export function RoutePoints({ start, finish, stops, onEdit }: { start: string; finish: string; stops: number; onEdit: () => void }) {
  const { t } = useTranslation();
  // Stops are only counted, so they can't push the routes off the screen. The Plan tab lists them.
  const rows: RoutePoint[] = [
    { end: 'start', label: start },
    ...(stops > 0 ? [{ end: 'stops' as const, label: t('app.waypoints.count', { count: stops }) }] : []),
    { end: 'finish', label: finish },
  ];
  return (
    <ButtonBase onClick={onEdit} aria-label={`${rows.map(point => nameWithoutHeight(point.label)).join(', ')}. ${t('picker.change')}`} sx={{
      display: 'flex', width: '100%', textAlign: 'start', gap: 1, px: 1, py: 0.75, mb: 1, minHeight: 44, borderRadius: '9px',
      '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
    }}>
      <PointRows points={rows} />
      <Typography component="span" variant="caption" aria-hidden sx={{ color: 'text.secondary', flexShrink: 0 }}>{t('picker.change')}</Typography>
    </ButtonBase>
  );
}

/** A descent's two ends in the same rows. They are its result, so there is nothing to change. */
export function DescentPoints({ start, finish }: { start: string; finish: string }) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={{ position: 'relative', display: 'flex' }}>
      <Box component="span" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' }}>
        {t('longest.endpoints', { start: bidiName(nameWithoutHeight(start)), finish: bidiName(nameWithoutHeight(finish)) })}
      </Box>
      <PointRows strong points={[{ end: 'start', label: start }, { end: 'finish', label: finish }]} />
    </Box>
  );
}
