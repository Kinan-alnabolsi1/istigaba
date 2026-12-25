import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type ChatMessage = Schema<'ChatMessageOperations'>;
export const pageSize = 100;
const path = '/operations/reports/{reportId}/chat-messages';

export function readChat(reportId: string, page = 1, after_id?: number) {
  return api.request('get', path, {
    path: { reportId },
    query: { page, per_page: pageSize, ...(after_id === undefined ? {} : { after_id }) },
  });
}

export function sendMessage(reportId: string, message: string) {
  return api.request('post', path, { path: { reportId }, body: { message } });
}
