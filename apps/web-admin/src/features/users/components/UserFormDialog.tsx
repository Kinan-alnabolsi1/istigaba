// Create (design Admin p03) and edit (no design, needs review) user dialog. Role radio cards; the field
// unit select appears and is required only for Field Unit Representative. Edit sends only changed fields
// and never a password (D-07). Your own role and unit are locked (409 cannot_modify_self on the API too).
import { zodResolver } from '@hookform/resolvers/zod';
import { isApiError } from '@istigaba/api-client';
import {
  Alert,
  Button,
  ChoiceCard,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  NativeSelect,
  PasswordField,
  TextField,
} from '@istigaba/web-ui';
import { errorMessage, fieldErrors } from '@istigaba/web-ui/auth';
import { Check, Info } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useFieldUnits } from '../../field-units';
import { useRoles } from '../../roles';
import { FIELD_UNIT_ROLE, ROLE_META, ROLE_ORDER, isRoleName } from '../../../lib/roles';
import {
  useCreateUser,
  useUpdateUser,
  type AdminUser,
  type UpdateUserBody,
} from '../api/users.api';
import { createUserSchema, editUserSchema, type CreateUserValues } from '../schemas/user.schema';

const CREATE_ROLE_ORDER = [
  'Dispatcher',
  FIELD_UNIT_ROLE,
  'System Administrator',
  'Citizen',
] as const;

type Values = CreateUserValues;

const SERVER_FIELDS: Record<string, FieldPath<Values>> = {
  role_id: 'role',
  field_unit_id: 'fieldUnitId',
  full_name: 'full_name',
  email: 'email',
  phone: 'phone',
  password: 'password',
};

interface Props {
  mode: 'create' | 'edit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: AdminUser | undefined;
  /** The signed-in administrator; their own role and unit cannot change. */
  selfId?: string | undefined;
}

function initialValues(user?: AdminUser): Values {
  const role = user && isRoleName(user.role.name) ? user.role.name : 'Dispatcher';
  return {
    role,
    fieldUnitId: user?.field_unit ? String(user.field_unit.id) : '',
    full_name: user?.full_name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    password: '',
  };
}

