// Microphone access for the voice note: the localized explanation comes before the system prompt
// (S3 Q2). When access is blocked the form shows a message and a settings link instead.
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { getMicrophonePermission, requestMicrophonePermission } from '../../../services/audio';

export type MicrophoneAccess = 'granted' | 'dismissed' | 'blocked';

export function useMicrophoneAccess() {
  const { t } = useTranslation();
  const [blocked, setBlocked] = useState(false);

  /** Resolves true when the user chooses to continue. */
  const explain = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        Alert.alert(
          t('mobile:permissions.microphone.title'),
          t('mobile:permissions.microphone.body'),
          [
            {
              text: t('mobile:permissions.notNow'),
              style: 'cancel',
              onPress: () => resolve(false),
            },
            { text: t('mobile:permissions.continue'), onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) },
        );
      }),
    [t],
  );

  /**
   * The outcome of asking: `granted`; `dismissed` when the user chose "Not now" (nothing is shown);
   * `blocked` when access stays off (the caller shows the settings link).
   */
  const request = useCallback(async (): Promise<MicrophoneAccess> => {
    setBlocked(false);
    let permission = await getMicrophonePermission();
    if (permission === 'undetermined' || permission === 'denied') {
      if (!(await explain())) return 'dismissed';
      permission = await requestMicrophonePermission();
    }
    if (permission !== 'granted') {
      setBlocked(true);
      return 'blocked';
    }
    return 'granted';
  }, [explain]);

  /** True when the recorder may open. "Not now" returns false without showing anything. */
  const ensure = useCallback(
    async (): Promise<boolean> => (await request()) === 'granted',
    [request],
  );

  return { ensure, request, blocked };
}
