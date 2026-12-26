// Audit log (FR-035, design Admin p08): read-only. Filters → listAuditLogs query; a table and an entry
// details panel. The entity column shows `type · short id` and the actor's name only (S2 Q11c: the API
// carries no entity names or actor roles). No mutating request exists on this page.
import { AUDIT_ACTIONS } from '@istigaba/config';
import {
  Alert,
  Badge,
  Card,
  Label,
  NativeSelect,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextField,
  cn,
} from '@istigaba/web-ui';
import { Lock, FileSearch } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Empty, LoadError, Loading } from '../../../components/QueryState';
import { useRoles } from '../../roles';
import {
  formatCount,
  formatDateTimeSeconds,
  formatTime,
  localInputToIso,
} from '../../../lib/format';
import {
  AUDIT_PER_PAGE,
  EMPTY_AUDIT_FILTERS,
  useAdministrators,
  useAuditLogs,
  type AuditFilters,
  type AuditLogEntry,
} from '../api/auditLogs.api';

const ENTITY_TYPES = [
  'user',
  'role',
  'report_type',
  'field_unit',
  'system_setting',
  'login_identifier',
  'report',
] as const;
const SENSITIVE_ACTION = 'identity.reveal';

function shortId(id: string | null | undefined): string {
  if (!id) return '—';
  return /^[0-9a-f-]{36}$/i.test(id) ? `#${id.slice(0, 8).toUpperCase()}` : id;
}

function initialFilters(params: URLSearchParams): AuditFilters {
  const action = params.get('action') ?? '';
  return {
    ...EMPTY_AUDIT_FILTERS,
    action: (AUDIT_ACTIONS as readonly string[]).includes(action) ? action : '',
    entityId: params.get('entity_id') ?? '',
  };
}

/** One line from the stored values, e.g. "role: Dispatcher · fields: email, phone". */
function summary(entry: AuditLogEntry): string {
  if (entry.reason) return entry.reason;
  const value = (entry.new_value ?? entry.old_value ?? {}) as Record<string, unknown>;
  return Object.entries(value)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
    .join(' · ');
}

function ActionPill({ action }: { action: string }) {
  return (
    <Badge tone={action === SENSITIVE_ACTION ? 'code-danger' : 'code'} dir="ltr">
      {action}
    </Badge>
  );
}

function Details({ entry }: { entry: AuditLogEntry | undefined }) {
  const { t } = useTranslation();
  if (!entry) {
    return <p className="text-sm text-muted-foreground">{t('web:admin.audit.pick')}</p>;
  }
  const rows: [string, React.ReactNode][] = [
    [t('web:admin.audit.colActor'), entry.actor?.full_name ?? t('web:admin.audit.system')],
    [
      t('web:admin.audit.time'),
      <span className="num">{formatDateTimeSeconds(entry.created_at)}</span>,
    ],
    [
      t('web:admin.audit.entity'),
      <span className="code break-all" dir="ltr">
        {entry.entity_type} · {entry.entity_id ?? '—'}
      </span>,
    ],
    [
      t('web:admin.audit.ip'),
      <span className="num" dir="ltr">
        {entry.ip_address ?? '—'}
      </span>,
    ],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <ActionPill action={entry.action} />
        <span className="num text-sm text-muted-foreground">#{entry.id}</span>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-bold text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {entry.reason ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-bold">{t('web:admin.audit.reason')}</p>
          <p className="rounded-md bg-muted p-3 text-sm">{entry.reason}</p>
        </div>
      ) : null}
      {(
        [
          ['oldValue', entry.old_value],
          ['newValue', entry.new_value],
        ] as const
      ).map(([key, value]) =>
        value ? (
          <div key={key} className="flex flex-col gap-1.5">
            <p className="text-xs font-bold">{t(`web:admin.audit.${key}`)}</p>
            <pre
              className="code overflow-x-auto rounded-md bg-codeblock-bg p-3 text-xs text-codeblock-fg"
              dir="ltr"
            >
              {JSON.stringify(value, null, 2)}
            </pre>
          </div>
        ) : null,
      )}
      {entry.action === SENSITIVE_ACTION ? (
        <Alert tone="danger" className="flex items-start gap-2.5">
          <Lock className="mt-0.5 size-4.5 shrink-0" aria-hidden />
          <span>{t('web:admin.audit.identityNote')}</span>
        </Alert>
      ) : null}
    </div>
  );
}

