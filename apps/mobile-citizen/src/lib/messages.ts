import type { Message, Translate } from '@istigaba/mobile-auth';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

/** i18next `t` narrowed to the Translate signature used by the mobile-auth schema factories. */
export function useTranslate(): Translate {
  const { t } = useTranslation();
  return useCallback<Translate>((key, params) => (params ? t(key, params) : t(key)), [t]);
}

/** Turns a mobile-auth Message (i18n key or already-localized server text) into display text. */
export function useMessageText(): (message: Message) => string {
  const translate = useTranslate();
  return useCallback(
    (message: Message) =>
      'text' in message ? message.text : translate(message.key, message.params),
    [translate],
  );
}
