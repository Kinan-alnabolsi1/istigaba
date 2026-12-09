// S9 chat test harness: the real chat, tracking and "SOS sent" screens on the in-memory stack of
// ./chat-router (screens below the top stay mounted and lose focus, as in the app), AppState
// events, the chat and report API spies, and contract-shaped data dated relative to the device's
// clock (day separators read "Today" / "Yesterday" from it).
import type { Schema } from '@istigaba/api-types';
import { Text } from '@istigaba/ui';
import { act } from '@testing-library/react-native';
import {
  AppState,
  RefreshControl,
  View,
  type AppStateStatus,
  type RefreshControlProps,
} from 'react-native';
import { ChatScreen } from '../src/features/chat';
import { chatApi, type ChatPage } from '../src/features/chat/api/chat.api';
import { ReportDetailScreen } from '../src/features/my-reports';
import { myReportsApi } from '../src/features/my-reports/api/myReports.api';
import { SosSentScreen } from '../src/features/sos';
import { CHAT_REPORT_ID, chatMessage, type ChatMessageFixture } from './chat-fixtures';
import { RouteIndex, useStack, type Route } from './chat-router';

export type Report = Schema<'CitizenReport'>;

export function chatReport(extra: Partial<Report> = {}): Report {
  return {
    id: CHAT_REPORT_ID,
    source: 'manual',
    report_type: { id: 4, name: 'نشاط مشبوه', category: 'أمن' },
    is_anonymous: true,
    status: 'under_review',
    location_text: 'المزة',
    created_at: new Date().toISOString(),
    description: 'شخص يحاول فتح أبواب السيارات.',
    severity: 'medium',
    location: null,
    timeline: [{ status: 'received', changed_at: new Date().toISOString() }],
    attachments: [],
    ...extra,
  } as Report;
}

/** A local time `daysAgo` days before today, as an ISO string (so the device shows `hh:mm`). */
export function localAt(daysAgo: number, hours: number, minutes: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

/** The design 12 conversation, today, at 18:07–18:10 local time. */
export function todayThread(): ChatMessageFixture[] {
  return [
    chatMessage(101, {
      is_mine: false,
      message: 'استلمنا بلاغك وهو قيد المراجعة. هل ما زال الشخص في المكان؟',
      sent_at: localAt(0, 18, 7),
    }),
    chatMessage(102, {
      is_mine: true,
      message: 'نعم، يقف قرب مدخل البناء منذ نصف ساعة.',
      sent_at: localAt(0, 18, 8),
    }),
    chatMessage(103, {
      is_mine: false,
      message: 'هل يمكنك وصف ملابسه دون الاقتراب منه؟',
      sent_at: localAt(0, 18, 8),
    }),
    chatMessage(104, {
      is_mine: true,
      message: 'سترة سوداء وحقيبة ظهر رمادية.',
      sent_at: localAt(0, 18, 9),
    }),
  ];
}

/** A message from the operations room at a later local time today. */
export const reply = (id: number, message = `رد غرفة العمليات ${id}`) =>
  chatMessage(id, { is_mine: false, message, sent_at: localAt(0, 18, 30) });

/** The citizen's own stored message, as the server echoes it. */
export const mine = (id: number, message: string) =>
  chatMessage(id, { is_mine: true, message, sent_at: localAt(0, 18, 31) });

export interface ChatSpies {
  list: jest.SpyInstance<Promise<ChatPage>, Parameters<typeof chatApi.list>>;
  send: jest.SpyInstance<ReturnType<typeof chatApi.send>, Parameters<typeof chatApi.send>>;
  get: jest.SpyInstance<ReturnType<typeof myReportsApi.get>, Parameters<typeof myReportsApi.get>>;
}

/** Spies on the chat and report API modules (call after resetAll, which restores all mocks). */
export function spyChatApis(report: Report = chatReport()): ChatSpies {
  return {
    list: jest.spyOn(chatApi, 'list'),
    send: jest.spyOn(chatApi, 'send'),
    get: jest.spyOn(myReportsApi, 'get').mockResolvedValue(report),
  };
}

/** The query of every list call, in order. */
export const listQueries = (spies: ChatSpies) => spies.list.mock.calls.map(([, query]) => query);

let appStateListeners: ((state: AppStateStatus) => void)[] = [];

/** Replaces AppState listeners so a test can move the app to the background and back. */
export function captureAppState() {
  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    appStateListeners.push(fn);
    return {
      remove: () => (appStateListeners = appStateListeners.filter((l) => l !== fn)),
    } as never;
  });
}

/** Sends the app to the background or back to the foreground, as the OS does. */
export function emitAppState(state: AppStateStatus) {
  for (const listener of [...appStateListeners]) listener(state);
}

export const appStateListenerCount = () => appStateListeners.length;

/** A promise the test settles by hand, to look at the screen while the request is pending. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * The chat's RefreshControl. React Native's Jest mock renders a bare host element without props and
 * keeps the last mounted instance as `latestRef`, so the pull is driven through that instance.
 */
function refreshControl(): RefreshControlProps | undefined {
  return (RefreshControl as unknown as { latestRef?: { props: RefreshControlProps } }).latestRef
    ?.props;
}

/** Pulls the list to refresh, as the citizen does, and waits for the act to finish. */
export async function pullToRefresh() {
  await act(async () => {
    refreshControl()?.onRefresh?.();
  });
}

/** Whether the pull-to-refresh spinner is showing. */
export const isPullRefreshing = () => refreshControl()?.refreshing === true;

function ScreenFor({ route }: { route: Route }) {
  switch (route.pathname) {
    case '/chat/[reportId]':
      return <ChatScreen />;
    case '/reports/[id]':
      return <ReportDetailScreen />;
    case '/sos/sent/[id]':
      return <SosSentScreen />;
    default:
      return <Text testID={`route-${route.pathname}`}>{route.pathname}</Text>;
  }
}

/**
 * Every screen of the stack, each with its own route index; the ones below the top stay mounted but
 * are hidden from queries (as a covered native screen), so tests only see the top screen.
 */
export function ChatFlowScreens() {
  const stack = useStack();
  return (
    <>
      {stack.map((route, index) => {
        const top = index === stack.length - 1;
        return (
          <RouteIndex.Provider key={route.key} value={index}>
            <View
              style={top ? { flex: 1 } : { display: 'none' }}
              accessibilityElementsHidden={!top}
              importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
            >
              <ScreenFor route={route} />
            </View>
          </RouteIndex.Provider>
        );
      })}
    </>
  );
}
