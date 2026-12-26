// Report types and their authorities (design Admin p06). Stored Arabic text is shown as it is in both
// languages (S2 Q12). The SOS type row is "Protected" and has no edit action (D-25). Edit dialog: no
// design, needs review.
import {
  Alert,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextField,
} from '@istigaba/web-ui';
import { errorMessage, fieldErrors } from '@istigaba/web-ui/auth';
import { Check, Lock, Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Empty } from '../../../components/QueryState';
import {
  SOS_TYPE_NAME,
  useUpdateReportType,
  type ReportType,
  type UpdateReportTypeBody,
} from '../api/reportTypes.api';
import { reportTypeSchema, type ReportTypeValues } from '../schemas/reportType.schema';

type Errors = Partial<Record<keyof ReportTypeValues, string>>;

function EditReportTypeDialog({ type, onClose }: { type: ReportType | null; onClose: () => void }) {
  const { t } = useTranslation();
  const update = useUpdateReportType();
  const [values, setValues] = useState<ReportTypeValues>({
    category: '',
    name: '',
    responsible_authority: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const { reset } = update;

  useEffect(() => {
    if (type) {
      setValues({
        category: type.category,
        name: type.name,
        responsible_authority: type.responsible_authority,
      });
      setErrors({});
      reset();
    }
  }, [type, reset]);

  function submit() {
    if (!type) return;
    const parsed = reportTypeSchema.safeParse(values);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues)
        next[issue.path[0] as keyof ReportTypeValues] = t(issue.message);
      setErrors(next);
      return;
    }
    const body: UpdateReportTypeBody = {};
    if (parsed.data.category !== type.category) body.category = parsed.data.category;
    if (parsed.data.name !== type.name) body.name = parsed.data.name;
    if (parsed.data.responsible_authority !== type.responsible_authority) {
      body.responsible_authority = parsed.data.responsible_authority;
    }
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    update.mutate(
      { id: type.id, body },
      { onSuccess: onClose, onError: (e) => setErrors(fieldErrors(e) as Errors) },
    );
  }

  const apiError =
    update.isError && Object.keys(fieldErrors(update.error)).length === 0
      ? errorMessage(t, update.error)
      : null;
  const field = (key: keyof ReportTypeValues, label: string, max: number) => (
    <TextField
      label={label}
      value={values[key]}
      maxLength={max}
      error={errors[key]}
      onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
    />
  );

  return (
    <Dialog
      open={type !== null}
      onOpenChange={(open) => (open || update.isPending ? undefined : onClose())}
    >
      <DialogContent closeLabel={t('web:admin.close')} aria-describedby={undefined}>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('web:admin.reportTypes.editTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            {field('category', t('web:admin.reportTypes.category'), 50)}
            {field('name', t('web:admin.reportTypes.name'), 100)}
            {field('responsible_authority', t('web:admin.reportTypes.authority'), 100)}
            {apiError ? (
              <Alert tone="danger" role="alert">
                {apiError}
              </Alert>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={update.isPending} onClick={onClose}>
              {t('web:admin.cancel')}
            </Button>
            <Button type="submit" disabled={update.isPending}>
              <Check aria-hidden />
              {t('web:admin.reportTypes.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReportTypesTable({ types }: { types: ReportType[] }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<ReportType | null>(null);

  return (
    <Card className="min-w-0 gap-0 overflow-hidden p-0">
      <div className="border-b border-border p-5">
        <h2 className="text-base font-bold">
          {t('web:admin.reportTypes.title')}
          <span aria-hidden className="ms-2 rounded-md bg-muted px-2 py-1 text-sm tabular-nums">
            {types.length}
          </span>
        </h2>
        <p className="text-xs text-muted-foreground">{t('web:admin.reportTypes.subtitle')}</p>
      </div>
      {types.length === 0 ? (
        <Empty />
      ) : (
        <Table aria-label={t('web:admin.reportTypes.title')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('web:admin.reportTypes.colCategory')}</TableHead>
              <TableHead>{t('web:admin.reportTypes.colType')}</TableHead>
              <TableHead>{t('web:admin.reportTypes.colAuthority')}</TableHead>
              <TableHead>
                <span className="sr-only">{t('web:admin.users.colActions')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.map((type) => {
              const sos = type.name === SOS_TYPE_NAME;
              return (
                <TableRow key={type.id} className={sos ? 'bg-muted' : undefined}>
                  <TableCell
                    mobileLabel={t('web:admin.reportTypes.colCategory')}
                    className="text-muted-foreground"
                  >
                    <bdi>{type.category}</bdi>
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.reportTypes.colType')} className="font-bold">
                    <bdi>{type.name}</bdi>
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.reportTypes.colAuthority')}>
                    <bdi>{type.responsible_authority}</bdi>
                  </TableCell>
                  <TableCell mobileLabel={t('web:admin.users.colActions')}>
                    <div className="flex justify-end">
                      {sos ? (
                        <span
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground"
                          title={t('web:admin.reportTypes.sosNote')}
                        >
                          <Lock className="size-3.5" aria-hidden />
                          {t('web:admin.reportTypes.protected')}
                        </span>
                      ) : (
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={t('web:admin.reportTypes.edit', { name: type.name })}
                          onClick={() => setEditing(type)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <EditReportTypeDialog type={editing} onClose={() => setEditing(null)} />
    </Card>
  );
}
