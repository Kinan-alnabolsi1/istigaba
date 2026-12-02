// Theme and language controls shared by web-ops and web-admin. No strings here: labels come from
// @istigaba/i18n via the app. Selection is never shown by colour alone (fill + weight/border +
// aria-pressed / aria-checked).
import type { ThemePreference } from '@istigaba/config';
import type { Language } from '@istigaba/i18n';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
import { cn } from '../lib/utils';

/** Theme: a 3-option radio group (system, light, dark) with Monitor, Sun and Moon icons. */
export function ThemeSwitcher(props: {
  value: ThemePreference;
  onChange: (value: ThemePreference) => void;
  labels: { label: string; system: string; light: string; dark: string };
}) {
  const { labels, value, onChange } = props;
  const options: { value: ThemePreference; label: string; Icon: LucideIcon }[] = [
    { value: 'system', label: labels.system, Icon: Monitor },
    { value: 'light', label: labels.light, Icon: Sun },
    { value: 'dark', label: labels.dark, Icon: Moon },
  ];
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // WAI-ARIA radio group: arrows move and select; Left/Right follow the reading direction.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const forward = ['ArrowDown', rtl ? 'ArrowLeft' : 'ArrowRight'];
    const backward = ['ArrowUp', rtl ? 'ArrowRight' : 'ArrowLeft'];
    let next = -1;
    if (forward.includes(event.key)) next = (index + 1) % options.length;
    else if (backward.includes(event.key)) next = (index - 1 + options.length) % options.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = options.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const option = options[next];
    if (!option) return;
    onChange(option.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={labels.label}
      className="inline-flex h-9 items-center gap-0.5 rounded-md border border-input bg-card p-0.5"
    >
      {options.map(({ value: option, label, Icon }, index) => {
        const checked = option === value;
        return (
          <button
            key={option}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'group relative grid size-8 place-items-center rounded-unit border transition-colors duration-150 ease-out',
              checked
                ? 'border-selected-border bg-surface-selected text-foreground'
                : 'border-transparent text-muted-foreground hover:bg-state-hover hover:text-foreground',
            )}
          >
            <Icon className="size-4" strokeWidth={checked ? 2.5 : 2} aria-hidden="true" />
            {/* Tooltip (visual; the accessible name is aria-label). */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-full z-10 mt-1.5 rounded-sm bg-foreground px-2 py-1 text-xs font-bold whitespace-nowrap text-background opacity-0 shadow-popover transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Language: the design's segmented control ("عربي | EN"). The short text is visible; the full
 * language name is the accessible name. Active segment: `--primary` fill + bold + aria-pressed.
 */
export function LanguageSwitcher(props: {
  value: Language;
  onChange: (value: Language) => void;
  labels: { label: string; ar: string; en: string; arShort?: string; enShort?: string };
}) {
  const { labels, value, onChange } = props;
  const options = [
    { value: 'ar' as const, name: labels.ar, short: labels.arShort ?? labels.ar },
    { value: 'en' as const, name: labels.en, short: labels.enShort ?? labels.en },
  ];
  return (
    <div
      role="group"
      aria-label={labels.label}
      className="inline-flex h-9 overflow-hidden rounded-md border border-input bg-card"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            lang={option.value}
            aria-label={option.name}
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-w-14 px-3 text-xs transition-colors duration-150 ease-out',
              selected
                ? 'bg-primary font-bold text-primary-foreground'
                : 'font-medium text-foreground hover:bg-state-hover',
            )}
          >
            {option.short}
          </button>
        );
      })}
    </div>
  );
}
