// Select on the native <select> element, styled like Input (40 px, --radius-md; DESIGN_TOKENS.md §7.2).
// Native on purpose: keyboard, screen readers, RTL and mobile pickers work without extra code, and the
// options are plain text from the caller.
import { ChevronDown } from 'lucide-react';
import type * as React from 'react';
import { Skeleton } from '../loading-skeleton';
import { cn } from '../../lib/utils';

function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  const busy = props['aria-busy'] === true || props['aria-busy'] === 'true';
  return (
    <div className="relative">
      <select
        data-slot="native-select"
        className={cn(
          'h-11 md:h-10 w-full min-w-0 appearance-none rounded-md border border-input bg-card ps-3 pe-9 text-sm text-foreground transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive',
          className,
        )}
        {...props}
        disabled={busy || props.disabled}
      />
      {busy && (
        <Skeleton className="pointer-events-none absolute inset-0 bg-muted border border-border" />
      )}
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

export { NativeSelect };
