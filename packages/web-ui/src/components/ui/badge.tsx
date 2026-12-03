// Pills (26 px, 12/700) on the semantic tokens: roles (§5.7), account/report status (§5.5), unit
// availability (§5.10) and code pills (§5.12). A badge always carries its text; status badges also take
// a leading icon, so meaning never depends on colour alone (root CLAUDE.md §9).
import { cva, type VariantProps } from 'class-variance-authority';
import type * as React from 'react';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex h-[26px] max-w-full shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs leading-none font-bold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      tone: {
        neutral: 'border-border bg-muted text-muted-foreground',
        'role-admin': 'border-role-admin-border bg-role-admin-bg text-role-admin-fg',
        'role-dispatcher':
          'border-role-dispatcher-border bg-role-dispatcher-bg text-role-dispatcher-fg',
        'role-field': 'border-role-field-border bg-role-field-bg text-role-field-fg',
        'role-citizen': 'border-role-citizen-border bg-role-citizen-bg text-role-citizen-fg',
        'status-done': 'border-transparent bg-status-done-bg text-status-done-fg',
        'status-closed': 'border-transparent bg-status-closed-bg text-status-closed-fg',
        'status-progress': 'border-transparent bg-status-progress-bg text-status-progress-fg',
        'avail-available':
          'border-avail-available-border bg-avail-available-bg text-avail-available-fg',
        'avail-busy': 'border-avail-busy-border bg-avail-busy-bg text-avail-busy-fg',
        'avail-offline': 'border-avail-offline-border bg-avail-offline-bg text-avail-offline-fg',
        code: 'code h-6 rounded-sm border-code-border bg-code-bg px-2 text-code-fg',
        'code-danger':
          'code h-6 rounded-sm border-code-danger-border bg-code-danger-bg px-2 text-code-danger-fg',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

function Badge({
  className,
  tone,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export { Badge, badgeVariants };
