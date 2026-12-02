// Arabic / English switch (shared design language with the field app: login top bar and Account).
import type { Language } from '@istigaba/i18n';
import { SegmentedControl } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { useLanguageStore } from '../stores/language.store';

const LANGUAGES: Language[] = ['ar', 'en'];

export function LanguageToggle() {
  const { t } = useTranslation();
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);
  return (
    <SegmentedControl
      label={t('language:label')}
      options={LANGUAGES.map((l) => ({
        value: l,
        label: t(`mobile:profile.languageShort.${l}`),
        accessibilityLabel: t(`language:${l}`),
      }))}
      value={language}
      onChange={setLanguage}
    />
  );
}
