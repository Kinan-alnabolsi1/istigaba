// Identity card from the field design: avatar, name, localized role and email.
import type { CurrentUser } from '@istigaba/mobile-auth';
import { Avatar, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ROLE_LABEL_KEY } from '../roleLabel';

export function ProfileInfo({ user }: { user: CurrentUser }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="flex-row items-center gap-4 rounded-lg border border-border bg-card p-4">
      <Avatar name={user.full_name} />
      <View className="flex-1 gap-0.5">
        <Text variant="title-md" className="text-start">
          {user.full_name}
        </Text>
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {t(ROLE_LABEL_KEY[user.role])}
        </Text>
        <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
          {user.email}
        </Text>
      </View>
    </View>
  );
}
