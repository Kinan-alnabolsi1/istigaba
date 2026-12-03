// Language toggle ("عربي | EN") and theme radio group (Monitor/Sun/Moon), side by side, as on the
// login form panel and in the top bar. Preferences persist under istigaba-lang / istigaba-theme.
import { LanguageSwitcher, ThemeSwitcher } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { useLanguageStore } from '../stores/language.store';
import { useThemeStore } from '../stores/theme.store';

export function PreferenceControls() {
  const { t } = useTranslation();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);

  return (
    <div className="flex items-center gap-2">
      <ThemeSwitcher
        value={preference}
        onChange={setPreference}
        labels={{
          label: t('theme:label'),
          system: t('theme:system'),
          light: t('theme:light'),
          dark: t('theme:dark'),
        }}
      />
      <LanguageSwitcher
        value={language}
        onChange={setLanguage}
        labels={{
          label: t('language:label'),
          ar: t('language:ar'),
          en: t('language:en'),
          arShort: t('web:language.arShort'),
          enShort: t('web:language.enShort'),
        }}
      />
    </div>
  );
}
