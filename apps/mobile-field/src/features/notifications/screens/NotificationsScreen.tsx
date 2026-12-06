// Field notification centre (FR-011; design 10): navy app bar with "Mark all read", the list newest
// first with pull-to-refresh and the next page on scroll. Tapping a row marks it read (optimistic);
// no screen can open a notification target before S7 (missions, N-G4), so every tap shows a gentle
// in-app notice instead (owner Q5). The list refetches when the tab is focused again and when the
// app returns to the foreground (owner Q4). Empty, loading and error states have no design page
// (S6 plan §5.4, needs review).
import { toFormErrors } from '@istigaba/mobile-auth';
import { Bell, Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { useMessageText } from '../../../lib/messages';
import type { Notification } from '../api/notifications.api';
import { NotificationRow } from '../components/NotificationRow';
import {
  notificationsKeys,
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
        {t('mobile:notifications.fieldEmptyBody')}
      </Text>
    </View>
  );
}

/** Underlined text action on the navy bar (design 10); disabled is muted and not underlined. */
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
      className="min-h-11 justify-center"
    >
      <Text
        variant="label"
        weight={700}
        style={{
          color: disabled ? tokens['field-header-muted'] : tokens['field-header-foreground'],
          textDecorationLine: disabled ? 'none' : 'underline',
        }}
      >
        {t('mobile:notifications.markAllRead')}
      </Text>
    </Pressable>
  );
}

/** Refetches the list when the tab is focused again (the first focus is the initial load). */
function useRefetchOnTabFocus() {
  const queryClient = useQueryClient();
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) {
        void queryClient.refetchQueries({ queryKey: notificationsKeys.list, type: 'active' });
      }
      focusedBefore.current = true;
    }, [queryClient]),
  );
}

export function NotificationsScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const [pulling, setPulling] = useState(false);
  const [notice, setNotice] = useState(false);
  const list = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  useRefetchOnTabFocus();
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
    // Fire and forget: a failed mark read restores the dot. Nothing opens in S6 (missions are S7).
    if (!notification.is_read) markRead.mutate(notification);
    setNotice(true);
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
        {notice ? (
          <FormMessage tone="info" message={t('mobile:notifications.notOpenable')} />
        ) : null}
      </View>
    ) : null;

  return (
    <View className="flex-1 bg-background">
      <AppBar
        title={t('mobile:notifications.title')}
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
