import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import Popover from '@mui/material/Popover';
import Typography from '@mui/material/Typography';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import CloseIcon from '@mui/icons-material/Close';
import type { ResortIndexEntry } from '../data/resortData';
import { useLanguage } from '../i18n/language-context';
import { countryCode, flagDataUrl } from '../utils/flags';

interface Props {
  resorts: ResortIndexEntry[] | null;
  selected?: ResortIndexEntry;
  onSelect: (id: string) => void;
}

export function ResortPicker({ resorts, selected, onSelect }: Props) {
  const { t } = useTranslation();
  const { rtl } = useLanguage();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const id = useId();
  const close = () => setAnchor(null);
  const groups = useMemo(() => {
    const byCountry = new Map<string, ResortIndexEntry[]>();
    for (const resort of resorts ?? []) {
      for (const country of new Set(resort.country.split('/').map(name => name.trim()))) {
        const entries = byCountry.get(country) ?? [];
        entries.push(resort);
        byCountry.set(country, entries);
      }
    }
    return [...byCountry].sort(([a], [b]) => a.localeCompare(b)).map(([name, entries]) => ({
      name, entries: entries.sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }, [resorts]);
  const label = selected?.shortName ?? selected?.name;
  const fieldLabel = t('app.resort.picker');
  const title = t('app.resort.choose');
  return (
    <>
      <Box sx={{
        position: 'relative', flex: '1 1 auto', minWidth: { xs: 88, sm: 170 }, maxWidth: 280,
        '& button:not(:disabled):hover + fieldset': { borderColor: 'text.primary' },
        '& button:disabled': { color: 'text.disabled' },
        '& button.Mui-focusVisible + fieldset, & button[aria-expanded="true"] + fieldset': {
          borderColor: 'primary.main', color: 'primary.main', borderWidth: 2,
        },
      }}>
        <ButtonBase
          id="resort-picker"
          disabled={!groups.length}
          onClick={event => setAnchor(event.currentTarget)}
          aria-label={selected ? `${title}: ${selected.name}` : title}
          aria-haspopup="dialog" aria-expanded={!!anchor} aria-controls={anchor ? id : undefined}
          sx={{ width: '100%', minHeight: 40, px: 1.75, paddingInlineEnd: 0.75, gap: 0.5, borderRadius: 1, justifyContent: 'space-between' }}
        >
          <Box component="bdi" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', typography: 'body1' }}>
            {label ?? '\u00a0'}
          </Box>
          <ArrowDropDownIcon aria-hidden sx={{ flexShrink: 0, color: 'action.active', transform: anchor ? 'rotate(180deg)' : undefined }} />
        </ButtonBase>
        <Box component="fieldset" aria-hidden="true" sx={{
          position: 'absolute', inset: '-5px 0 0', m: 0, px: 1, minWidth: 0, pointerEvents: 'none',
          border: 1, borderColor: 'divider', borderRadius: 1, color: 'text.secondary',
        }}>
          <Box component="legend" sx={{ px: 0.625, fontSize: '0.75rem', lineHeight: '11px', whiteSpace: 'nowrap' }}>{fieldLabel}</Box>
        </Box>
      </Box>
      <Popover
        open={!!anchor} anchorEl={anchor} onClose={close} marginThreshold={8}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: {
          id, role: 'dialog', 'aria-modal': true, 'aria-labelledby': `${id}-title`,
          sx: { width: 292, maxWidth: 'calc(100vw - 16px)', maxHeight: 'min(540px, calc(100dvh - 80px))',
            border: 1, borderColor: 'divider', borderRadius: 2, boxShadow: 6 },
        } }}
      >
        <Box dir={rtl ? 'rtl' : 'ltr'} sx={{
          position: 'sticky', top: 0, zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 0.5, px: 1.25, py: 0.25, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider',
        }}>
          <Typography id={`${id}-title`} component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>{title}</Typography>
          <IconButton aria-label={t('common.close')} onClick={close} autoFocus size="small" sx={{ width: 40, height: 40 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Box dir="ltr" sx={{ px: 1, pb: 1 }}>
          {groups.map(({ name, entries }) => (
            <Box component="section" key={name} aria-label={name}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 0.75, py: 0.75 }}>
                <Box component="img" src={flagDataUrl(countryCode(name))} alt=""
                  sx={{ width: 20, height: 14, borderRadius: 0.5, flexShrink: 0 }} />
                <Typography component="h3" variant="caption" color="text.secondary" sx={{ fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase' }}>
                  <bdi>{name}</bdi>
                </Typography>
              </Box>
              <List disablePadding sx={{ bgcolor: 'action.hover', borderRadius: 1.5, overflow: 'hidden' }}>
                {entries.map((resort, index) => {
                  const current = selected?.id === resort.id;
                  return (
                    <ListItem key={resort.id} disablePadding divider={index < entries.length - 1}>
                      <ListItemButton component="button" type="button" selected={current} aria-current={current || undefined}
                        onClick={() => { close(); onSelect(resort.id); }}
                        sx={{ width: '100%', minHeight: 44, px: 1.25, gap: 0.75 }}>
                        <Typography component="span" variant="body2" sx={{ flex: 1, minWidth: 0, textAlign: 'start', fontWeight: 700 }}>
                          <bdi>{resort.name}</bdi>
                        </Typography>
                        {current ? <Chip label={t('app.resort.current')} size="small" variant="outlined" color="primary" sx={{ height: 21 }} />
                          : <Box component="span" aria-hidden="true" sx={{
                            flexShrink: 0, color: 'text.secondary', fontSize: 11, fontWeight: 400, lineHeight: 1,
                          }}>&rsaquo;</Box>}
                      </ListItemButton>
                    </ListItem>
                  );
                })}
              </List>
            </Box>
          ))}
        </Box>
      </Popover>
    </>
  );
}
