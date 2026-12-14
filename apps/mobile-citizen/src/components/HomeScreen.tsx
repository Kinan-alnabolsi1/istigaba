// Citizen home (design 01-home): the "Emergency now" SOS banner (S5), the report entries and the active report card.
// S8 P1 adds the AI assistant card between the security and manual cards. S10 adds the "My area
// alerts" card beside the security report card (two-card row of design 01; S5 owner decision 6 kept
// the security card full width only until S10), with the unread area alerts badge. The notification
// bell (S6 P2, owner Q9) sits at the end of the header, in the home header only.
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Shield,
  Sparkles,
  Text,
  TriangleAlert,
  useLang,
  useTokens,
  type LucideIcon,
} from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useAreaAlertsHomeBadge } from '../features/area-alerts';
import { ActiveReportCard } from '../features/my-reports';
import { NotificationBell } from '../features/notifications';
import { SosBanner } from '../features/sos';
import { auth } from '../lib/api';
import { LiveIndicator } from './LiveIndicator';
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

/** Red count at the end of a stacked card's icon row (design 01); hidden from screen readers. */
function CountBadge({ count }: { count: number }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View
      testID="area-alerts-badge"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className="h-[22px] min-w-[22px] items-center justify-center rounded-full bg-destructive px-1.5"
    >
      <Text variant="micro" weight={700} style={{ color: tokens['destructive-foreground'] }}>
        {count > BADGE_MAX ? t('mobile:areaAlerts.badgeMax') : String(count)}
      </Text>
    </View>
  );
}

const BADGE_MAX = 9;

function EntryCard({
  icon,
  title,
  body,
  onPress,
  row = false,
  half = false,
  badge,
  label,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  onPress: () => void;
  /** Row layout with a trailing chevron (manual report) instead of the stacked card. */
  row?: boolean;
  /** One of two stacked cards side by side (design 01: security + area alerts). */
  half?: boolean;
  /** A count above 0 shows the red badge at the end of the icon row. */
  badge?: number | undefined;
  /** Accessible name when it says more than the title (e.g. the unread count). */
  label?: string | undefined;
  testID?: string | undefined;
}) {
  const tokens = useTokens();
  const rtl = useLang() === 'ar';
  const Chevron = rtl ? ChevronLeft : ChevronRight;
  const showBadge = badge !== undefined && badge > 0;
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
      testID={testID}
      accessibilityLabel={label ?? title}
      accessibilityHint={body}
      onPress={onPress}
      className={`${half ? 'flex-1' : 'w-full'} rounded-lg border border-border bg-card p-4 ${row ? 'flex-row items-center gap-3' : 'gap-3'}`}
    >
      {showBadge ? (
        <View className="flex-row items-start justify-between">
          <HomeIcon icon={icon} />
          <CountBadge count={badge} />
        </View>
      ) : (
        <HomeIcon icon={icon} />
      )}
      {copy}
      {row ? (
        <Chevron
          size={20}
          color={tokens['text-secondary']}
          strokeWidth={2}
          testID={rtl ? 'entry-chevron-left' : 'entry-chevron-right'}
        />
      ) : null}
    </Pressable>
  );
}

export function HomeScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const router = useRouter();
  const me = auth.useMe();
  const alertsBadge = useAreaAlertsHomeBadge();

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
          <LiveIndicator />
        </View>
        <NotificationBell />
      </View>
      <SosBanner />
      {/* Design 01: security report and "My area alerts" side by side (S10 lifts S5 decision 6). */}
      <View className="flex-row items-stretch gap-3">
        <EntryCard
          half
          icon={Shield}
          title={t('mobile:reports.home.securityTitle')}
          body={t('mobile:reports.home.securityBody')}
          onPress={() => router.push({ pathname: '/reports/new', params: { focus: 'security' } })}
        />
        {/* S10 (FR-005, FR-012): opens the Alerts tab; badge = unread area alerts (owner Q2). */}
        <EntryCard
          half
          testID="area-alerts-card"
          icon={TriangleAlert}
          title={t('mobile:areaAlerts.homeTitle')}
          body={t('mobile:areaAlerts.homeBody')}
          badge={alertsBadge}
          label={
            alertsBadge !== undefined && alertsBadge > 0
              ? t('mobile:areaAlerts.homeUnread', { count: alertsBadge })
              : undefined
          }
          onPress={() => router.push('/alerts')}
        />
      </View>
      {/* S8 P1 (FR-013): opens the AI assistant; nothing is requested until the citizen sends. */}
      <EntryCard
        row
        icon={Sparkles}
        title={t('mobile:aiDraft.home.title')}
        body={t('mobile:aiDraft.home.body')}
        onPress={() => router.push('/ai-draft')}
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
