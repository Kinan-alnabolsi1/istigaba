// Pure helpers for the chat thread (docs/plans/S9-mobile.md §7 P1). No React.
//
// The contract lists messages oldest first and `after_id` returns only greater ids; delivery may be
// at-least-once (REALTIME_EVENTS.md §1). So the client keys messages by `id`, never shows one twice
// and keeps them in ascending `id` order. Which field the server orders by is still open (S9-G4); the
// ids are increasing integers, so `id` order is used.
import type { ChatMessage } from './api/chat.api';

/**
 * The union of both lists by `id`, ascending. A message already known is replaced by the incoming
 * copy (the newest server state). Returns `existing` itself when nothing changes.
 */
export function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (incoming.length === 0) return existing;
  const byId = new Map<number, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/** The greatest known id (the `after_id` for catching up), or undefined for an empty chat. */
export function maxId(messages: ChatMessage[]): number | undefined {
  let max: number | undefined;
  for (const { id } of messages) if (max === undefined || id > max) max = id;
  return max;
}

/** The page that holds the newest messages when the chat is listed oldest first. */
export function lastPageFor(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** Only messages of this report: a message of another report is never shown (defensive). */
export function forReport(messages: ChatMessage[], reportId: string): ChatMessage[] {
  return messages.filter((message) => message.report_id === reportId);
}

/**
 * The citizen's message stored after `afterId` with exactly this text, if the thread shows one. Used
 * after an uncertain send (owner Q3): such a message means the server did store it.
 */
export function findStoredMessage(
  messages: readonly ChatMessage[],
  text: string,
  afterId: number | undefined,
): ChatMessage | undefined {
  return messages.find(
    (message) =>
      message.is_mine &&
      (afterId === undefined || message.id > afterId) &&
      message.message === text,
  );
}
