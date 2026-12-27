import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Link, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { Logo } from './Logo';
import { SHIELD_SLOT } from '../utils/text';
import { PlanRow, PlanRows, type PanelBackAction } from './PlanSurfaces';
import { UtilityDialog } from './UtilityDialog';

/** Author credit links to the profile, independently of the repository's name or visibility. */
const PROFILE_URL = 'https://github.com/Chaim-Gluck';

/** A proper noun, so it is not in the catalogue - it is the same in every language. */
const AUTHOR = 'Chaim Gluck';

interface Props {
  open: boolean;
  onClose: () => void;
  back?: PanelBackAction;
  dir: 'ltr' | 'rtl';
  webVersion?: string;
  centerOnMap?: boolean;
}

export function AboutDialog({ open, onClose, back, dir, webVersion, centerOnMap }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const [page, setPage] = useState<'about' | 'privacy' | 'attribution'>('about');
  const close = () => {
    setPage('about');
    onClose();
  };
  // The name IS the link, so the credit reads as one phrase instead of a name followed by a
  // separate "GitHub" hop. Where the name sits in that phrase differs by language, so the
  // catalogue places it via the slot character and we only split on it - never at a fixed offset.
  const credit = t('app.about.credit', { name: SHIELD_SLOT }).split(SHIELD_SLOT);
  const title = t(page === 'about' ? 'app.about.heading' : page === 'privacy' ? 'app.about.privacy' : 'app.about.attribution');
  const backToAbout = () => setPage('about');
  return (
    <UtilityDialog open={open} id={titleId} title={title} dir={dir} wide={page === 'privacy'} centerOnMap={centerOnMap}
      back={page === 'about' ? back : { label: t('app.about.back'), onClick: backToAbout }}
      heading={page === 'about' ? (
        <Box component="span" sx={{
          display: 'block', '& .logo-pin': { height: 38 }, '& .logo-name': { fontSize: '1.3rem' },
          '& .logo-tag': { fontSize: '0.6rem' },
        }}>
          <Logo className="logo-mark" />
        </Box>
      ) : title} onClose={close}>
      {page === 'privacy' ? (
        <Stack spacing={1}>
          <Box component="iframe" title={title}
            src={`${import.meta.env.BASE_URL}privacy.html${dir === 'rtl' ? '#hebrew' : ''}`}
            sx={{ display: 'block', width: '100%', height: 'min(60dvh, 36rem)', boxSizing: 'border-box',
              border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }} />
        </Stack>
      ) : page === 'attribution' ? (
        <PlanRows>
          <PlanRow label={<Link href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <bdi>© OpenStreetMap</bdi><OpenInNewIcon aria-hidden sx={{ fontSize: 14 }} />
          </Link>} detail={t('app.about.osmData')} />
          <PlanRow label={t('app.about.baseMaps')} detail={t('app.about.baseMapCredits')} />
        </PlanRows>
      ) : (
        <Stack spacing={1.25}>
          <Typography variant="body2">{t('app.about.what')}</Typography>
          <Typography variant="body2" color="text.secondary">{t('app.about.data')}</Typography>
          <Typography variant="body2" color="text.secondary">
            {credit[0]}
            <Link href={PROFILE_URL} target="_blank" rel="noopener noreferrer" dir="ltr" sx={{ fontWeight: 700 }}>
              {AUTHOR}
            </Link>
            {credit[1]}
          </Typography>
          <PlanRows>
            <PlanRow label={t('app.about.privacy')} onClick={() => setPage('privacy')} />
            <PlanRow label={t('app.about.attribution')} onClick={() => setPage('attribution')} />
            <PlanRow label={t(webVersion ? 'app.about.webVersion' : 'app.about.version')}
              trailing={<Typography variant="caption" color="text.secondary" sx={{ textAlign: 'end' }}>
                {webVersion ? <bdi dir="ltr">{webVersion}</bdi> : t('app.about.versionUnavailable')}
              </Typography>} />
          </PlanRows>
        </Stack>
      )}
    </UtilityDialog>
  );
}
