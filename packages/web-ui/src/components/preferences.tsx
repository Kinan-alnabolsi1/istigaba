import type { ThemePreference } from '@istigaba/config';
import type { Language } from '@istigaba/i18n';
import { Check, ChevronDown, Globe2, Monitor, Moon, Sun } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

const modes = { system: Monitor, light: Sun, dark: Moon } as const;
const control =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-md px-2.5 text-sm font-semibold text-foreground hover:bg-state-hover focus-visible:bg-state-hover data-[state=open]:bg-muted transition-colors duration-150';

export function ThemeSwitcher({
  value,
  onChange,
  labels,
  dir,
}: {
  value: ThemePreference;
  onChange: (value: ThemePreference) => void;
  labels: { label: string; system: string; light: string; dark: string };
  dir?: 'ltr' | 'rtl';
}) {
  const Current = modes[value];
  return (
    <DropdownMenu.Root modal={false} dir={dir ?? 'ltr'}>
      <DropdownMenu.Trigger
        type="button"
        aria-label={labels.label}
        aria-description={labels[value]}
        title={labels[value]}
        className={control + ' group'}
      >
        <Current className="size-[19px]" aria-hidden />
        <ChevronDown
          className="size-3.5 text-muted-foreground motion-safe:transition-transform group-data-[state=open]:rotate-180"
          aria-hidden
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="center"
          sideOffset={6}
          collisionPadding={12}
          aria-label={labels.label}
          className="z-[1200] w-48 max-w-[calc(100vw-1.5rem)] rounded-lg border border-border bg-card p-1.5 text-card-foreground shadow-popover"
        >
          <DropdownMenu.Label className="px-3 py-2 text-xs font-semibold text-muted-foreground">
            {labels.label}
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={value}>
            {(['system', 'light', 'dark'] as const).map((mode) => {
              const Icon = modes[mode];
              return (
                <DropdownMenu.RadioItem
                  key={mode}
                  value={mode}
                  onSelect={() => onChange(mode)}
                  className="flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-md px-3 text-sm font-medium data-[state=checked]:bg-surface-selected data-[state=checked]:font-bold data-[highlighted]:bg-muted data-[highlighted]:ring-1 data-[highlighted]:ring-inset data-[highlighted]:ring-border-subtle"
                >
                  <Icon className="size-[18px]" aria-hidden />
                  {labels[mode]}
                  <DropdownMenu.ItemIndicator className="ms-auto">
                    <Check className="size-4" strokeWidth={2.5} aria-hidden />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              );
            })}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Show the destination language in its own script. */
export function LanguageSwitcher({
  value,
  onChange,
  labels,
}: {
  value: Language;
  onChange: (value: Language) => void;
  labels: { label: string; ar: string; en: string };
}) {
  const next = value === 'ar' ? 'en' : 'ar';
  return (
    <button
      type="button"
      className={control}
      lang={next}
      aria-description={labels.label}
      onClick={() => onChange(next)}
    >
      <Globe2 className="size-[18px]" aria-hidden />
      <bdi>{labels[next]}</bdi>
    </button>
  );
}
