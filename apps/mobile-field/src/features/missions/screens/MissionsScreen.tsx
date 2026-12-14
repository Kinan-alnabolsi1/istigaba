// Field missions list, Active tab (FR-031; design 02). Navy app bar with the unit type and name from
// /me; the availability chip is not shown until Track A adds a field read of the own unit (owner Q9,
// S7-G1). Active / History switch: History is disabled until Track A defines `active=false` (owner
// Q6, S7-G3). Cards are ordered by severity then oldest assignment, within the loaded pages (owner
// Q8). The list refetches when the tab is focused again, when the app returns to the foreground and
// on pull-to-refresh; there is no polling and no realtime yet (P7, Track A RT-G1..G3).
// Loading, empty and error states have no design page (S7 plan §7.3, needs review).
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FileText, FormMessage, Info, Text, useTokens } from '@istigaba/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { LiveIndicator } from '../../../components/LiveIndicator';
import { auth } from '../../../lib/api';
import { useMessageText } from '../../../lib/messages';
import { MissionCard } from '../components/MissionCard';
import { MissionTabs } from '../components/MissionTabs';
import { sortMissions } from '../format';
import { missionsKeys, useActiveMissions } from '../hooks/useMissions';

function EmptyState() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="items-center gap-2 px-6 py-12">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <FileText size={26} color={tokens['text-secondary']} strokeWidth={2} />
      </View>
      <Text variant="title-sm" className="text-center">
        {t('mobile:missions.emptyTitle')}
      </Text>
      <Text variant="body" className="text-center" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:missions.emptyBody')}
      </Text>
    </View>
  );
}

function OrderNote() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="flex-row items-start gap-2 px-1 pt-1">
      <Info size={18} color={tokens['text-secondary']} strokeWidth={2} />
      <Text
        variant="body"
        className="flex-1 text-start"
        style={{ color: tokens['text-secondary'] }}
      >
        {t('mobile:missions.orderNote')}
      </Text>
    </View>
  );
}

/** Refetches the list when the tab is focused again (the first focus is the initial load). */
function useRefetchOnTabFocus() {
  const queryClient = useQueryClient();
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) {
        void queryClient.refetchQueries({ queryKey: missionsKeys.active, type: 'active' });
      }
      focusedBefore.current = true;
    }, [queryClient]),
  );
}

export function MissionsScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const me = auth.useMe();
  const list = useActiveMissions();
  const [pulling, setPulling] = useState(false);
  const [historyNotice, setHistoryNotice] = useState(false);
  useRefetchOnTabFocus();
  const items = useMemo(
    () => sortMissions(list.data?.pages.flatMap((p) => p.data) ?? []),
    [list.data],
  );
  const unit = me.data?.field_unit ?? null;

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
      <View className="gap-3">
        <FormMessage
          tone="danger"
          title={t('mobile:missions.loadError')}
          message={text(error ?? { key: 'errors:unknown_error' })}
        />
        <Button variant="outline" label={t('common:retry')} onPress={() => void list.refetch()} />
      </View>
    );
  }

  const header = (
    <View className="gap-3 pb-3">
      <MissionTabs
        activeCount={list.data?.pages[0]?.meta.total}
        onHistoryPress={() => setHistoryNotice(true)}
      />
      {historyNotice ? (
        <FormMessage tone="info" message={t('mobile:missions.historyUnavailable')} />
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <AppBar
        title={unit?.name ?? t('mobile:missions.title')}
        overline={unit?.unit_type}
        action={<LiveIndicator tone="header" />}
      />
      <FlatList
        testID="missions-list"
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MissionCard
            mission={item}
            onPress={() =>
              router.push({
                pathname: '/missions/[assignmentId]',
                params: { assignmentId: item.id },
              })
            }
          />
        )}
        ItemSeparatorComponent={() => <View className="h-3" />}
        contentContainerClassName="grow p-4"
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          <View className="gap-3 pt-3">
            {list.isFetchingNextPage ? (
              <Text className="text-center" style={{ color: tokens['text-secondary'] }}>
                {t('mobile:missions.loadingMore')}
              </Text>
            ) : null}
            {items.length > 0 ? <OrderNote /> : null}
          </View>
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshing={pulling}
        onRefresh={() => void refresh()}
      />
    </View>
  );
}
