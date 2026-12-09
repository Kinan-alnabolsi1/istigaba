// Citizen chat with the operations room (openapi.yaml tag "Live Chat": listMyReportChatMessages,
// sendMyReportChatMessage; FR-025). Own reports only: anything else is 404. Errors reject with the
// shared client's normalized ApiError (see ../errors.ts). No Idempotency-Key: the contract defines
// none for chat (S9-G7), so a send is never retried automatically (plan Q3).
import type { operations, Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type ChatMessage = Schema<'ChatMessageCitizen'>;
export type SendChatMessageBody = Schema<'SendChatMessageRequest'>;
export type ListChatMessagesQuery = NonNullable<
  operations['listMyReportChatMessages']['parameters']['query']
>;

/** One page of the chat, oldest first. `after_id` returns only messages with a greater id. */
export interface ChatPage {
  data: ChatMessage[];
  meta: Schema<'PageMeta'>;
}

export const chatApi = {
  /** GET /me/reports/{reportId}/chat-messages → 200 page (oldest first). */
  list(reportId: string, query: ListChatMessagesQuery = {}): Promise<ChatPage> {
    return api.request('get', '/me/reports/{reportId}/chat-messages', {
      path: { reportId },
      query,
    });
  },

  /**
   * POST /me/reports/{reportId}/chat-messages → 201 stored message. The body is `{ message }` only
   * (`additionalProperties: false`). 409 `report_closed` once the report is closed (D-18), 422 for an
   * invalid message, 429 `rate_limited` with `Retry-After` (NFR-011).
   */
  send(reportId: string, body: SendChatMessageBody): Promise<ChatMessage> {
    return api.request('post', '/me/reports/{reportId}/chat-messages', {
      path: { reportId },
      body: { message: body.message },
    });
  },
};
