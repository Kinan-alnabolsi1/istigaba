// Chat with the operations room (FR-025, design 12), route /chat/[reportId] (owner Q2). Opened from
// report tracking (design 05) and "SOS sent" (design 07); Back returns to that screen.
//
// - Header: "Operations room", "<type> report · #XXXXXXXX", status pill. Anonymous report → the dark
//   banner (FR-009, H1). The report (`getMyReport`) is the source of truth for status and anonymity.
// - Thread: day separators, operations-room bubbles at the start side and the citizen's at the end
//   side, each with its time; older pages, "New messages", pull to refresh (MessageList).
// - Composer: closed report (D-18) → read-only notice + disabled composer, the messages stay. The
//   text is kept after any failure and cleared only once the send is done.
// - Refresh without a timer (P4, owner Q1): see useChatRefresh.
// A missing or malformed id sends no request (plan §7 P2.2).
// No design (needs review): the invalid-link, loading, not-found, load-error, empty, closed, older
// page and "New messages" states, and the line under the composer.
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, KeyboardAvoider, Text, useTokens } from '@istigaba/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Screen } from '../../../components/Screen';
import { useMessageText } from '../../../lib/messages';
import { AnonymityBanner } from '../components/AnonymityBanner';
import { ChatComposer, type ChatComposerProps } from '../components/ChatComposer';
import { ChatHeader } from '../components/ChatHeader';
import { ClosedNotice } from '../components/ClosedNotice';
import { MessageList } from '../components/MessageList';
import type { ChatSendFailure } from '../errors';
import { useChatMessages } from '../hooks/useChatMessages';
import { useChatRealtime } from '../hooks/useChatRealtime';
import { useChatRefresh } from '../hooks/useChatRefresh';
import { useChatReport } from '../hooks/useChatReport';
import { useSendChatMessage } from '../hooks/useSendChatMessage';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The route parameter as a report id, or undefined when it is missing or not a UUID. */
export function parseReportId(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && UUID.test(value) ? value : undefined;
}

/** The line under the composer for a failed send. A closed report has its own notice instead. */
function useFailureStatus(failure: ChatSendFailure | null): ChatComposerProps['status'] {
  const { t } = useTranslation();
  const text = useMessageText();
  if (!failure || failure.kind === 'closed') return undefined;
  if (failure.kind === 'uncertain') return { text: t('mobile:chat.uncertain'), tone: 'info' };
  return { text: text(failure.fieldError ?? failure.message), tone: 'danger' };
}

/**
 * The thread and the composer, once the report and the first page are loaded. It gets the queries
 * from ChatBody instead of subscribing again: a second observer mounting after the first load would
 * make TanStack refetch on mount (one more `after_id` request for nothing).
 */
function ChatThread({
  reportId,
  reportState: { report, canSend, isClosed },
  chat,
  refresh,
}: {
  reportId: string;
  reportState: ReturnType<typeof useChatReport>;
  chat: ReturnType<typeof useChatMessages>;
  refresh: ReturnType<typeof useChatRefresh>;
}) {
  const { t } = useTranslation();
  const sender = useSendChatMessage(reportId);
  const [draft, setDraft] = useState('');

  const closed = isClosed || sender.failure?.kind === 'closed';
  const status = useFailureStatus(sender.failure);

  const send = () => {
    const text = draft;
    sender.send(text, {
      // Cleared only once the message is stored; on any failure the text stays (Q3).
      onSuccess: () => setDraft((current) => (current === text ? '' : current)),
    });
  };

  const onChangeText = (text: string) => {
    setDraft(text);
    // A local or 422 validation message no longer applies once the text changes.
    if (sender.failure?.kind === 'validation') sender.reset();
  };

  return (
    <>
      {report.data?.is_anonymous ? <AnonymityBanner /> : null}
      <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
        <KeyboardAvoider>
          <MessageList
            messages={chat.messages}
            hasOlder={chat.hasOlder}
            isLoadingOlder={chat.isLoadingOlder}
            olderFailed={Boolean(chat.olderError)}
            onLoadOlder={() => void chat.loadOlder()}
            isRefreshing={refresh.isPullRefreshing}
            onRefresh={() => void refresh.onPullToRefresh()}
          />
          {chat.refreshFailed ? (
            <View testID="chat-refresh-error" className="gap-2 px-4 pb-2">
              <FormMessage tone="danger" message={t('mobile:chat.refreshError')} />
              <Button
                variant="outline"
                label={t('mobile:chat.retry')}
                onPress={() => void refresh.onPullToRefresh()}
              />
            </View>
          ) : null}
          {closed ? (
            <View className="px-4 pb-2">
              <ClosedNotice />
            </View>
          ) : null}
          <ChatComposer
            value={draft}
            onChangeText={onChangeText}
            onSend={send}
            editable={canSend && !closed}
            isSending={sender.isSending}
            coolingDown={sender.isCoolingDown}
            status={status}
          />
        </KeyboardAvoider>
      </SafeAreaView>
    </>
  );
}

function ChatBody({ reportId }: { reportId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const tokens = useTokens();
  const text = useMessageText();
  const reportState = useChatReport(reportId);
  const { report } = reportState;
  const chat = useChatMessages(reportId);

  // `refetch` is the query observer's bound method: the same function on every render.
  const { refetch: refetchReportQuery } = report;
  const refetchReport = useCallback(
    () => refetchReportQuery({ cancelRefetch: false }),
    [refetchReportQuery],
  );
  const refresh = useChatRefresh({ refreshThread: chat.refresh, refetchReport });
  const { catchUp, cancelCatchUp } = chat;
  useChatRealtime(chat.accessLost ? null : reportId, () => void catchUp(), cancelCatchUp);

  const header = <ChatHeader report={report.data} onBack={() => router.back()} />;

  const notFound = chat.isNotFound || (report.error as { status?: number } | null)?.status === 404;
  const loadFailed = (chat.query.isError && !chat.query.data) || (report.isError && !report.data);

  let state: ReactNode = null;
  if (notFound) {
    state = <FormMessage tone="info" message={t('mobile:chat.notFound')} />;
  } else if (loadFailed) {
    const error = chat.query.isError && !chat.query.data ? chat.query.error : report.error;
    const message = toFormErrors(error, 'other').form ?? { key: 'errors:unknown_error' };
    state = (
      <View className="gap-3">
        <FormMessage tone="danger" title={t('mobile:chat.loadError')} message={text(message)} />
        <Button
          variant="outline"
          label={t('mobile:chat.retry')}
          onPress={() => {
            if (chat.query.isError) void chat.query.refetch();
            if (report.isError) void report.refetch();
          }}
        />
      </View>
    );
  } else if (!chat.query.data || !report.data) {
    state = (
      <Text className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:chat.loading')}
      </Text>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {header}
      {state ? (
        <Screen header>{state}</Screen>
      ) : (
        <ChatThread reportId={reportId} reportState={reportState} chat={chat} refresh={refresh} />
      )}
    </View>
  );
}

export function ChatScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { reportId: param } = useLocalSearchParams<{ reportId?: string }>();
  const reportId = parseReportId(param);

  if (reportId) return <ChatBody reportId={reportId} />;
  return (
    <View className="flex-1 bg-background">
      <ChatHeader onBack={() => router.back()} />
      <Screen header>
        <FormMessage tone="info" message={t('mobile:chat.invalidLink')} />
      </Screen>
    </View>
  );
}
