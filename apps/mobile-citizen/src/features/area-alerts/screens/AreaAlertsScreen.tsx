// "Alerts" tab (FR-012, FR-027; designs 01/04 for the tab, no design for the screen: needs review).
// The location callout, then the alerts newest first with pull to refresh and the next page on scroll.
//
// Refresh without a timer (owner Q9, S6 Q4, S9 Q1):
// 1. opening the tab: the query's own mount fetch;
// 2. the tab regaining focus: `useFocusEffect` below (the first focus is the opening, so nothing more);
// 3. the app back in the foreground: the app-wide focus manager (lib/foregroundRefetch);
// 4. pull to refresh, with its own spinner state.
// Nothing is fetched in the background, and there is no interval.
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { useMessageText } from '../../../lib/messages';
import { AreaAlertCard } from '../components/AreaAlertCard';
import { AreaAlertsEmpty } from '../components/AreaAlertsEmpty';
import { LocationReadinessCallout } from '../components/LocationReadinessCallout';
import { useAreaAlerts } from '../hooks/useAreaAlerts';

export function AreaAlertsScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const list = useAreaAlerts();
  const { alerts, refetch } = list;
  const [pulling, setPulling] = useState(false);

  // A trigger while a fetch is running joins it instead of starting another.
  const refresh = useCallback(() => refetch({ cancelRefetch: false }), [refetch]);

  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedBefore.current) {
        focusedBefore.current = true;
        return;
      }
      void refresh();
    }, [refresh]),
  );

  const pull = async () => {
    setPulling(true);
    try {
      await refresh();
    } finally {
      setPulling(false);
    }
  };

  // A failed next page waits for "Try again": scrolling never retries it in a loop.
  const loadMore = () => {
    if (list.hasNextPage && !list.isFetchingNextPage && !list.isFetchNextPageError) {
      void list.fetchNextPage();
    }
  };

  const errorText = (error: unknown) =>
    text(toFormErrors(error, 'other').form ?? { key: 'errors:unknown_error' });

  let empty = <AreaAlertsEmpty />;
  if (list.isPending) {
    empty = (
      <Text
        testID="area-alerts-loading"
        className="p-4 text-start"
        style={{ color: tokens['text-secondary'] }}
      >
        {t('mobile:areaAlerts.loading')}
      </Text>
    );
  } else if (list.isError && alerts.length === 0) {
    empty = (
      <View testID="area-alerts-error" className="gap-3 p-4">
        <FormMessage
          tone="danger"
          title={t('mobile:areaAlerts.loadError')}
          message={errorText(list.error)}
        />
        <Button variant="outline" label={t('common:retry')} onPress={() => void refresh()} />
      </View>
    );
  }

  const header = (
    <View className="gap-3 p-4">
      <LocationReadinessCallout />
      {list.isRefetchError && alerts.length > 0 ? (
        <View testID="area-alerts-refresh-error" className="gap-2">
          <FormMessage tone="danger" message={t('mobile:areaAlerts.refreshError')} />
          <Button variant="outline" label={t('common:retry')} onPress={() => void refresh()} />
        </View>
      ) : null}
    </View>
  );

  let footer = null;
  if (list.isFetchingNextPage) {
    footer = (
      <Text className="p-4 text-center" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:areaAlerts.loadingMore')}
      </Text>
    );
  } else if (list.isFetchNextPageError) {
    footer = (
      <View testID="area-alerts-more-error" className="gap-2 p-4">
        <FormMessage tone="danger" message={t('mobile:areaAlerts.moreError')} />
        <Button
          variant="outline"
          label={t('common:retry')}
          onPress={() => void list.fetchNextPage()}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <AppBar title={t('mobile:areaAlerts.title')} />
      <FlatList
        testID="area-alerts-list"
        data={alerts}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <AreaAlertCard
              alert={item}
              onPress={() =>
                router.push({ pathname: '/alerts/[alertId]', params: { alertId: item.id } })
              }
            />
          </View>
        )}
        contentContainerClassName="grow"
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshing={pulling}
        onRefresh={() => void pull()}
      />
    </View>
  );
}
