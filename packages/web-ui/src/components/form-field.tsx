// Accessible form fields: visible label, aria-invalid, and aria-describedby pointing at the hint and
// the error text. No strings here: labels and messages come from the caller (packages/i18n).
// Type per DESIGN_TOKENS.md §6.3: label-web 12/700, helper caption 12, error 12/700 `--danger-text`.
import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useId, useState, type ComponentProps } from 'react';
import { cn } from '../lib/utils';
import { Input } from './ui/input';
import { Label } from './ui/label';

interface FieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  /** Classes for the input itself (`className` styles the field wrapper), e.g. `num` (rule 6). */
  inputClassName?: string | undefined;
}

function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  const value = ids.filter(Boolean).join(' ');
  return value === '' ? undefined : value;
}

function FieldMessages({
  hintId,
  hint,
  errorId,
  error,
}: {
  hintId: string;
  hint?: string | undefined;
  errorId: string;
  error?: string | undefined;
}) {
  return (
    <>
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-xs font-bold text-danger-text">
          {error}
        </p>
      ) : null}
    </>
  );
}

export const TextField = forwardRef<HTMLInputElement, FieldProps>(function TextField(
  { label, error, hint, className, inputClassName, ...input },
  ref,
) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        ref={ref}
        id={id}
        className={inputClassName}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint && hintId, error && errorId)}
        {...input}
      />
      <FieldMessages hintId={hintId} hint={hint} errorId={errorId} error={error} />
    </div>
  );
});

// `dir` is not accepted: the input keeps the page direction so `pe-10` and the toggle's `end-0`
// always land on the same side (an LTR input in an RTL page would put the eye over the text).
interface PasswordFieldProps extends Omit<FieldProps, 'type' | 'dir'> {
  /** aria-label and tooltip of the toggle while the password is hidden (i18n). */
  showLabel: string;
  /** aria-label and tooltip of the toggle while the password is visible (i18n). */
  hideLabel: string;
}

/**
 * Password input with the show/hide toggle inside the field, at the inline end (mirrors in RTL).
 * Hidden → Eye (press to reveal); visible → EyeOff (press to hide). 40x40 hit area (§7.2 web
 * minimum) inside the 40 px input; focus ring from the global :focus-visible rule (§7.4).
 */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(
    { label, error, hint, showLabel, hideLabel, className, inputClassName, ...input },
    ref,
  ) {
    const id = useId();
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    const [visible, setVisible] = useState(false);
    const toggleLabel = visible ? hideLabel : showLabel;
    const Icon = visible ? EyeOff : Eye;
    return (
      <div className={cn('flex flex-col gap-1.5', className)}>
        <Label htmlFor={id}>{label}</Label>
        <div className="relative">
          <Input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(hint && hintId, error && errorId)}
            // Keeps the page direction so `pe-10` and the toggle's `end-0` stay on the same side.
            className={cn('pe-11 md:pe-10', inputClassName)}
            {...input}
          />
          <button
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            aria-pressed={visible}
            aria-controls={id}
            onClick={() => setVisible((v) => !v)}
            className="absolute end-0 top-0 grid size-11 md:size-10 place-items-center rounded-md text-muted-foreground transition-colors duration-150 ease-out hover:bg-state-hover hover:text-foreground"
          >
            <Icon className="size-[18px]" aria-hidden="true" />
          </button>
        </div>
        <FieldMessages hintId={hintId} hint={hint} errorId={errorId} error={error} />
      </div>
    );
  },
);
