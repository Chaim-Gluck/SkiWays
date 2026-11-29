import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Typography from '@mui/material/Typography';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { bidiName } from '../utils/format';
import type { PilotMapMatch } from './cerviniaMatching';

export function PilotMatchDetails({ sourceName, match }: { sourceName: string; match: PilotMapMatch }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const state = t(`statusPilot.matching.state.${match.state}`);
  if (!match.candidates.length) {
    return (
      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
        {t('statusPilot.matching.result', { state })}
      </Typography>
    );
  }
  return (
    <Box sx={{ mt: 0.5 }}>
      <Button
        size="small" color="inherit" onClick={() => setOpen(value => !value)}
        aria-expanded={open} aria-controls={id}
        aria-label={t('statusPilot.matching.ariaDetails', { name: sourceName, state })}
        endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        sx={{ p: 0, textTransform: 'none', fontSize: '0.75rem', justifyContent: 'flex-start' }}
      >
        {t('statusPilot.matching.details', { state, count: match.candidates.length })}
      </Button>
      <Collapse in={open} id={id}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {t(`statusPilot.matching.reason.${match.reason}`)}
        </Typography>
        {match.candidates.map(candidate => (
          <Box key={candidate.id} sx={{ mt: 0.75, p: 1, border: 1, borderColor: 'divider', borderRadius: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{bidiName(candidate.label)}</Typography>
            {candidate.kind === 'lift' && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t(`liftType.${candidate.liftType ?? 'unknown'}`)}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('statusPilot.matching.elevation', {
                low: bidiName(t('units.m', { value: Math.round(candidate.lowM) })),
                high: bidiName(t('units.m', { value: Math.round(candidate.highM) })),
              })}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('statusPilot.matching.center', {
                value: bidiName(`${candidate.center.lat.toFixed(5)}, ${candidate.center.lon.toFixed(5)}`),
              })}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {t('statusPilot.matching.segments', { edges: candidate.edgeCount, connectors: candidate.connectorCount })}
            </Typography>
            {candidate.warnings.map(warning => (
              <Typography key={warning} variant="caption" sx={{ display: 'block', mt: 0.5, color: 'warning.main' }}>
                {t(`statusPilot.matching.warning.${warning}`)}
              </Typography>
            ))}
          </Box>
        ))}
      </Collapse>
    </Box>
  );
}
