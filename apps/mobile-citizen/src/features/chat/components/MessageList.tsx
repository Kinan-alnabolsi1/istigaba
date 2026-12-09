// The thread of design 12 (FR-025): an inverted FlatList, so the newest message sits just above the
// composer and the chat opens there.
// - Older pages load when the top of the list is reached (`onEndReached` of an inverted list), with a
//   line at the top while loading or after a failure (no design, needs review).
// - Scroll position: older pages are added above what is shown, so nothing moves. A new message keeps
//   the citizen where they are while they read older messages (`maintainVisibleContentPosition`);
//   near the newest message the list follows it (owner Q6).
// - "New messages" (Q6, no design, needs review): shown when a newer message arrives while the citizen
//   is away from the newest message; pressing it scrolls down to it.
// - Pull to refresh catches up with `after_id` (P4). In an inverted list the pull is at the newest
//   end of the thread.
import { Button, ChevronDown, Text, useTokens } from '@istigaba/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { ChatMessage } from '../api/chat.api';
import { chatRows, type ChatRow } from '../rows';
import { maxId } from '../thread';
import { DaySeparator } from './DaySeparator';
import { MessageBubble } from './MessageBubble';

/** Within this distance (dp) of the newest message the list follows new messages. */
export const NEAR_NEWEST = 80;

export interface MessageListProps {
  /** Ascending by id, no duplicates. */
  messages: ChatMessage[];
  hasOlder: boolean;
  isLoadingOlder: boolean;
  olderFailed: boolean;
  onLoadOlder: () => void;
  isRefreshing: boolean;
  onRefresh: () => void;
}

function renderRow({ item }: { item: ChatRow }) {
  return item.type === 'day' ? (
    <DaySeparator day={item.day} iso={item.iso} />
  ) : (
    <MessageBubble message={item.message} />
  );
}

const keyOf = (row: ChatRow) => row.key;

export function MessageList({
  messages,
  hasOlder,
  isLoadingOlder,
  olderFailed,
  onLoadOlder,
  isRefreshing,
  onRefresh,
}: MessageListProps) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const list = useRef<FlatList<ChatRow>>(null);
  // Newest first for the inverted list.
  const rows = useMemo(() => chatRows(messages).reverse(), [messages]);

  const nearNewest = useRef(true);
  const [showNewMessages, setShowNewMessages] = useState(false);

  // A newer message while the citizen reads older ones → "New messages". The citizen's own message
  // (just sent) brings the list back to the newest message instead.
  const newest = maxId(messages);
  const previousNewest = useRef(newest);
  useEffect(() => {
    const before = previousNewest.current;
    previousNewest.current = newest;
    if (before === undefined || newest === undefined || newest <= before) return;
    const latest = messages[messages.length - 1];
    if (latest?.is_mine) {
      list.current?.scrollToOffset({ offset: 0, animated: true });
      nearNewest.current = true;
      setShowNewMessages(false);
    } else if (!nearNewest.current) {
      setShowNewMessages(true);
    }
  }, [newest, messages]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    // Inverted: offset 0 is the newest message.
    const near = event.nativeEvent.contentOffset.y <= NEAR_NEWEST;
    nearNewest.current = near;
    if (near) setShowNewMessages(false);
  }, []);

  const jumpToNewest = useCallback(() => {
    list.current?.scrollToOffset({ offset: 0, animated: true });
    nearNewest.current = true;
    setShowNewMessages(false);
  }, []);

  const loadOlder = useCallback(() => {
    if (hasOlder && !isLoadingOlder && !olderFailed) onLoadOlder();
  }, [hasOlder, isLoadingOlder, olderFailed, onLoadOlder]);

  // Rendered at the top of the inverted list.
  const top = isLoadingOlder ? (
    <View testID="chat-loading-older" className="flex-row items-center justify-center gap-2 py-2">
      <ActivityIndicator color={tokens['text-secondary']} />
      <Text variant="caption" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:chat.loadingOlder')}
      </Text>
    </View>
  ) : olderFailed ? (
    <View testID="chat-older-error" className="items-center gap-2 py-2">
      <Text variant="caption" style={{ color: tokens['danger-text'] }}>
        {t('mobile:chat.olderError')}
      </Text>
      <Button variant="outline" label={t('mobile:chat.retry')} onPress={onLoadOlder} />
    </View>
  ) : null;

  return (
    <View className="flex-1">
      <FlatList
        ref={list}
        testID="chat-list"
        inverted
        data={rows}
        keyExtractor={keyOf}
        renderItem={renderRow}
        initialNumToRender={20}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.5}
        ListFooterComponent={top}
        ListEmptyComponent={
          <Text
            testID="chat-empty"
            variant="body"
            className="py-8 text-center"
            style={{ color: tokens['text-secondary'] }}
          >
            {t('mobile:chat.empty')}
          </Text>
        }
        maintainVisibleContentPosition={{
          minIndexForVisible: 0,
          autoscrollToTopThreshold: NEAR_NEWEST,
        }}
        onScroll={onScroll}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="grow gap-3 p-4"
        refreshControl={
          <RefreshControl
            testID="chat-refresh"
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            colors={[tokens.primary]}
            tintColor={tokens.primary}
          />
        }
      />
      {showNewMessages ? (
        <Pressable
          testID="chat-new-messages"
          accessibilityRole="button"
          accessibilityLabel={t('mobile:chat.newMessages')}
          onPress={jumpToNewest}
          className="absolute bottom-3 min-h-11 flex-row items-center gap-1.5 self-center rounded-full px-4"
          style={{ backgroundColor: tokens.primary }}
        >
          <ChevronDown size={18} color={tokens['primary-foreground']} strokeWidth={2} />
          <Text variant="caption" weight={700} style={{ color: tokens['primary-foreground'] }}>
            {t('mobile:chat.newMessages')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
