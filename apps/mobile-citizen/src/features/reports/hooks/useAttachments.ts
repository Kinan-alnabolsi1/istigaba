// Attachments of the open form: pick, check against D-24, remove. Files stay on the device until the
// report is sent; nothing is uploaded before the user presses Send.
import type { Message } from '@istigaba/mobile-auth';
import { useCallback, useRef, useState } from 'react';
import { pickMedia, type MediaKind } from '../../../services/media';
import {
  ATTACHMENT_LIMITS,
  checkAttachment,
  tooManyMessage,
  type LocalAttachment,
} from '../attachment-limits';

export function useAttachments() {
  const [items, setItems] = useState<LocalAttachment[]>([]);
  const [error, setError] = useState<Message | null>(null);
  const counter = useRef(0);

  const add = useCallback(
    async (kind: MediaKind) => {
      setError(null);
      const room = ATTACHMENT_LIMITS.maxCount - items.length;
      if (room <= 0) {
        setError(tooManyMessage());
        return;
      }
      const picked = await pickMedia(kind, room);
      const accepted: LocalAttachment[] = [];
      let refused: Message | null = null;
      for (const file of picked) {
        counter.current += 1;
        const candidate: LocalAttachment = {
          id: `att-${counter.current}`,
          kind,
          uri: file.uri,
          name: file.name,
          mimeType: file.mimeType ?? '',
          size: file.size,
          ...(file.durationMs !== null ? { durationMs: file.durationMs } : {}),
        };
        const problem = checkAttachment(candidate);
        if (problem) refused = problem;
        else if (accepted.length >= room) refused = tooManyMessage();
        else accepted.push(candidate);
      }
      if (accepted.length > 0) setItems((current) => [...current, ...accepted]);
      setError(refused);
    },
    [items.length],
  );

  const remove = useCallback((id: string) => {
    setError(null);
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  return { items, error, add, remove, isFull: items.length >= ATTACHMENT_LIMITS.maxCount };
}
