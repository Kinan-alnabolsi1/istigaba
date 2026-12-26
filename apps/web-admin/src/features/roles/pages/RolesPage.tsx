// Roles & permissions (FR-004, design Admin p05). The four fixed roles; the editor offers only the codes
// listPermissions returns (D-34), grouped as in the design. Saving replaces the role's whole set
// (replaceRolePermissions, audited). Removing identity.reveal / role.manage is allowed (D-08).
import { Alert, Badge, Button, Card, ChoiceCard, cn } from '@istigaba/web-ui';
import { errorMessage } from '@istigaba/web-ui/auth';
import { Check, Info, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError, Loading } from '../../../components/QueryState';
import { ROLE_META, ROLE_ORDER, isRoleName } from '../../../lib/roles';
import {
  usePermissions,
  useReplaceRolePermissions,
  useRoles,
  type AdminPermission,
} from '../api/roles.api';

type Group = 'reports' | 'communication' | 'statistics' | 'units' | 'administration' | 'sensitive';

const COLUMNS: readonly (readonly Group[])[] = [
  ['reports', 'communication', 'statistics'],
  ['units', 'administration', 'sensitive'],
];

function groupOf(code: string): Group {
  if (code === 'identity.reveal') return 'sensitive';
  if (code.startsWith('report.')) return 'reports';
  if (code === 'chat.use' || code.startsWith('alert.')) return 'communication';
  if (code.startsWith('statistics.')) return 'statistics';
  if (
    code.startsWith('field_unit.') ||
    code === 'assignment.view_own' ||
    code === 'mission.update'
  ) {
    return 'units';
  }
  return 'administration';
}

