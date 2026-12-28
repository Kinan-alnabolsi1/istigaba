// Attachments of the open form: pick or record, check against D-24, remove. Files stay on the device
// until the report is sent; nothing is uploaded before the user presses Send.
// Voice notes are recorded by the app, so the form owns their files (plan §E): a refused or removed
// note is deleted at once, and the rest after a successful send or when the form is left. After a
// failed send they are kept so the user can retry.
import type { Message } from '@istigaba/mobile-auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteRecording,
  VOICE_NOTE_EXTENSION,
  VOICE_NOTE_MIME_TYPE,
  type VoiceRecording,
} from '../../../services/audio';
import { pickMedia, type MediaKind } from '../../../services/media';
import {
  ATTACHMENT_LIMITS,
  checkAttachment,
  pickFailedMessage,
  tooManyMessage,
  type LocalAttachment,
  unreadableMessage,
} from '../attachment-limits';

const deleteVoiceNotes = (items: readonly LocalAttachment[]) => {
  for (const item of items) if (item.kind === 'audio') deleteRecording(item.uri);
};

export function useAttachments() {
  const [items, setItems] = useState<LocalAttachment[]>([]);
  const [error, setError] = useState<Message | null>(null);
  const counter = useRef(0);
  const voiceCounter = useRef(0);
  const itemsRef = useRef<LocalAttachment[]>([]);
  /** Blocks opening a second picker before the first one has answered. */
  const picking = useRef(false);

  const update = useCallback((next: LocalAttachment[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  // Leaving the form without sending: no recording stays on the device.
  useEffect(() => () => deleteVoiceNotes(itemsRef.current), []);

  const add = useCallback(
    async (kind: MediaKind) => {
      if (picking.current) return;
      setError(null);
      const room = ATTACHMENT_LIMITS.maxCount - itemsRef.current.length;
      if (room <= 0) {
        setError(tooManyMessage());
        return;
      }
      picking.current = true;
      const picked = await pickMedia(kind, room).finally(() => {
        picking.current = false;
      });
      if (picked.status === 'canceled') return;
      if (picked.status === 'failed') {
        setError(pickFailedMessage());
        return;
      }
      const accepted: LocalAttachment[] = [];
      let refused: Message | null = picked.unreadable > 0 ? unreadableMessage() : null;
      for (const file of picked.files) {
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
      if (accepted.length > 0) update([...itemsRef.current, ...accepted]);
      setError(refused);
    },
    [update],
  );

  /** Takes over a finished recording; a refused one is deleted at once. */
  const addRecording = useCallback(
    (recording: VoiceRecording) => {
      counter.current += 1;
      const candidate: LocalAttachment = {
        id: `att-${counter.current}`,
        kind: 'audio',
        uri: recording.uri,
        name: `voice-note-${voiceCounter.current + 1}.${VOICE_NOTE_EXTENSION}`,
        mimeType: VOICE_NOTE_MIME_TYPE,
        size: recording.size,
        durationMs: recording.durationMs,
      };
      const problem =
        checkAttachment(candidate) ??
        (itemsRef.current.length >= ATTACHMENT_LIMITS.maxCount ? tooManyMessage() : null);
      if (problem) {
        deleteRecording(recording.uri);
        setError(problem);
        return false;
      }
      voiceCounter.current += 1;
      update([...itemsRef.current, candidate]);
      setError(null);
      return true;
    },
    [update],
  );

  const remove = useCallback(
    (id: string) => {
      setError(null);
      const item = itemsRef.current.find((current) => current.id === id);
      if (!item) return;
      if (item.kind === 'audio') deleteRecording(item.uri);
      update(itemsRef.current.filter((current) => current.id !== id));
    },
    [update],
  );

  /** After a successful send: the uploaded recordings are deleted from the device. */
  const discardRecordings = useCallback(() => {
    deleteVoiceNotes(itemsRef.current);
    update(itemsRef.current.filter((item) => item.kind !== 'audio'));
  }, [update]);

  return {
    items,
    error,
    add,
    addRecording,
    remove,
    discardRecordings,
    isFull: items.length >= ATTACHMENT_LIMITS.maxCount,
  };
}
