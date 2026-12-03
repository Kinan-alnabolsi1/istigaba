// "Add a report type" (design Admin p06): category from the existing ones or a new one (S2 Q15), type
// name and suggested authority. 409 report_type_taken / protected_report_type are shown localized.
import { Alert, Button, Card, Label, NativeSelect, TextField } from '@istigaba/web-ui';
import { errorMessage, fieldErrors } from '@istigaba/web-ui/auth';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCreateReportType } from '../api/reportTypes.api';
import {
  NEW_CATEGORY,
  reportTypeSchema,
  type ReportTypeValues,
} from '../schemas/reportType.schema';

type Errors = Partial<Record<keyof ReportTypeValues, string>>;

export function AddReportTypeCard({ categories }: { categories: string[] }) {
  const { t } = useTranslation();
  const id = useId();
  const create = useCreateReportType();
  const [choice, setChoice] = useState(categories[0] ?? NEW_CATEGORY);
  const [newCategory, setNewCategory] = useState('');
  const [name, setName] = useState('');
  const [authority, setAuthority] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saved, setSaved] = useState(false);
  const category = choice === NEW_CATEGORY ? newCategory : choice;

  function submit() {
    setSaved(false);
    const parsed = reportTypeSchema.safeParse({ category, name, responsible_authority: authority });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues)
        next[issue.path[0] as keyof ReportTypeValues] = t(issue.message);
      setErrors(next);
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: () => {
        setName('');
        setAuthority('');
        setNewCategory('');
        setChoice(parsed.data.category);
        setSaved(true);
      },
      onError: (error) => setErrors(fieldErrors(error) as Errors),
    });
  }

  const apiError =
    create.isError && Object.keys(fieldErrors(create.error)).length === 0
      ? errorMessage(t, create.error)
      : null;

  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-base font-bold">{t('web:admin.reportTypes.addTitle')}</h2>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-category`}>{t('web:admin.reportTypes.category')}</Label>
          <NativeSelect
            id={`${id}-category`}
            value={choice}
            onChange={(e) => setChoice(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value={NEW_CATEGORY}>{t('web:admin.reportTypes.newCategory')}</option>
          </NativeSelect>
        </div>
        {choice === NEW_CATEGORY ? (
          <TextField
            label={t('web:admin.reportTypes.newCategoryName')}
            value={newCategory}
            maxLength={50}
            error={errors.category}
            onChange={(e) => setNewCategory(e.target.value)}
          />
        ) : null}
        <TextField
          label={t('web:admin.reportTypes.name')}
          hint={t('web:admin.reportTypes.nameHint')}
          value={name}
          maxLength={100}
          error={errors.name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label={t('web:admin.reportTypes.authority')}
          value={authority}
          maxLength={100}
          error={errors.responsible_authority}
          onChange={(e) => setAuthority(e.target.value)}
        />
        {apiError ? (
          <Alert tone="danger" role="alert">
            {apiError}
          </Alert>
        ) : null}
        {saved ? (
          <Alert tone="success" role="status">
            {t('web:admin.saved')}
          </Alert>
        ) : null}
        <Button type="submit" variant="outline" disabled={create.isPending}>
          <Plus aria-hidden />
          {t('web:admin.reportTypes.add')}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">{t('web:admin.reportTypes.noDelete')}</p>
    </Card>
  );
}
