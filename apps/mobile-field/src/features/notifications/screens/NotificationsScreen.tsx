// Field notification centre (FR-011; design 10): navy app bar with "Mark all read", the list newest
// first with pull-to-refresh and the next page on scroll. Tapping a row marks it read (optimistic).
// S7 P6 (FR-031; owner Q12 while Track A N-G4 is open): an `assignment` notification (a new mission
// or a cancellation, D-22b) opens the unit's newest assignment for its `report_id`; any other type,
// a row without `report_id` or no match shows the gentle in-app notice (owner Q5). Only one lookup
// runs at a time; a failed lookup shows a localized error and opens nothing. The list refetches when
// the tab is focused again and when the app returns to the foreground (owner Q4). Empty, loading,
// error and opening states have no design page (S6 plan §5.4, S7 plan §7.3, needs review).
import { toFormErrors, type Message } from '@istigaba/mobile-auth';
import { Bell, Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { useMessageText } from '../../../lib/messages';
import { findMissionForReport } from '../../missions';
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

type OpenState =
  | { kind: 'idle' }
  | { kind: 'opening' }
  | { kind: 'notOpenable' }
  | { kind: 'failed'; error: Message };

/**
 * Opens the mission behind an `assignment` notification (owner Q12). Only an assignment id returned
 * by the unit's own list for the same `report_id` is ever opened; nothing is opened after unmount.
 */
function useOpenNotification() {
  const router = useRouter();
  const [state, setState] = useState<OpenState>({ kind: 'idle' });
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const open = async (notification: Notification) => {
    if (busy.current) return;
    const reportId = notification.report_id;
    if (notification.type !== 'assignment' || !reportId) {
      setState({ kind: 'notOpenable' });
      return;
    }
    busy.current = true;
    setState({ kind: 'opening' });
    try {
      const assignmentId = await findMissionForReport(reportId);
      if (!mounted.current) return;
      if (assignmentId) {
        setState({ kind: 'idle' });
        router.push({ pathname: '/missions/[assignmentId]', params: { assignmentId } });
      } else {
        setState({ kind: 'notOpenable' });
      }
    } catch (error) {
      if (!mounted.current) return;
      const form = toFormErrors(error, 'other').form;
      setState({ kind: 'failed', error: form ?? { key: 'errors:unknown_error' } });
    } finally {
      busy.current = false;
    }
  };

  return { state, open };
}

export function NotificationsScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const [pulling, setPulling] = useState(false);
  const opener = useOpenNotification();
  const notice = opener.state;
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
    // Fire and forget: a failed mark read restores the dot. The mission lookup runs on its own.
    if (!notification.is_read) markRead.mutate(notification);
    void opener.open(notification);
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
    notice.kind !== 'idle' || markAll.isError ? (
      <View className="gap-2 p-4">
        {markAll.isError ? (
          <FormMessage tone="danger" message={t('mobile:notifications.markAllFailed')} />
        ) : null}
        {notice.kind === 'opening' ? (
          <FormMessage tone="info" message={t('mobile:notifications.opening')} />
        ) : null}
        {notice.kind === 'notOpenable' ? (
          <FormMessage tone="info" message={t('mobile:notifications.notOpenable')} />
        ) : null}
        {notice.kind === 'failed' ? (
          <FormMessage
            tone="danger"
            title={t('mobile:notifications.openFailed')}
            message={text(notice.error)}
          />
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
