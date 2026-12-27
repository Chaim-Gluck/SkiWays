import { createElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, type Language } from '../i18n/config';
import { useLanguage } from '../i18n/language-context';
import type { MoreChoice } from './MorePopover';

export function useLanguageChoices(onPick: () => void): MoreChoice[] {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();
  return (Object.keys(LANGUAGES) as Language[]).map(lng => ({
    id: lng,
    label: createElement('bdi', { lang: lng }, LANGUAGES[lng]),
    choice: 'radio',
    checked: lng === language,
    value: lng === language ? t('app.routes.selected') : undefined,
    onClick: () => { if (lng !== language) setLanguage(lng); onPick(); },
  }));
}