export function UserFormDialog({ mode, open, onOpenChange, user, selfId }: Props) {
  const { t } = useTranslation();
  const roleGroupId = useId();
  const roles = useRoles();
  const units = useFieldUnits();
  const create = useCreateUser();
  const update = useUpdateUser();
  const [formError, setFormError] = useState<string | null>(null);
  const isSelf = mode === 'edit' && user !== undefined && user.id === selfId;

  const form = useForm<Values>({
    resolver: zodResolver(mode === 'create' ? createUserSchema : editUserSchema) as never,
    defaultValues: initialValues(user),
  });
  const { register, handleSubmit, watch, setError, reset, formState } = form;
  const role = watch('role');

  useEffect(() => {
    if (open) {
      reset(initialValues(user));
      setFormError(null);
    }
  }, [open, user, reset]);

  const roleId = (name: string) => roles.data?.find((r) => r.name === name)?.id;
  const pending = create.isPending || update.isPending;

  function showServerError(error: unknown) {
    if (isApiError(error) && (error.code === 'email_taken' || error.code === 'phone_taken')) {
      setError(error.code === 'email_taken' ? 'email' : 'phone', {
        message: `errors:${error.code}`,
      });
      return;
    }
    const fields = fieldErrors(error);
    let mapped = false;
    for (const [field, message] of Object.entries(fields)) {
      const target = SERVER_FIELDS[field];
      if (target) {
        setError(target, { message });
        mapped = true;
      }
    }
    if (!mapped) setFormError(errorMessage(t, error));
  }

  async function onSubmit(values: Values) {
    setFormError(null);
    const unitId = values.role === FIELD_UNIT_ROLE ? Number(values.fieldUnitId) : null;
    try {
      if (mode === 'create') {
        await create.mutateAsync({
          role_id: roleId(values.role) ?? 0,
          ...(unitId !== null ? { field_unit_id: unitId } : {}),
          full_name: values.full_name,
          email: values.email,
          phone: values.phone === '' ? null : values.phone,
          password: values.password,
        });
      } else if (user) {
        const body: UpdateUserBody = {};
        if (values.full_name !== user.full_name) body.full_name = values.full_name;
        if (values.email !== user.email) body.email = values.email;
        const phone = values.phone === '' ? null : values.phone;
        if (phone !== (user.phone ?? null)) body.phone = phone;
        if (!isSelf) {
          if (values.role !== user.role.name) body.role_id = roleId(values.role) ?? 0;
          if (unitId !== (user.field_unit?.id ?? null)) body.field_unit_id = unitId;
        }
        if (Object.keys(body).length > 0) await update.mutateAsync({ id: user.id, body });
      }
      onOpenChange(false);
    } catch (error) {
      showServerError(error);
    }
  }

  const err = (name: FieldPath<Values>) => {
    const message = formState.errors[name]?.message;
    return message ? t(message) : undefined;
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogContent
        closeLabel={t('web:admin.close')}
        aria-describedby={undefined}
        className="max-w-3xl"
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>
              {mode === 'create'
                ? t('web:admin.users.create.title')
                : t('web:admin.users.edit.title')}
            </DialogTitle>
          </DialogHeader>
          <DialogBody>
            <fieldset
              className="flex flex-col gap-2"
              aria-describedby={isSelf ? `${roleGroupId}-locked` : undefined}
            >
              <legend className="mb-1 text-xs font-bold">{t('web:admin.users.role')}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {(mode === 'create' ? CREATE_ROLE_ORDER : ROLE_ORDER).map((name) => (
                  <ChoiceCard
                    key={name}
                    type="radio"
                    value={name}
                    disabled={isSelf || roles.isLoading}
                    {...register('role')}
                  >
                    <span className="font-bold">{t(ROLE_META[name].labelKey)}</span>
                  </ChoiceCard>
                ))}
              </div>
              {isSelf ? (
                <p id={`${roleGroupId}-locked`} className="text-xs text-muted-foreground">
                  {t('web:admin.users.edit.ownLocked')}
                </p>
              ) : null}
            </fieldset>

            {role === FIELD_UNIT_ROLE ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${roleGroupId}-unit`}>
                  {t('web:admin.users.create.fieldUnit')}
                </Label>
                <NativeSelect
                  aria-busy={units.isLoading}
                  id={`${roleGroupId}-unit`}
                  disabled={isSelf}
                  aria-invalid={err('fieldUnitId') ? true : undefined}
                  {...register('fieldUnitId')}
                >
                  <option value="">{t('web:admin.users.create.chooseUnit')}</option>
                  {(units.data ?? []).map((u) => (
                    <option key={u.id} value={String(u.id)}>
                      {u.name} · {u.unit_type}
                    </option>
                  ))}
                </NativeSelect>
                {err('fieldUnitId') ? (
                  <p className="text-xs font-bold text-danger-text">{err('fieldUnitId')}</p>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                label={t('web:admin.users.create.fullName')}
                autoComplete="off"
                error={err('full_name')}
                {...register('full_name')}
              />
              <TextField
                label={t('web:admin.users.create.email')}
                type="email"
                dir="ltr"
                autoComplete="off"
                error={err('email')}
                {...register('email')}
              />
              <TextField
                label={t('web:admin.users.create.phone')}
                type="tel"
                dir="ltr"
                inputClassName="num"
                autoComplete="off"
                error={err('phone')}
                {...register('phone')}
              />
              {mode === 'create' ? (
                <PasswordField
                  label={t('web:admin.users.create.password')}
                  showLabel={t('web:auth.showPassword')}
                  hideLabel={t('web:auth.hidePassword')}
                  autoComplete="new-password"
                  hint={t('web:admin.users.create.passwordHint')}
                  error={err('password')}
                  {...register('password')}
                />
              ) : null}
            </div>

            <Alert tone="info" className="flex items-start gap-2.5">
              <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
              <span>
                {mode === 'create'
                  ? t('web:admin.users.create.info')
                  : t('web:admin.users.edit.signOutNote')}
              </span>
            </Alert>
            {formError ? (
              <Alert tone="danger" role="alert">
                {formError}
              </Alert>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              {t('web:admin.cancel')}
            </Button>
            <Button type="submit" disabled={pending || roles.isLoading}>
              <Check aria-hidden />
              {mode === 'create'
                ? t('web:admin.users.create.submit')
                : t('web:admin.users.edit.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
