// shadcn/ui Button (new-york-v4 registry) with the Istigaba overrides from DESIGN_TOKENS.md §8.1.
// Semantic tokens only: no palette colours, no literal white/black.
import type * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  // Focus: the global 2 px `--ring` outline with 2 px offset (DESIGN_TOKENS.md §7.4).
  "inline-flex max-w-full cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-bold whitespace-normal text-center leading-5 wrap-break-word transition-[background-color,color,border-color,box-shadow] motion-reduce:transition-none duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover active:bg-primary-pressed active:shadow-none',
        destructive:
          'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive-hover active:shadow-none focus-visible:ring-destructive/20',
        outline:
          'border border-border-subtle bg-card text-foreground shadow-xs hover:border-input hover:bg-muted active:bg-state-hover active:shadow-none',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-state-hover',
        ghost: 'hover:bg-state-hover hover:text-foreground',
        link: 'text-link underline-offset-4 hover:text-link-hover hover:underline',
      },
      size: {
        default: 'min-h-11 md:min-h-10 px-4 py-2 has-[>svg]:px-3',
        sm: 'min-h-11 md:min-h-9 py-1.5 gap-1.5 px-3 has-[>svg]:px-2.5',
        lg: 'min-h-11 py-2 px-6 has-[>svg]:px-4',
        icon: 'size-11 shrink-0 md:size-10',
        'icon-sm': 'size-11 shrink-0 md:size-9',
        'icon-lg': 'size-11 shrink-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
