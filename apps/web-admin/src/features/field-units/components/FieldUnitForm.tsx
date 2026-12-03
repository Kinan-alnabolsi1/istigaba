// The unit fields shared by the "New field unit" panel (design Admin p07) and the edit dialog (no design,
// needs review). Type select = FIELD_UNIT_TYPES; a stored type outside that list (S2 Q13) is offered as an
// extra option and kept unless the admin picks another.
import { FIELD_UNIT_TYPES } from '@istigaba/config';
import { ChoiceCard, Label, NativeSelect, TextField } from '@istigaba/web-ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { UnitAvailability } from '../api/fieldUnits.api';
import type { FieldUnitValues } from '../schemas/fieldUnit.schema';

const AVAILABILITY: readonly UnitAvailability[] = ['available', 'busy', 'offline'];

export type FieldUnitErrors = Partial<Record<keyof FieldUnitValues, string>>;

interface Props {
  values: FieldUnitValues;
  errors: FieldUnitErrors;
  onChange: (values: FieldUnitValues) => void;
  /** The stored type when editing, offered even if it is not one of the four. */
  storedType?: string;
  availabilityLabel: string;
  availabilityAs: 'radio' | 'select';
}

export function FieldUnitForm({
  values,
  errors,
  onChange,
  storedType,
  availabilityLabel,
  availabilityAs,
}: Props) {
  const { t } = useTranslation();
  const id = useId();
  const set = <K extends keyof FieldUnitValues>(key: K, value: FieldUnitValues[K]) =>
    onChange({ ...values, [key]: value });
  const extraType =
    storedType !== undefined && !(FIELD_UNIT_TYPES as readonly string[]).includes(storedType)
      ? storedType
      : null;

  return (
    <>
      <TextField
        label={t('web:admin.fieldUnits.name')}
        hint={t('web:admin.fieldUnits.nameHint')}
        maxLength={150}
        value={values.name}
        error={errors.name}
        onChange={(e) => set('name', e.target.value)}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-type`}>{t('web:admin.fieldUnits.type')}</Label>
        <NativeSelect
          id={`${id}-type`}
          value={values.unit_type}
          aria-invalid={errors.unit_type ? true : undefined}
          onChange={(e) => set('unit_type', e.target.value)}
        >
          {extraType !== null ? (
            <option value={extraType}>
              {t('web:admin.fieldUnits.currentType', { type: extraType })}
            </option>
          ) : null}
          {FIELD_UNIT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </NativeSelect>
      </div>
      {availabilityAs === 'radio' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-bold">{availabilityLabel}</legend>
          {AVAILABILITY.map((a) => (
            <ChoiceCard
              key={a}
              type="radio"
              name={`${id}-availability`}
              value={a}
              checked={values.availability === a}
              onChange={() => set('availability', a)}
            >
              <span className="font-bold">{t(`web:admin.fieldUnits.availabilityLabels.${a}`)}</span>
            </ChoiceCard>
          ))}
        </fieldset>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-availability`}>{availabilityLabel}</Label>
          <NativeSelect
            id={`${id}-availability`}
            value={values.availability}
            onChange={(e) => set('availability', e.target.value as UnitAvailability)}
          >
            {AVAILABILITY.map((a) => (
              <option key={a} value={a}>
                {t(`web:admin.fieldUnits.availabilityLabels.${a}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={t('web:admin.fieldUnits.latitude')}
          inputMode="decimal"
          dir="ltr"
          inputClassName="num"
          value={values.latitude}
          error={errors.latitude}
          onChange={(e) => set('latitude', e.target.value)}
        />
        <TextField
          label={t('web:admin.fieldUnits.longitude')}
          inputMode="decimal"
          dir="ltr"
          inputClassName="num"
          value={values.longitude}
          error={errors.longitude}
          onChange={(e) => set('longitude', e.target.value)}
        />
      </div>
    </>
  );
}
