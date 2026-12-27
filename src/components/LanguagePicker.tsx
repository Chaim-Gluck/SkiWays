import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Tooltip } from '@mui/material';
import LanguageIcon from '@mui/icons-material/Language';
import { MorePopover } from './MorePopover';
import { useLanguageChoices } from './useLanguageChoices';

/** Keep the desktop language control one click away and readable from either language. */
export function LanguagePicker() {
  const { t } = useTranslation();
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  const items = useLanguageChoices(close);
  const title = t('app.languagePicker');
  return (
    <>
      <Tooltip title={title}>
        <IconButton onClick={event => setAnchor(event.currentTarget)} aria-label={title} aria-haspopup="menu"
          aria-expanded={Boolean(anchor)} aria-controls={anchor ? menuId : undefined}>
          <LanguageIcon />
        </IconButton>
      </Tooltip>
      <MorePopover id={menuId} page="language" title={title} anchor={anchor} items={items} onClose={close} />
    </>
  );
}
