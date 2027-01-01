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
import { BadgeCheck, Clock3, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api } from '../../../lib/api';

export function CitizenProfile({ reportId }: { reportId: string }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<Schema<'OperationsCitizenProfile'> | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const generation = useRef(0);
  async function load(target: number) {
    const id = ++generation.current;
    setOpen(true);
    setLoading(true);
    setError(false);
    try {
      const value = await api.request('get', '/operations/reports/{reportId}/citizen', {
        path: { reportId },
        query: { page: target },
      });
      if (generation.current === id) {
        setProfile(value);
        setPage(target);
      }
    } catch {
      if (generation.current === id) {
        setProfile(null);
        setError(true);
      }
    } finally {
      if (generation.current === id) setLoading(false);
    }
  }
  function close() {
    generation.current++;
    setProfile(null);
    setPage(1);
    setOpen(false);
  }
  return (
    <>
      <Button variant="outline" size="sm" className="mt-2 self-start" onClick={() => void load(1)}>
        <UserRound aria-hidden className="size-4" />
        {t('common:identity.profile')}
      </Button>
      {open ? (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) close();
          }}
        >
          <DialogContent
            closeLabel={t('common:identity.close')}
            aria-describedby={undefined}
            className="max-w-xl"
          >
            <DialogHeader>
              <DialogTitle>{t('common:identity.profile')}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              {loading ? <p role="status">{t('common:loading')}</p> : null}
              {error ? (
                <div role="alert">
                  {t('common:identity.failed')}{' '}
                  <Button variant="outline" onClick={() => void load(page)}>
                    {t('common:retry')}
                  </Button>
                </div>
              ) : null}
              {profile ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-4 rounded-xl bg-muted p-4">
                    {profile.portrait ? (
                      <img
                        alt={t('common:identity.portrait')}
                        className="size-16 rounded-full object-cover"
                        src={'data:image/jpeg;base64,' + profile.portrait}
                      />
                    ) : (
                      <UserRound className="size-8" aria-hidden />
                    )}
                    <div className="min-w-0 space-y-1">
                      <bdi className="block font-bold wrap-anywhere">{profile.full_name}</bdi>
                      <div className="flex items-center gap-1 text-sm">
                        {profile.status === 'approved' ? (
                          <BadgeCheck aria-hidden className="size-5 text-success-text" />
                        ) : (
                          <Clock3 className="size-4" aria-hidden />
                        )}
                        {t(`common:identity.${profile.status}`)}
                      </div>
                      {profile.phone ? <bdi dir="ltr">{profile.phone}</bdi> : null}
                    </div>
                  </div>
                  <h3 className="font-bold">{t('common:identity.history')}</h3>
                  <ul className="divide-y">
                    {profile.reports.map((item) => (
                      <li key={item.id}>
                        <Link
                          onClick={close}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 hover:bg-muted"
                          to={'/reports/' + item.id}
                        >
                          <bdi className="font-medium">{item.type}</bdi>
                          <span className="text-sm text-muted-foreground">
                            {new Date(item.created_at).toLocaleString(i18n.language)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </DialogBody>
            {profile && (page > 1 || profile.has_more) ? (
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={page === 1 || loading}
                  onClick={() => void load(page - 1)}
                >
                  {t('common:identity.previous')}
                </Button>
                <Button disabled={!profile.has_more || loading} onClick={() => void load(page + 1)}>
                  {t('common:identity.next')}
                </Button>
              </DialogFooter>
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
