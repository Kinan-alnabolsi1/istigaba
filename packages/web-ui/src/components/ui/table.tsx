// Data table on the card surface (design Admin p02/p07/p08): header row on --muted, 1 px row dividers,
// text-start alignment so it reads correctly in RTL and LTR. Use labelled rows below 36rem, or below
// 64rem for dense tables. Measure the panel so a sidebar or a neighbouring map is accounted for.
import type * as React from 'react';
import { cn } from '../../lib/utils';

function Table({
  className,
  wide = false,
  ...props
}: React.ComponentProps<'table'> & { wide?: boolean }) {
  return (
    <div
      data-slot="table-container"
      className={cn(
        'relative w-full overflow-x-auto overscroll-x-contain',
        wide ? '@container/wide' : '@container',
      )}
    >
      <table
        data-slot="table"
        className={cn(
          'w-full @max-xl:block @max-5xl/wide:block caption-bottom text-sm leading-5',
          className,
        )}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
  return (
    <thead
      data-slot="table-header"
      className={cn('bg-muted @max-xl:sr-only @max-5xl/wide:sr-only', className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<'tbody'>) {
  return (
    <tbody
      data-slot="table-body"
      className={cn('@max-xl:block @max-5xl/wide:block', className)}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<'tr'>) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        'border-b border-border transition-colors @max-xl:grid @max-xl:grid-cols-2 @max-xl:gap-3 @max-xl:p-4 @max-5xl/wide:grid @xl:@max-5xl/wide:grid-cols-3 @max-5xl/wide:gap-3 @max-5xl/wide:p-4 duration-150 hover:bg-state-hover',
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th
      data-slot="table-head"
      scope="col"
      className={cn(
        'h-11 px-3 text-start align-middle text-xs font-bold whitespace-nowrap text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

function TableCell({
  className,
  mobileLabel,
  children,
  ...props
}: React.ComponentProps<'td'> & { mobileLabel?: string }) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        'px-3 py-3.5 text-start align-middle min-w-0 flex-col items-start gap-1 wrap-anywhere @max-5xl/wide:flex @max-5xl/wide:p-0 @max-xl:flex @max-xl:p-0 @max-xl:first:col-span-full @max-xl:[&:has(button[data-slot=button])]:col-span-full',
        className,
      )}
      {...props}
    >
      {mobileLabel && (
        <span
          aria-hidden
          className="hidden text-xs font-medium text-muted-foreground @max-xl:block @max-5xl/wide:block"
        >
          {mobileLabel}
        </span>
      )}
      {children}
    </td>
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<'caption'>) {
  return (
    <caption
      data-slot="table-caption"
      className={cn('mt-4 text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

export { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow };
