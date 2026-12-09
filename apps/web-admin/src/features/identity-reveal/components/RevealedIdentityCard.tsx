// Step 3 (design Admin p11): the revealed identity, shown once. It lives only in the page's component
// state; "Hide and close" (or leaving the page) drops it. Never stored, cached, logged or copied (H1).
import { Alert, Button, Card, buttonVariants } from '@istigaba/web-ui';
import { Eye, EyeOff, FileText, Lock, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatDateTimeSeconds } from '../../../lib/format';
import type { RevealedIdentity } from '../api/identityReveal.api';

interface Props {
  identity: RevealedIdentity;
  reason: string;
  onHide: () => void;
}

export function RevealedIdentityCard({ identity, reason, onHide }: Props) {
  const { t } = useTranslation();
  const k = (key: string) => t(`web:admin.identityReveal.result.${key}`);
  const row = (label: string, value: ReactNode) => (
    <div className="contents">
      <dt className="font-bold text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
  const auditLink = `/audit-logs?action=identity.reveal&entity_id=${encodeURIComponent(identity.report_id)}`;

  return (
    <Card className="overflow-hidden border-2 border-sensitive-border p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-sensitive-header px-6 py-4 text-sensitive-header-fg">
        <h2 className="flex items-center gap-3 text-lg font-bold">
          <Eye className="size-5" aria-hidden />
          {k('title')}
        </h2>
        <span className="rounded-md border border-sensitive-header-fg px-2.5 py-1 text-xs font-bold">
          {k('notStored')}
        </span>
      </div>
      <div className="flex flex-col gap-5 p-6">
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-callout-danger-bg text-danger-text"
          >
            <User className="size-7" />
          </span>
          <p className="text-2xl font-bold">{identity.reporter.full_name}</p>
        </div>
        <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-6 gap-y-3 text-sm">
          {row(k('email'), <span dir="ltr">{identity.reporter.email}</span>)}
          {row(
            k('phone'),
            identity.reporter.phone ? (
              <span dir="ltr" className="num">
                {identity.reporter.phone}
              </span>
            ) : (
              k('noPhone')
            ),
          )}
          {row(
            k('userId'),
            <span dir="ltr" className="code text-xs">
              {identity.reporter.id}
            </span>,
          )}
        </dl>
        <hr className="border-border" />
        <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-6 gap-y-3 text-sm">
          {row(
            k('report'),
            <span dir="ltr" className="code text-xs">
              {identity.report_id}
            </span>,
          )}
          {row(
            k('revealedAt'),
            <span className="num">{formatDateTimeSeconds(identity.revealed_at)}</span>,
          )}
          {row(k('auditEntry'), <span className="num">#{identity.audit_log_id}</span>)}
        </dl>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold text-muted-foreground">{k('reason')}</p>
          <p className="rounded-lg bg-muted px-4 py-3 text-sm whitespace-pre-wrap">
            <span dir="auto">{reason}</span>
          </p>
        </div>
        <Alert tone="danger" className="flex items-start gap-2.5">
          <Lock className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <span>{k('notice')}</span>
        </Alert>
        <div className="flex flex-wrap justify-end gap-3">
          <Link to={auditLink} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            <FileText aria-hidden />
            {k('viewAudit')}
          </Link>
          <Button type="button" size="lg" onClick={onHide}>
            <EyeOff aria-hidden />
            {k('hide')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
