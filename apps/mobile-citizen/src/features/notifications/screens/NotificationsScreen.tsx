// Notification centre (FR-011, FR-038; design 08): back header with "Mark all read", the list newest
// first with pull-to-refresh and the next page on scroll. Tapping a row marks it read (optimistic)
// and opens its report, or its area alert (S10 owner Q4); any other row shows a gentle in-app notice
// instead (owner Q5).
// Empty, loading and error states have no design page (S6 plan §5.4, needs review).
import { toFormErrors } from '@istigaba/mobile-auth';
import { Bell, Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';
import { BackHeader } from '../../../components/BackHeader';
import { useMessageText } from '../../../lib/messages';
import type { Notification } from '../api/notifications.api';
import { NotificationRow } from '../components/NotificationRow';
import {
  unreadCount,
  useMarkAllRead,
  useMarkRead,
  useNotifications,
} from '../hooks/useNotifications';

function EmptyState() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="items-center gap-2 px-6 py-12">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <Bell size={26} color={tokens['text-secondary']} strokeWidth={2} />
      </View>
      <Text variant="title-sm" className="text-center">
        {t('mobile:notifications.emptyTitle')}
      </Text>
      <Text variant="body" className="text-center" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:notifications.emptyBody')}
      </Text>
    </View>
  );
}

function MarkAllButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      className="min-h-11 justify-center pe-2"
    >
      <Text
        variant="label"
        weight={700}
        style={{ color: disabled ? tokens['text-disabled'] : tokens.link }}
      >
        {t('mobile:notifications.markAllRead')}
      </Text>
    </Pressable>
  );
}

export function NotificationsScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const [pulling, setPulling] = useState(false);
  const [notice, setNotice] = useState(false);
  const list = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const items = list.data?.pages.flatMap((p) => p.data) ?? [];
  const hasUnread = unreadCount(list.data) > 0 || items.some((n) => !n.is_read);

  const refresh = async () => {
    setPulling(true);
    try {
      await list.refetch();
    } finally {
      setPulling(false);
    }
  };

  const loadMore = () => {
    if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
  };

  const open = (notification: Notification) => {
    // Fire and forget: a failed mark read restores the dot and never blocks opening the report.
    if (!notification.is_read) markRead.mutate(notification);
    if (notification.report_id) {
      setNotice(false);
      router.push({ pathname: '/reports/[id]', params: { id: notification.report_id } });
    } else if (notification.type === 'geographic_alert' && notification.alert_id) {
      // S10 owner Q4: an area alert notification opens its alert.
      setNotice(false);
      router.push({ pathname: '/alerts/[alertId]', params: { alertId: notification.alert_id } });
    } else {
      setNotice(true);
    }
  };

  let empty = <EmptyState />;
  if (list.isPending) {
    empty = (
      <Text className="p-4 text-start" style={{ color: tokens['text-secondary'] }}>
        {t('common:loading')}
      </Text>
    );
  } else if (list.isError && items.length === 0) {
    const error = toFormErrors(list.error, 'other').form;
    empty = (
      <View className="gap-3 p-4">
        <FormMessage
          tone="danger"
          title={t('mobile:notifications.loadError')}
          message={text(error ?? { key: 'errors:unknown_error' })}
        />
        <Button variant="outline" label={t('common:retry')} onPress={() => void list.refetch()} />
      </View>
    );
  }

  const messages =
    notice || markAll.isError ? (
      <View className="gap-2 p-4">
        {markAll.isError ? (
          <FormMessage tone="danger" message={t('mobile:notifications.markAllFailed')} />
        ) : null}
        {notice ? <FormMessage tone="info" message={t('mobile:notifications.noReport')} /> : null}
      </View>
    ) : null;

  return (
    <View className="flex-1 bg-background">
      <BackHeader
        title={t('mobile:notifications.title')}
        onBack={() => router.back()}
        action={
          <MarkAllButton
            disabled={!hasUnread || markAll.isPending}
            onPress={() => markAll.mutate()}
          />
        }
      />
      <FlatList
        testID="notifications-list"
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <NotificationRow notification={item} onPress={() => open(item)} />
        )}
        contentContainerClassName="grow"
        ListHeaderComponent={messages}
        ListEmptyComponent={empty}
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <Text className="p-4 text-center" style={{ color: tokens['text-secondary'] }}>
              {t('mobile:notifications.loadingMore')}
            </Text>
          ) : null
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshing={pulling}
        onRefresh={() => void refresh()}
      />
    </View>
  );
}
