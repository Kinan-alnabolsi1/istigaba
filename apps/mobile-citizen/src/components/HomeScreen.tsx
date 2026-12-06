// Citizen home (design 01-home): the "Emergency now" SOS banner (S5), the report entries and the active report card.
// The AI assistant (S8) and area alerts (S10) are added by their slices (S3-mobile D2). The notification
// bell (S6 P2, owner Q9) sits at the end of the header, in the home header only.
// Owner decision 6 (S5): while the area alerts card is hidden, the security report card stays full width (until S10).
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Shield,
  Text,
  useLang,
  useTokens,
  type LucideIcon,
} from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { ActiveReportCard } from '../features/my-reports';
import { NotificationBell } from '../features/notifications';
import { SosBanner } from '../features/sos';
import { auth } from '../lib/api';
import { Screen } from './Screen';

function HomeIcon({ icon: Icon, filled = false }: { icon: LucideIcon; filled?: boolean }) {
  const tokens = useTokens();
  return (
    <View
      className={`h-11 w-11 items-center justify-center rounded-md ${filled ? 'bg-primary' : 'bg-surface-tint'}`}
    >
      <Icon
        size={22}
        color={filled ? tokens['primary-foreground'] : tokens['callout-info-fg']}
        strokeWidth={2}
      />
    </View>
  );
}

function EntryCard({
  icon,
  title,
  body,
  onPress,
  row = false,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  onPress: () => void;
  /** Row layout with a trailing chevron (manual report) instead of the stacked card. */
  row?: boolean;
}) {
  const tokens = useTokens();
  const Chevron = useLang() === 'ar' ? ChevronLeft : ChevronRight;
  const copy = (
    <View className={row ? 'flex-1' : 'gap-1'}>
      <Text variant="title-sm" className="text-start">
        {title}
      </Text>
      <Text variant="body" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {body}
      </Text>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={body}
      onPress={onPress}
      className={`w-full rounded-lg border border-border bg-card p-4 ${row ? 'flex-row items-center gap-3' : 'gap-3'}`}
    >
      <HomeIcon icon={icon} />
      {copy}
      {row ? <Chevron size={20} color={tokens['text-secondary']} strokeWidth={2} /> : null}
    </Pressable>
  );
}

export function HomeScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const me = auth.useMe();

  return (
    <Screen>
      <View className="flex-row items-center gap-3">
        <HomeIcon icon={Activity} filled />
        <View className="flex-1">
          <Text
            variant="caption"
            className="text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {t('mobile:reports.home.welcome')}
          </Text>
          {me.data ? (
            <Text variant="title-md" accessibilityRole="header" className="text-start">
              {me.data.full_name}
            </Text>
          ) : null}
        </View>
        <NotificationBell />
      </View>
      <SosBanner />
      <EntryCard
        icon={Shield}
        title={t('mobile:reports.home.securityTitle')}
        body={t('mobile:reports.home.securityBody')}
        onPress={() => router.push({ pathname: '/reports/new', params: { focus: 'security' } })}
      />
      <EntryCard
        row
        icon={Pencil}
        title={t('mobile:reports.home.manualTitle')}
        body={t('mobile:reports.home.manualBody')}
        onPress={() => router.push('/reports/new')}
      />
      <ActiveReportCard />
    </Screen>
  );
}
