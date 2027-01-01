import type { Schema } from '@istigaba/api-types';
import type { CurrentUser } from '@istigaba/mobile-auth';
import { Avatar, Text, useTokens, Clock, CircleAlert, CircleCheck, Shield } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Image, View } from 'react-native';
import { ROLE_LABEL_KEY } from '../roleLabel';

const styles = {
  approved: [CircleCheck, 'success'],
  pending: [Clock, 'warning'],
  rejected: [CircleAlert, 'danger'],
  legacy: [Shield, 'info'],
} as const;
function StatusBadge({ status }: { status: Schema<'CitizenStatus'>['status'] }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const [Icon, tone] = styles[status];
  const color = tokens[`callout-${tone}-fg`];
  return (
    <View
      className="flex-row items-center self-start gap-1.5 rounded-full px-2.5 py-1"
      style={{ backgroundColor: tokens[`callout-${tone}-bg`] }}
    >
      <Icon size={15} color={color} />
      <Text variant="caption" weight={600} className="shrink text-start" style={{ color }}>
        {t(`common:identity.${status}`)}
      </Text>
    </View>
  );
}
export function ProfileInfo({
  user,
  identity,
}: {
  user: CurrentUser;
  identity: Schema<'CitizenStatus'> | null;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const secondary = { color: tokens['text-secondary'] };
  return (
    <View className="gap-4">
      <View className="flex-row items-center gap-4">
        {identity?.portrait ? (
          <Image
            accessibilityLabel={t('common:identity.portrait')}
            style={{ width: 64, height: 64, borderRadius: 32 }}
            source={{ uri: 'data:image/jpeg;base64,' + identity.portrait }}
          />
        ) : (
          <Avatar name={user.full_name} size={64} />
        )}
        <View className="flex-1 gap-1.5">
          <Text variant="title-md" className="text-start">
            {user.full_name}
          </Text>
          <View className="flex-row flex-wrap items-center gap-2">
            <Text variant="body" style={secondary}>
              {t(ROLE_LABEL_KEY[user.role])}
            </Text>
            {identity ? <StatusBadge status={identity.status} /> : null}
          </View>
        </View>
      </View>
      <View className="gap-2 border-t border-border pt-3">
        {[
          [t('mobile:auth.email'), user.email],
          [
            t('mobile:auth.phone'),
            user.phone !== null ? '\u200e' + user.phone : t('mobile:profile.notSet'),
          ],
        ].map(([label, value]) => (
          <View
            key={label}
            className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1"
          >
            <Text variant="caption" style={secondary}>
              {label}
            </Text>
            <Text
              variant="body"
              weight={500}
              className="shrink"
              style={{ writingDirection: 'ltr' }}
            >
              {value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
