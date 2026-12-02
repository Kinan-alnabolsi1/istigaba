// shadcn/ui Label on the radix-ui primitive.
import type * as React from 'react';
import { Label as LabelPrimitive } from 'radix-ui';
import { cn } from '../../lib/utils';

function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      // label-web: 12/700 `--text-secondary` (DESIGN_TOKENS.md §6.3, §5.2).
      className={cn('text-xs font-bold text-text-secondary select-none', className)}
      {...props}
    />
  );
}

export { Label };
