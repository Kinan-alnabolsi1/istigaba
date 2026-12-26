// Shared compact controls for the login page, top bar and mobile navigation.
// Preferences persist under istigaba-lang / istigaba-theme.
import { LanguageSwitcher, ThemeSwitcher } from '@istigaba/web-ui';
import { useTranslation } from 'react-i18next';
import { useLanguageStore } from '../stores/language.store';
import { useThemeStore } from '../stores/theme.store';

export function PreferenceControls() {
  const { t, i18n } = useTranslation();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);

  return (
    <div className="inline-flex items-center justify-center gap-1">
      <ThemeSwitcher
        dir={i18n.dir()}
        value={preference}
        onChange={setPreference}
        labels={{
          label: t('theme:label'),
          system: t('theme:system'),
          light: t('theme:light'),
          dark: t('theme:dark'),
        }}
      />
      <span aria-hidden className="h-5 w-px bg-border" />
      <LanguageSwitcher
        value={language}
        onChange={setLanguage}
        labels={{
          label: t('language:label'),
          ar: t('language:ar'),
          en: t('language:en'),
        }}
      />
    </div>
  );
}
