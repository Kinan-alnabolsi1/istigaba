// Split login frame from the approved PDFs (Ops p01/p12, Admin p01/p13): the hero panel on the
// inline-start side (`--sidebar`: navy for Ops, near-black for Admin via [data-app="admin"]) and the
// form panel (`--card`) with the controls in its top end corner. Below `lg` the hero becomes a
// compact band above the form. No strings here: every text comes from the app (packages/i18n).
import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark } from './brand-mark';

export interface AuthLayoutProps {
  brandName: string;
  /** Alt text of the brand mark (`web:brand.mark`). */
  brandLabel: string;
  /** Console name, display-hero 40/700. */
  title: string;
  description: string;
  accessNote: string;
  /** Admin shows a lock next to the access note (Admin PDF p01). */
  accessNoteIcon?: boolean;
  /** Language and theme controls. */
  controls?: ReactNode;
  children: ReactNode;
}

export function AuthLayout({
  brandName,
  brandLabel,
  title,
  description,
  accessNote,
  accessNoteIcon = false,
  controls,
  children,
}: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-stretch lg:bg-card lg:p-0">
      <aside className="flex w-full max-w-[420px] items-center gap-3 rounded-t-xl bg-sidebar px-5 py-4 text-text-on-chrome lg:max-w-none lg:flex-col lg:items-start lg:justify-between lg:rounded-none lg:p-12">
        <div className="flex items-center gap-3">
          <BrandMark label={brandLabel} size={44} />
          <span className="text-lg font-bold lg:text-xl">{brandName}</span>
        </div>
        <div className="flex min-w-0 max-w-[420px] flex-col gap-3 max-lg:border-s max-lg:border-sidebar-border max-lg:ps-3">
          <h1 className="text-sm font-semibold leading-snug lg:text-[40px] lg:font-bold">
            {title}
          </h1>
          <p className="hidden text-base leading-7 text-text-on-chrome-muted lg:block">
            {description}
          </p>
        </div>
        <p className="hidden items-center gap-2 border-t border-sidebar-border pt-5 text-sm text-text-on-chrome-muted lg:flex">
          {accessNoteIcon ? <Lock className="size-4 shrink-0" aria-hidden /> : null}
          {accessNote}
        </p>
      </aside>
      <main className="relative flex w-full max-w-[420px] flex-col items-center justify-center gap-5 rounded-b-xl border border-t-0 border-border bg-card p-5 sm:p-7 lg:max-w-none lg:rounded-none lg:border-0 lg:py-24">
        <div className="w-full max-w-[400px]">{children}</div>
        {controls && (
          <div className="flex w-full flex-wrap items-center justify-center gap-3 border-t border-border pt-4 lg:absolute lg:end-6 lg:top-5 lg:w-auto lg:border-0 lg:pt-0">
            {controls}
          </div>
        )}
      </main>
    </div>
  );
}