export function AuditLogsPage() {
  const { t } = useTranslation();
  const id = useId();
  // Deep links (e.g. "View entry in the audit log" after a reveal) preset the action and entity id.
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<AuditFilters>(() => initialFilters(searchParams));
  const [entityIdText, setEntityIdText] = useState(() => searchParams.get('entity_id') ?? '');
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [extraActor, setExtraActor] = useState<{ id: string; full_name: string } | null>(null);
  const roles = useRoles();
  const admins = useAdministrators(roles.data?.find((r) => r.name === 'System Administrator')?.id);
  const logs = useAuditLogs(filters);

  useEffect(() => {
    const timer = setTimeout(
      () =>
        setFilters((f) =>
          f.entityId === entityIdText ? f : { ...f, entityId: entityIdText, page: 1 },
        ),
      300,
    );
    return () => clearTimeout(timer);
  }, [entityIdText]);

  const set = (patch: Partial<AuditFilters>) => setFilters((f) => ({ ...f, ...patch, page: 1 }));
  const page = logs.isPlaceholderData ? undefined : logs.data;
  const total = page?.meta.total ?? 0;
  const from = total === 0 ? 0 : (filters.page - 1) * AUDIT_PER_PAGE + 1;
  const to = Math.min(filters.page * AUDIT_PER_PAGE, total);
  const selected = page?.data.find((e) => e.id === selectedId);
  const actorOptions = [...(admins.data ?? []).map((u) => ({ id: u.id, full_name: u.full_name }))];
  if (extraActor && !actorOptions.some((a) => a.id === extraActor.id))
    actorOptions.push(extraActor);

  return (
    <div className="flex flex-col gap-4">
      <Card className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-actor`}>{t('web:admin.audit.actor')}</Label>
          <NativeSelect
            aria-busy={roles.isLoading || admins.isLoading}
            id={`${id}-actor`}
            value={filters.actorId}
            onChange={(e) => set({ actorId: e.target.value })}
          >
            <option value="">{t('web:admin.audit.allActors')}</option>
            {actorOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-action`}>{t('web:admin.audit.action')}</Label>
          <NativeSelect
            id={`${id}-action`}
            value={filters.action}
            onChange={(e) => set({ action: e.target.value })}
          >
            <option value="">{t('web:admin.audit.allActions')}</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {t(`web:admin.audit.actions.${a.replace(/\./g, '_')}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-entity-type`}>{t('web:admin.audit.entityType')}</Label>
          <NativeSelect
            id={`${id}-entity-type`}
            value={filters.entityType}
            onChange={(e) => set({ entityType: e.target.value })}
          >
            <option value="">{t('web:admin.audit.allEntityTypes')}</option>
            {ENTITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`web:admin.audit.entityTypes.${type}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <TextField
          label={t('web:admin.audit.entityId')}
          dir="ltr"
          value={entityIdText}
          onChange={(e) => setEntityIdText(e.target.value)}
        />
        <TextField
          label={t('web:admin.audit.from')}
          type="datetime-local"
          inputClassName="num"
          value={fromText}
          onChange={(e) => {
            setFromText(e.target.value);
            set({ from: localInputToIso(e.target.value) });
          }}
        />
        <TextField
          label={t('web:admin.audit.to')}
          type="datetime-local"
          inputClassName="num"
          value={toText}
          onChange={(e) => {
            setToText(e.target.value);
            set({ to: localInputToIso(e.target.value) });
          }}
        />
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <Card className="gap-0 overflow-hidden p-0">
          {logs.isLoading || logs.isPlaceholderData ? (
            <Loading rows={AUDIT_PER_PAGE} />
          ) : logs.isError ? (
            <LoadError error={logs.error} onRetry={() => void logs.refetch()} />
          ) : page && page.data.length === 0 ? (
            <Empty />
          ) : page ? (
            <>
              <Table wide aria-label={t('web:admin.audit.title')}>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('web:admin.audit.colTime')}</TableHead>
                    <TableHead>{t('web:admin.audit.colActor')}</TableHead>
                    <TableHead>{t('web:admin.audit.colAction')}</TableHead>
                    <TableHead>{t('web:admin.audit.colEntity')}</TableHead>
                    <TableHead>{t('web:admin.audit.colDetails')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {page.data.map((entry) => {
                    const active = entry.id === selectedId;
                    return (
                      <TableRow
                        key={entry.id}
                        className={cn(
                          active &&
                            'bg-surface-selected outline-2 -outline-offset-2 outline-primary',
                          entry.action === SENSITIVE_ACTION && 'bg-callout-danger-bg',
                        )}
                      >
                        <TableCell
                          className="@max-xl:first:col-span-1"
                          mobileLabel={t('web:admin.audit.colTime')}
                        >
                          <button
                            type="button"
                            aria-pressed={active}
                            title={formatDateTimeSeconds(entry.created_at)}
                            className="num inline-flex min-h-11 items-center rounded-sm font-bold underline-offset-4 hover:underline"
                            onClick={() => setSelectedId(entry.id)}
                          >
                            {formatTime(entry.created_at)}
                          </button>
                        </TableCell>
                        <TableCell mobileLabel={t('web:admin.audit.colActor')}>
                          {entry.actor ? (
                            <button
                              type="button"
                              className="inline-flex min-h-11 items-center text-start font-bold text-link underline-offset-4 hover:underline"
                              title={t('web:admin.audit.filterActor', {
                                name: entry.actor.full_name,
                              })}
                              onClick={() => {
                                const actor = entry.actor;
                                if (!actor) return;
                                setExtraActor({ id: actor.id, full_name: actor.full_name });
                                set({ actorId: actor.id });
                              }}
                            >
                              <bdi>{entry.actor.full_name}</bdi>
                            </button>
                          ) : (
                            <span className="text-muted-foreground">
                              {t('web:admin.audit.system')}
                            </span>
                          )}
                        </TableCell>
                        <TableCell
                          className="@max-xl:col-span-full"
                          mobileLabel={t('web:admin.audit.colAction')}
                        >
                          <ActionPill action={entry.action} />
                        </TableCell>
                        <TableCell mobileLabel={t('web:admin.audit.colEntity')}>
                          <span
                            className="code block max-w-40 truncate @max-xl:max-w-full text-xs"
                            dir="ltr"
                            title={`${entry.entity_type} · ${entry.entity_id ?? '—'}`}
                          >
                            {entry.entity_type} · {shortId(entry.entity_id)}
                          </span>
                        </TableCell>
                        <TableCell
                          mobileLabel={t('web:admin.audit.colDetails')}
                          className="text-muted-foreground"
                        >
                          <span
                            className="block max-w-40 truncate @max-xl:max-w-full"
                            dir="auto"
                            title={summary(entry)}
                          >
                            {summary(entry)}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <Pagination
                summary={t('web:admin.audit.summary', {
                  from: formatCount(from),
                  to: formatCount(to),
                  total: formatCount(total),
                })}
                previousLabel={t('web:admin.previous')}
                nextLabel={t('web:admin.next')}
                hasPrevious={filters.page > 1}
                hasNext={to < total}
                onPrevious={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
                onNext={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              />
            </>
          ) : null}
        </Card>
        <Card
          className="h-fit min-w-0 p-5 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:overflow-auto"
          aria-live="polite"
        >
          <h2 className="flex items-center gap-2 border-b border-border pb-3 text-base font-bold">
            <FileSearch aria-hidden className="size-5" />
            {t('web:admin.audit.details')}
          </h2>
          <Details entry={selected} />
        </Card>
      </div>
    </div>
  );
}
