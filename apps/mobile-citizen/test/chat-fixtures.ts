// S9 P0: contract-shaped chat fixtures (openapi.yaml ChatMessageCitizen, PageMeta). Tests use these,
// never Prism's generated placeholders (S9 plan §4, S9-G2): ids rise with time, both sender roles,
// two days, a 4000-character message and mixed Arabic/English text.
import type { Schema } from '@istigaba/api-types';

export type ChatMessageFixture = Schema<'ChatMessageCitizen'>;

export const CHAT_REPORT_ID = '7d1c2b8e-4a5b-4c6d-8e7f-90a1b2c3d4e5';

const YESTERDAY = '2026-12-08';
const TODAY = '2026-12-09';

/** One message; `id` decides the order (oldest first in the contract). */
export function chatMessage(
  id: number,
  extra: Partial<ChatMessageFixture> = {},
): ChatMessageFixture {
  const mine = extra.is_mine ?? id % 2 === 0;
  return {
    id,
    report_id: CHAT_REPORT_ID,
    sender_role: mine ? 'citizen' : 'operations_room',
    is_mine: mine,
    message: mine ? `رسالة المواطن ${id}` : `رسالة غرفة العمليات ${id}`,
    sent_at: `${TODAY}T18:${String(id % 60).padStart(2, '0')}:00Z`,
    ...extra,
  };
}

/** The conversation of design 12: the operations room asks, the citizen answers, over two days. */
export const thread: ChatMessageFixture[] = [
  chatMessage(101, {
    message: 'استلمنا بلاغك وهو قيد المراجعة. هل ما زال الشخص في المكان؟',
    sent_at: `${YESTERDAY}T18:07:00Z`,
  }),
  chatMessage(102, {
    message: 'نعم، يقف قرب مدخل البناء منذ نصف ساعة.',
    sent_at: `${YESTERDAY}T18:08:00Z`,
  }),
  chatMessage(103, {
    message: 'Can you describe his clothes? هل يمكنك وصف ملابسه؟',
    sent_at: `${TODAY}T18:08:00Z`,
  }),
  chatMessage(104, { message: 'سترة سوداء وحقيبة ظهر رمادية.', sent_at: `${TODAY}T18:09:00Z` }),
];

/** The longest message the contract accepts (`maxLength: 4000`). */
export const longMessage = 'ب'.repeat(4000);

export function chatPage(
  data: ChatMessageFixture[],
  meta: Partial<Schema<'PageMeta'>> = {},
): { data: ChatMessageFixture[]; meta: Schema<'PageMeta'> } {
  return { data, meta: { page: 1, per_page: 100, total: data.length, ...meta } };
}
