import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import IconButton from '@mui/material/IconButton';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import TouchAppOutlinedIcon from '@mui/icons-material/TouchAppOutlined';
import LanguageIcon from '@mui/icons-material/Language';
import LightModeIcon from '@mui/icons-material/LightMode';
import LinkIcon from '@mui/icons-material/Link';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import ReplayIcon from '@mui/icons-material/Replay';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import SensorsIcon from '@mui/icons-material/Sensors';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import { useThemeMode } from '../theme-context';
import { useLanguageChoices } from './useLanguageChoices';
import { MorePopover, type MoreChoice } from './MorePopover';

export type MoreDialog = 'liveStatus' | 'links' | 'places' | 'backup' | 'report' | 'about';

interface Props {
  compact: boolean;
  linkCount: number;
  liveStatus?: { enabled: boolean };
  menuId: string;
  anchor: HTMLElement | null;
  appBarMenuOpen: boolean;
  onOpen: (anchor: HTMLElement) => void;
  onClose: () => void;
  voiceGuidance: boolean;
  onVoiceChange: (enabled: boolean) => void;
  onRetryVoice?: () => void;
  terrainTaps?: { enabled: boolean; onToggle: () => void };
  onOpenDialog: (dialog: MoreDialog, anchor: HTMLElement) => void;
}

export function AppBarOverflow({
  compact, linkCount, menuId, anchor, appBarMenuOpen, onOpen, onClose,
  voiceGuidance, onVoiceChange, onRetryVoice, liveStatus, terrainTaps, onOpenDialog,
}: Props) {
  const { t } = useTranslation();
  const { mode, toggle } = useThemeMode();
  const [languageOpen, setLanguageOpen] = useState(false);
  const page = !appBarMenuOpen && anchor ? 'voice' : compact && languageOpen ? 'language' : 'more';
  const close = () => { setLanguageOpen(false); onClose(); };
  const run = (fn: () => void) => () => { close(); fn(); };
  const dialogAction = (dialog: MoreDialog) => () => {
    if (anchor && appBarMenuOpen) {
      close();
      onOpenDialog(dialog, anchor);
    }
  };
  const languages = useLanguageChoices(close);
  const modeLabel = (selected: boolean) => t(selected ? 'common.on' : 'common.off', { defaultValue: selected ? 'On' : 'Off' });
  const voice: MoreChoice = {
    id: 'voice', label: t('nav.voice.label'), icon: <VolumeUpOutlinedIcon fontSize="small" />,
    choice: 'checkbox', checked: voiceGuidance, value: modeLabel(voiceGuidance),
    onClick: () => onVoiceChange(!voiceGuidance),
  };
  const retry: MoreChoice[] = onRetryVoice ? [{
    id: 'retry', label: t('nav.voice.retry'), icon: <ReplayIcon fontSize="small" />, onClick: run(onRetryVoice),
  }] : [];
  const moreItems: MoreChoice[] = [
    voice, ...retry,
    ...(compact ? [
      { id: 'language', label: t('app.languagePicker'), icon: <LanguageIcon fontSize="small" />,
        opens: 'menu' as const, onClick: () => setLanguageOpen(true) },
      { id: 'appearance', label: t(mode === 'dark' ? 'app.themeLight' : 'app.themeDark'),
        icon: mode === 'light' ? <DarkModeIcon fontSize="small" /> : <LightModeIcon fontSize="small" />,
        onClick: run(toggle) },
    ] : []),
    ...(terrainTaps ? [{
      id: 'terrain', label: t('terrain.tapForDetails'), icon: <TouchAppOutlinedIcon fontSize="small" />,
      choice: 'checkbox' as const, checked: terrainTaps.enabled, value: modeLabel(terrainTaps.enabled),
      onClick: terrainTaps.onToggle,
    }] : []),
    ...(liveStatus ? [{
      id: 'live', label: t('liveStatus.title'), icon: <SensorsIcon fontSize="small" />, value: modeLabel(liveStatus.enabled),
      opens: 'dialog' as const, onClick: dialogAction('liveStatus'),
    }] : []),
    { id: 'links', label: t('app.links.title'), icon: <LinkIcon fontSize="small" />,
      value: linkCount || undefined, opens: 'dialog', onClick: dialogAction('links') },
    { id: 'places', label: t('savedPlaces.title'), icon: <BookmarkBorderIcon fontSize="small" />,
      opens: 'dialog', onClick: dialogAction('places') },
    { id: 'backup', label: t('savedData.title'), icon: <SaveOutlinedIcon fontSize="small" />,
      opens: 'dialog', onClick: dialogAction('backup') },
    { id: 'report', label: t('report.title'), icon: <OutlinedFlagIcon fontSize="small" />,
      opens: 'dialog', onClick: dialogAction('report') },
    { id: 'about', label: t('app.about.heading'), icon: <InfoOutlinedIcon fontSize="small" />,
      opens: 'dialog', onClick: dialogAction('about') },
  ];
  const pages = {
    more: { title: t('app.more'), items: moreItems },
    voice: { title: t('nav.voice.settings'), items: [voice, ...retry] },
    language: { title: t('app.languagePicker'), items: languages },
  };

  return (
    <>
      <IconButton onClick={event => { setLanguageOpen(false); onOpen(event.currentTarget); }} aria-label={t('app.more')}
        aria-haspopup="menu" aria-expanded={appBarMenuOpen} aria-controls={appBarMenuOpen ? menuId : undefined}>
        <MoreVertIcon />
      </IconButton>
      <MorePopover id={menuId} page={page} anchor={anchor} {...pages[page]} onClose={close}
        back={page === 'language' ? { label: t('app.backToMore'), onClick: () => setLanguageOpen(false) } : undefined} />
    </>
  );
}
