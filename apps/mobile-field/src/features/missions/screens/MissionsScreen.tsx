// Field missions list (FR-031; designs 02 and 08). Navy app bar with the unit type and name from /me
// and the unit availability chip from the unit read (TB-S7-2, FR-021). Active / History switch
// (TB-S7-3): Active is `active=true`, History is `active=false` (mission_completed + cancelled), each
// on its own query; History is first requested when its tab is opened. The server orders both lists
// (S7-G3: Active by severity then oldest assignment, History newest first) and the app keeps that
// order; the "ordered by severity" note is shown on Active only. The list on screen refetches when the
// tab is focused again, when the app returns to the foreground, on pull-to-refresh and on realtime
// hints (`['missions']`). Loading, empty and error states have no design page (S7 plan §7.3, §12.4).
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
import { UnitAvailabilityChip, useRefetchUnitOnFocus } from '../../unit';
import { MissionCard } from '../components/MissionCard';
import { MissionTabs, type MissionTab } from '../components/MissionTabs';
import { missionsKeys, useActiveMissions, useHistoryMissions } from '../hooks/useMissions';

function EmptyState({ tab }: { tab: MissionTab }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const history = tab === 'history';
  return (
    <View className="items-center gap-2 px-6 py-12">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <FileText size={26} color={tokens['text-secondary']} strokeWidth={2} />
      </View>
      <Text variant="title-sm" className="text-center">
        {t(history ? 'mobile:missions.historyEmptyTitle' : 'mobile:missions.emptyTitle')}
      </Text>
      <Text variant="body" className="text-center" style={{ color: tokens['text-secondary'] }}>
        {t(history ? 'mobile:missions.historyEmptyBody' : 'mobile:missions.emptyBody')}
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

/** Refetches the list on screen when the tab is focused again (the first focus is the initial load). */
function useRefetchOnTabFocus(tab: MissionTab) {
  const queryClient = useQueryClient();
  const focusedBefore = useRef(false);
  // Read at focus time, so switching Active / History does not count as a focus.
  const current = useRef(tab);
  current.current = tab;
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) {
        void queryClient.refetchQueries({
          queryKey: current.current === 'history' ? missionsKeys.history : missionsKeys.active,
          type: 'active',
        });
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
  const [tab, setTab] = useState<MissionTab>('active');
  // History is requested once its tab has been opened, then stays cached like Active.
  const [historyOpened, setHistoryOpened] = useState(false);
  const active = useActiveMissions();
  const history = useHistoryMissions(historyOpened);
  const list = tab === 'history' ? history : active;
  const [pulling, setPulling] = useState(false);
  useRefetchOnTabFocus(tab);
  useRefetchUnitOnFocus();
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.data) ?? [], [list.data]);
  const unit = me.data?.field_unit ?? null;

  const selectTab = (next: MissionTab) => {
    if (next === 'history') setHistoryOpened(true);
    setTab(next);
  };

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

  let empty = <EmptyState tab={tab} />;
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
    <View className="pb-3">
      <MissionTabs
        value={tab}
        activeCount={active.data?.pages[0]?.meta.total}
        onChange={selectTab}
      />
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <AppBar
        title={unit?.name ?? t('mobile:missions.title')}
        overline={unit?.unit_type}
        action={
          <View className="flex-row items-center gap-2">
            <UnitAvailabilityChip />
            <LiveIndicator tone="header" />
          </View>
        }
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
            {tab === 'active' && items.length > 0 ? <OrderNote /> : null}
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
