// "My reports" tab (FR-010, design 04): newest first, All / In progress / Closed, pull-to-refresh and
// the next page on scroll. Server data stays in TanStack Query (never copied to a store).
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FileText, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { AppBar } from '../../../components/AppBar';
import { LiveIndicator } from '../../../components/LiveIndicator';
import { useMessageText } from '../../../lib/messages';
import { FilterChips } from '../components/FilterChips';
import { ReportCard } from '../components/ReportCard';
import { useMyReports, type ReportFilter } from '../hooks/useMyReports';

function EmptyState() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View className="items-center gap-2 px-6 py-12">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-muted">
        <FileText size={26} color={tokens['text-secondary']} strokeWidth={2} />
      </View>
      <Text variant="title-sm" className="text-center">
        {t('mobile:reports.list.emptyTitle')}
      </Text>
      <Text variant="body" className="text-center" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:reports.list.emptyBody')}
      </Text>
    </View>
  );
}

export function MyReportsScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const [filter, setFilter] = useState<ReportFilter>('all');
  const [pulling, setPulling] = useState(false);
  const reports = useMyReports(filter);
  const items = reports.data?.pages.flatMap((p) => p.data) ?? [];

  const refresh = async () => {
    setPulling(true);
    try {
      await reports.refetch();
    } finally {
      setPulling(false);
    }
  };

  const loadMore = () => {
    if (reports.hasNextPage && !reports.isFetchingNextPage) void reports.fetchNextPage();
  };

  let empty = <EmptyState />;
  if (reports.isPending) {
    empty = (
      <Text className="p-4 text-start" style={{ color: tokens['text-secondary'] }}>
        {t('common:loading')}
      </Text>
    );
  } else if (reports.isError && items.length === 0) {
    const error = toFormErrors(reports.error, 'other').form;
    empty = (
      <View className="gap-3">
        <FormMessage
          tone="danger"
          title={t('mobile:reports.list.loadError')}
          message={text(error ?? { key: 'errors:unknown_error' })}
        />
        <Button
          variant="outline"
          label={t('mobile:reports.form.retry')}
          onPress={() => void reports.refetch()}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <AppBar title={t('mobile:reports.list.title')} action={<LiveIndicator />} />
      <View className="px-4 pt-4">
        <FilterChips value={filter} onChange={setFilter} />
      </View>
      <FlatList
        testID="my-reports-list"
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ReportCard
            report={item}
            onPress={() => router.push({ pathname: '/reports/[id]', params: { id: item.id } })}
          />
        )}
        contentContainerClassName="grow gap-3 p-4"
        ListEmptyComponent={empty}
        ListFooterComponent={
          reports.isFetchingNextPage ? (
            <Text className="text-center" style={{ color: tokens['text-secondary'] }}>
              {t('mobile:reports.list.loadingMore')}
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
