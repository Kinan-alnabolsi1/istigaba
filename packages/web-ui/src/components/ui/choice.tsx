// Checkbox and radio "cards" on native inputs (design Admin p03 role cards, p05 permission rows, p07
// availability). The whole card is the label, so the click target is large; the native input keeps
// keyboard and screen-reader behaviour. Selection is shown by the control and a border, not colour alone.
import type * as React from 'react';
import { cn } from '../../lib/utils';

const cardClass =
  'flex cursor-pointer items-center gap-3 rounded-md border border-input bg-card px-4 py-3 text-sm transition-colors duration-150 hover:bg-state-hover has-[:checked]:border-2 has-[:checked]:border-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60';

function Checkbox({ className, ...props }: Omit<React.ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      className={cn('size-5 shrink-0 accent-primary', className)}
      {...props}
    />
  );
}

function ChoiceCard({
  className,
  children,
  type,
  ...input
}: Omit<React.ComponentProps<'input'>, 'type' | 'children'> & {
  type: 'checkbox' | 'radio';
  children: React.ReactNode;
}) {
  return (
    <label data-slot="choice-card" className={cn(cardClass, className)}>
      <input type={type} className="size-5 shrink-0 accent-primary" {...input} />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

export { Checkbox, ChoiceCard };
