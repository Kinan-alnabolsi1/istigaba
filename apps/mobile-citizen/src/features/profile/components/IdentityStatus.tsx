import type { Schema } from '@istigaba/api-types';
import { Button } from '@istigaba/ui';
import type { CurrentUser } from '@istigaba/mobile-auth';
import { ProfileInfo } from './ProfileInfo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { IdentityImages, type IdentityImagesValue } from '../../../components/IdentityImages';
import { api } from '../../../lib/api';

export function IdentityStatus({ user }: { user: CurrentUser }) {
  const { t } = useTranslation();

  const [current, setCurrent] = useState<Schema<'CitizenStatus'> | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<IdentityImagesValue>({});
  const [refresh, setRefresh] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      setError(false);
      void api
        .request('get', '/me/identity')
        .then((value) => {
          if (live) setCurrent(value);
        })
        .catch(() => {
          if (live) setError(true);
        });
      return () => {
        live = false;
        setFiles({});
        setCurrent(null);
      };
    }, [refresh]),
  );
  async function submit() {
    if (!current || !files.id_front || !files.id_back || busy) return;
    setBusy(true);
    setError(false);
    try {
      await api.request('post', '/me/identity', {
        body: { revision: current.revision, id_front: files.id_front, id_back: files.id_back },
      });
      setFiles({});
      setRefresh((n) => n + 1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View
      className="gap-4 rounded-xl border border-border bg-card p-4"
      testID="citizen-profile-card"
    >
      <ProfileInfo user={user} identity={current} />
      {error ? (
        <Button
          variant="outline"
          label={t('common:identity.retry')}
          onPress={() => setRefresh((n) => n + 1)}
        />
      ) : null}
      {current?.status === 'rejected' ? (
        <>
          <IdentityImages value={files} change={setFiles} disabled={busy} />
          <Button
            loading={busy}
            disabled={!files.id_front || !files.id_back}
            label={t('common:identity.resubmit')}
            onPress={() => void submit()}
          />
        </>
      ) : null}
    </View>
  );
}
