// Users (FR-034, design Admin p02): filters, table, pagination; create (`?new=1`, from the top-bar
// action), edit, deactivate (confirm) and reactivate (direct). The own row has no deactivate action.
import {
  Alert,
  Badge,
  Button,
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
} from '@istigaba/web-ui';
import { errorMessage } from '@istigaba/web-ui/auth';
import { CircleCheck, RotateCcw, Minus, Pencil } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Empty, LoadError, Loading } from '../../../components/QueryState';
import { useCurrentUser } from '../../auth';
import { useRoles } from '../../roles';
import { formatCount, formatDate } from '../../../lib/format';
import { ROLE_META, isRoleName } from '../../../lib/roles';
import {
  USERS_PER_PAGE,
  useReactivateUser,
  useUsers,
  type AdminUser,
  type UserFilters,
} from '../api/users.api';
import { DocumentReview } from '../components/DocumentReview';
import { DeactivateUserDialog } from '../components/DeactivateUserDialog';
import { UserFormDialog } from '../components/UserFormDialog';

const EMPTY_FILTERS: UserFilters = { search: '', roleId: null, isActive: null, page: 1 };

export function UsersPage() {
  const { t } = useTranslation();
  const id = useId();
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<UserFilters>(EMPTY_FILTERS);
  const [searchText, setSearchText] = useState('');
  const [viewing, setViewing] = useState<AdminUser | null>(null);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [deactivating, setDeactivating] = useState<AdminUser | null>(null);
  const me = useCurrentUser();
  const roles = useRoles();
  const users = useUsers(filters);
  const reactivate = useReactivateUser();
  const creating = params.get('new') === '1';

  // Debounced search: the request runs 300 ms after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.search === searchText ? f : { ...f, search: searchText, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const page = users.data;
  const total = page?.meta.total ?? 0;
  const from = total === 0 ? 0 : (filters.page - 1) * USERS_PER_PAGE + 1;
  const to = Math.min(filters.page * USERS_PER_PAGE, total);

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex-row flex-wrap items-end gap-4 p-4">
        <TextField
          className="w-full min-w-0 sm:min-w-56 sm:flex-[2]"
          label={t('web:admin.users.search')}
          type="search"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <div className="flex min-w-44 flex-1 flex-col gap-1.5">
          <Label htmlFor={`${id}-role`}>{t('web:admin.users.role')}</Label>
          <NativeSelect
            aria-busy={roles.isLoading}
            id={`${id}-role`}
            value={filters.roleId ?? ''}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                roleId: e.target.value === '' ? null : Number(e.target.value),
                page: 1,
              }))
            }
          >
            <option value="">{t('web:admin.users.allRoles')}</option>
            {(roles.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {isRoleName(r.name) ? t(ROLE_META[r.name].labelKey) : r.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex min-w-44 flex-1 flex-col gap-1.5">
          <Label htmlFor={`${id}-status`}>{t('web:admin.users.status')}</Label>
          <NativeSelect
            id={`${id}-status`}
            value={filters.isActive === null ? '' : String(filters.isActive)}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                isActive: e.target.value === '' ? null : e.target.value === 'true',
                page: 1,
              }))
            }
          >
            <option value="">{t('web:admin.users.allStatuses')}</option>
            <option value="true">{t('web:admin.users.active')}</option>
            <option value="false">{t('web:admin.users.deactivated')}</option>
          </NativeSelect>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setSearchText('');
            setFilters(EMPTY_FILTERS);
          }}
        >
          <RotateCcw aria-hidden />
          {t('web:admin.users.clear')}
        </Button>
      </Card>

      {reactivate.isError ? (
        <Alert tone="danger" role="alert">
          {errorMessage(t, reactivate.error)}
        </Alert>
      ) : null}

      <Card className="gap-0 overflow-hidden p-0">
        {users.isLoading || users.isPlaceholderData ? (
          <Loading />
        ) : users.isError ? (
          <LoadError error={users.error} onRetry={() => void users.refetch()} />
        ) : page && page.data.length === 0 ? (
          <Empty />
        ) : page ? (
          <>
            <Table wide aria-label={t('web:admin.users.title')}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('web:admin.users.colUser')}</TableHead>
                  <TableHead>{t('web:admin.users.colRole')}</TableHead>
                  <TableHead>{t('web:admin.users.colFieldUnit')}</TableHead>
                  <TableHead>{t('web:admin.users.colPhone')}</TableHead>
                  <TableHead>{t('web:admin.users.colStatus')}</TableHead>
                  <TableHead>{t('web:admin.users.colCreated')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('web:admin.users.colActions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.data.map((user) => {
                  const isSelf = user.id === me.data?.id;
                  const role = isRoleName(user.role.name) ? ROLE_META[user.role.name] : null;
                  return (
                    <TableRow key={user.id}>
                      <TableCell mobileLabel={t('web:admin.users.colUser')}>
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden
                            className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold text-primary"
                          >
                            {Array.from(user.full_name.trim())[0]}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <bdi className="font-bold">{user.full_name}</bdi>
                              {isSelf ? (
                                <Badge tone="neutral">{t('web:admin.users.you')}</Badge>
                              ) : null}
                            </div>
                            <span
                              className="block max-w-60 wrap-anywhere text-xs text-muted-foreground"
                              dir="ltr"
                            >
                              {user.email}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell mobileLabel={t('web:admin.users.colRole')}>
                        {role ? <Badge tone={role.tone}>{t(role.labelKey)}</Badge> : user.role.name}
                      </TableCell>
                      <TableCell mobileLabel={t('web:admin.users.colFieldUnit')}>
                        <bdi>{user.field_unit?.name ?? t('web:admin.none')}</bdi>
                      </TableCell>
                      <TableCell mobileLabel={t('web:admin.users.colPhone')}>
                        <span className="num" dir="ltr">
                          {user.phone ?? t('web:admin.none')}
                        </span>
                      </TableCell>
                      <TableCell mobileLabel={t('web:admin.users.colStatus')}>
                        {user.is_active ? (
                          <Badge tone="status-done">
                            <CircleCheck aria-hidden />
                            {t('web:admin.users.active')}
                          </Badge>
                        ) : (
                          <Badge tone="status-closed">
                            <Minus aria-hidden />
                            {t('web:admin.users.deactivated')}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell mobileLabel={t('web:admin.users.colCreated')}>
                        <span className="num">{formatDate(user.created_at)}</span>
                      </TableCell>
                      <TableCell mobileLabel={t('web:admin.users.colActions')}>
                        <div className="flex flex-wrap justify-end gap-2">
                          {user.role.name === 'Citizen' ? (
                            <Button variant="outline" size="sm" onClick={() => setViewing(user)}>
                              {t('common:identity.review')}
                            </Button>
                          ) : null}
                          {isSelf ? null : user.is_active ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-destructive text-danger-text"
                              onClick={() => setDeactivating(user)}
                            >
                              {t('web:admin.users.deactivate')}
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={reactivate.isPending}
                              onClick={() => reactivate.mutate(user.id)}
                            >
                              {t('web:admin.users.reactivate')}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="icon-sm"
                            aria-label={t('web:admin.users.editUser', { name: user.full_name })}
                            onClick={() => setEditing(user)}
                          >
                            <Pencil aria-hidden />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination
              summary={t('web:admin.users.summary', {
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

      <UserFormDialog
        mode="create"
        open={creating}
        onOpenChange={(open) => {
          if (!open) setParams({}, { replace: true });
        }}
      />
      <UserFormDialog
        mode="edit"
        open={editing !== null}
        user={editing ?? undefined}
        selfId={me.data?.id}
        onOpenChange={(open) => (open ? undefined : setEditing(null))}
      />
      {viewing ? (
        <DocumentReview
          key={viewing.id}
          userId={viewing.id}
          name={viewing.full_name}
          close={() => setViewing(null)}
        />
      ) : null}
      <DeactivateUserDialog user={deactivating} onClose={() => setDeactivating(null)} />
    </div>
  );
}
