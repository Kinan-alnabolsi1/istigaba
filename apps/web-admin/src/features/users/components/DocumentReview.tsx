import { isApiError } from '@istigaba/api-client';
import type { Schema } from '@istigaba/api-types';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@istigaba/web-ui';
import { ShieldCheck, FileClock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../../lib/api';

const path = '/admin/users/{userId}/identity';
// Keep private images in this open dialog only. Do not prefetch, persist or put them in query data.
export function DocumentReview({
  userId,
  name,
  close,
}: {
  userId: string;
  name: string;
  close: () => void;
}) {
  const { t } = useTranslation();
  const [file, setFile] = useState<Schema<'CitizenDocuments'> | null>(null);
  const [error, setError] = useState<'failed' | 'noDocs' | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(null);
    void api
      .request('get', path, { path: { userId } })
      .then((value) => {
        if (active) setFile(value);
      })
      .catch((e: unknown) => {
        if (active) setError(isApiError(e) && e.status === 404 ? 'noDocs' : 'failed');
      });
    return () => {
      active = false;
    };
  }, [userId, attempt]);
  async function decide(decision: 'approved' | 'rejected') {
    if (!file || busy) return;
    setBusy(true);
    try {
      await api.request('post', path, {
        path: { userId },
        body: { revision: file.revision, decision },
      });
      close();
    } catch {
      setFile(null);
      setError('failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        closeLabel={t('common:identity.close')}
        aria-describedby={undefined}
        className="max-w-3xl"
      >
        <DialogHeader>
          <DialogTitle>
            {t('common:identity.review')} · <bdi>{name}</bdi>
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          {error ? (
            <div role="alert">
              {t(`common:identity.${error}`)}
              {error === 'failed' ? (
                <Button variant="outline" onClick={() => setAttempt((v) => v + 1)}>
                  {t('common:retry')}
                </Button>
              ) : null}
            </div>
          ) : !file ? (
            <p role="status">{t('common:loading')}</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-3">
                {file.portrait ? (
                  <img
                    alt={t('common:identity.portrait')}
                    src={'data:image/jpeg;base64,' + file.portrait}
                    className="size-14 rounded-full object-cover"
                  />
                ) : null}
                {file.status === 'approved' ? (
                  <ShieldCheck aria-hidden />
                ) : (
                  <FileClock aria-hidden />
                )}
                <strong>{t(`common:identity.${file.status}`)}</strong>
                <span className="text-sm text-muted-foreground">
                  {t('common:identity.records')}
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {(['front', 'back'] as const).map((side) => (
                  <figure key={side} className="min-w-0 space-y-2">
                    <figcaption className="text-sm font-medium">
                      {t(`common:identity.${side}`)}
                    </figcaption>
                    <img
                      draggable={false}
                      className="max-h-[50vh] w-full rounded-xl border bg-muted object-contain"
                      alt={t(`common:identity.${side}`)}
                      src={'data:image/jpeg;base64,' + file[`id_${side}`]}
                    />
                  </figure>
                ))}
              </div>
            </div>
          )}
        </DialogBody>
        {file?.status === 'pending' ? (
          <DialogFooter>
            <Button disabled={busy} variant="outline" onClick={() => void decide('rejected')}>
              {t('common:identity.reject')}
            </Button>
            <Button disabled={busy} onClick={() => void decide('approved')}>
              <ShieldCheck aria-hidden className="size-4" />
              {t('common:identity.approve')}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
