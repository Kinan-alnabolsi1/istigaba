// Account settings list from the field design: unit (read-only, set by the administrator),
// language, theme (required by CLAUDE.md §9; not drawn in the design), edit details and password.
import type { ThemePreference } from '@istigaba/config';
import type { CurrentUser } from '@istigaba/mobile-auth';
import {
  Globe,
  KeyRound,
  SegmentedControl,
  SettingsCard,
  SettingsRow,
  Shield,
  SunMoon,
  UserPen,
} from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { LanguageToggle } from '../../../components/LanguageToggle';
import { useThemeStore } from '../../../stores/theme.store';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];

export function PreferencesSection({ user }: { user: CurrentUser | undefined }) {
  const { t } = useTranslation();
  const router = useRouter();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const unit = user?.field_unit;

  return (
    <SettingsCard>
      {unit ? (
        <SettingsRow
          icon={Shield}
          title={unit.name}
          subtitle={`${unit.unit_type} · ${t('mobile:profile.unitAssignedByAdmin')}`}
        />
      ) : null}
      <SettingsRow
        icon={Globe}
        title={t('language:label')}
        subtitle={t('mobile:profile.languageHint')}
        trailing={<LanguageToggle />}
      />
      <SettingsRow
        icon={SunMoon}
        title={t('theme:label')}
        subtitle={t('mobile:profile.themeHint')}
        footer={
          <SegmentedControl
            label={t('theme:label')}
            options={THEMES.map((p) => ({ value: p, label: t(`theme:${p}`) }))}
            value={preference}
            onChange={setPreference}
            stretch
          />
        }
      />
      {user ? (
        <SettingsRow
          icon={UserPen}
          title={t('mobile:profile.edit')}
          subtitle={t('mobile:profile.editHint')}
          onPress={() => router.push('/profile/edit')}
        />
      ) : null}
      {user ? (
        <SettingsRow
          icon={KeyRound}
          title={t('mobile:profile.changePassword')}
          subtitle={t('mobile:profile.passwordHint')}
          onPress={() => router.push('/profile/password')}
        />
      ) : null}
    </SettingsCard>
  );
}
