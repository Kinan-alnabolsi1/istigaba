// Identity card (field design language): avatar, name, localized role, email and phone.
import type { CurrentUser } from '@istigaba/mobile-auth';
import { Avatar, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ROLE_LABEL_KEY } from '../roleLabel';

// A left-to-right mark keeps "+963…" in order inside an RTL layout (no reordered "+").
const LRM = '‎';

export function ProfileInfo({ user }: { user: CurrentUser }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const secondary = { color: tokens['text-secondary'] };
  return (
    <View className="flex-row items-center gap-4 rounded-lg border border-border bg-card p-4">
      <Avatar name={user.full_name} />
      <View className="flex-1 gap-0.5">
        <Text variant="title-md" className="text-start">
          {user.full_name}
        </Text>
        <Text variant="caption" className="text-start" style={secondary}>
          {t(ROLE_LABEL_KEY[user.role])}
        </Text>
        <Text variant="caption" className="text-start" style={secondary}>
          {user.email}
        </Text>
        <Text variant="caption" className="text-start" style={secondary}>
          {user.phone !== null ? `${LRM}${user.phone}` : t('mobile:profile.notSet')}
        </Text>
      </View>
    </View>
  );
}