export function RolesPage() {
  const { t } = useTranslation();
  const roles = useRoles();
  const permissions = usePermissions();
  const replace = useReplaceRolePermissions();
  const [selectedName, setSelectedName] = useState<string>('System Administrator');
  const [draft, setDraft] = useState<Set<number>>(new Set());
  const [saved, setSaved] = useState(false);

  const selected = roles.data?.find((r) => r.name === selectedName);
  const granted = useMemo(() => new Set(selected?.permissions.map((p) => p.id) ?? []), [selected]);

  // The draft follows the saved set (role switch or refetch after saving); the result message clears
  // only when another role is selected.
  useEffect(() => setDraft(new Set(granted)), [granted]);
  const { reset: resetReplace } = replace;
  useEffect(() => {
    setSaved(false);
    resetReplace();
  }, [selectedName, resetReplace]);

  const dirty = draft.size !== granted.size || [...draft].some((id) => !granted.has(id));
  const byGroup = new Map<Group, AdminPermission[]>();
  // D-34 order (permission id), as in the design; the API lists them by code.
  const sortedPermissions = [...(permissions.data ?? [])].sort((a, b) => a.id - b.id);
  for (const p of sortedPermissions) {
    const g = groupOf(p.code);
    byGroup.set(g, [...(byGroup.get(g) ?? []), p]);
  }

  if (roles.isLoading || permissions.isLoading) return <Loading layout="detail" />;
  if (roles.isError) return <LoadError error={roles.error} onRetry={() => void roles.refetch()} />;
  if (permissions.isError) {
    return <LoadError error={permissions.error} onRetry={() => void permissions.refetch()} />;
  }

  const ordered = ROLE_ORDER.map((name) => roles.data?.find((r) => r.name === name)).filter(
    (r): r is NonNullable<typeof r> => r !== undefined,
  );
  const selectedLabel = isRoleName(selectedName)
    ? t(ROLE_META[selectedName].labelKey)
    : selectedName;

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <section
        className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-1 [&>h2]:col-span-full [&>div]:col-span-full"
        aria-labelledby="official-roles"
      >
        <h2 id="official-roles" className="text-base font-bold">
          {t('web:admin.roles.official')}
        </h2>
        {ordered.map((role) => {
          const meta = isRoleName(role.name) ? ROLE_META[role.name] : null;
          const active = role.name === selectedName;
          return (
            <button
              key={role.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedName(role.name)}
              className={cn(
                'flex flex-col gap-2 rounded-lg border bg-card p-4 text-start transition-colors duration-150 hover:bg-state-hover',
                active
                  ? 'border-primary ring-1 ring-inset ring-primary bg-surface-selected'
                  : 'border-border',
              )}
            >
              <span className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-base font-bold">{meta ? t(meta.labelKey) : role.name}</span>
                <Badge tone="neutral">
                  {t('web:admin.roles.count', { count: role.permissions.length })}
                </Badge>
              </span>
              {meta ? (
                <span className="text-sm text-muted-foreground">
                  {t(`web:admin.roles.descriptions.${meta.descKey}`)}
                </span>
              ) : null}
            </button>
          );
        })}
        <Alert tone="info" className="flex items-start gap-2.5">
          <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <span>{t('web:admin.roles.fixedNote')}</span>
        </Alert>
      </section>

      <Card className="flex flex-col gap-0 p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-5">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <ShieldCheck className="size-5 shrink-0" aria-hidden />
              {t('web:admin.roles.editorTitle', { role: selectedLabel })}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t('web:admin.roles.granted', {
                granted: draft.size,
                total: permissions.data?.length ?? 0,
              })}
            </p>
            {!!permissions.data?.length && (
              <div
                role="meter"
                aria-label={selectedLabel}
                aria-valuenow={draft.size}
                aria-valuemin={0}
                aria-valuemax={permissions.data.length}
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full bg-primary"
                  style={{
                    width: Math.min(100, (100 * draft.size) / permissions.data.length) + '%',
                  }}
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!dirty || replace.isPending}
              onClick={() => setDraft(new Set(granted))}
            >
              {t('web:admin.roles.discard')}
            </Button>
            <Button
              disabled={!dirty || replace.isPending || selected === undefined}
              onClick={() => {
                if (!selected) return;
                setSaved(false);
                replace.mutate(
                  { roleId: selected.id, permissionIds: [...draft].sort((a, b) => a - b) },
                  { onSuccess: () => setSaved(true) },
                );
              }}
            >
              <Check aria-hidden />
              {t('web:admin.roles.save')}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 p-5">
          {replace.isError ? (
            <Alert tone="danger" role="alert">
              {errorMessage(t, replace.error)}
            </Alert>
          ) : null}
          {saved ? (
            <Alert tone="success" role="status">
              {t('web:admin.saved')}
            </Alert>
          ) : null}
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 xl:grid-cols-2">
            {COLUMNS.map((column) => (
              <div key={column.join()} className="flex flex-col gap-4">
                {column.map((group) => {
                  const items = byGroup.get(group) ?? [];
                  if (items.length === 0) return null;
                  const sensitive = group === 'sensitive';
                  return (
                    <fieldset key={group} className="flex min-w-0 flex-col gap-2">
                      <legend
                        className={cn(
                          'mb-1 flex items-center gap-1.5 text-sm font-bold',
                          sensitive ? 'text-danger-text' : 'text-muted-foreground',
                        )}
                      >
                        {sensitive ? <Lock className="size-4" aria-hidden /> : null}
                        {t(`web:admin.roles.groups.${group}`)}
                      </legend>
                      {items.map((p) => (
                        <ChoiceCard
                          key={p.id}
                          type="checkbox"
                          checked={draft.has(p.id)}
                          onChange={(e) => {
                            const next = new Set(draft);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            setDraft(next);
                            setSaved(false);
                          }}
                          className={
                            sensitive
                              ? 'border-callout-danger-border bg-callout-danger-bg'
                              : undefined
                          }
                        >
                          <span className="block">
                            <span className="code wrap-anywhere text-xs font-semibold" dir="ltr">
                              {p.code}
                            </span>
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {t(`web:admin.roles.permissions.${p.code.replace(/\./g, '_')}`, {
                              defaultValue: p.description ?? p.code,
                            })}
                          </span>
                        </ChoiceCard>
                      ))}
                      {sensitive ? (
                        <p className="text-xs text-danger-text">
                          {t('web:admin.roles.sensitiveWarning')}
                        </p>
                      ) : null}
                    </fieldset>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
          {t('web:admin.roles.footer')}
        </p>
      </Card>
    </div>
  );
}
