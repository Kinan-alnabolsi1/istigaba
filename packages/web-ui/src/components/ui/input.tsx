// shadcn/ui Input (new-york-v4) with the DESIGN_TOKENS.md §8.1 override: h-10, rounded-md (9 px),
// border `--input`, body text 14, placeholder token. Focus uses the global 2 px `--ring` outline
// with 2 px offset (§7.4). Invalid state changes the border and is always paired with a text error.
import type * as React from 'react';
import { cn } from '../../lib/utils';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-11 md:h-10 w-full min-w-0 max-w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground transition-colors duration-150 ease-out placeholder:text-text-placeholder',
        'disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-text-disabled',
        'aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
