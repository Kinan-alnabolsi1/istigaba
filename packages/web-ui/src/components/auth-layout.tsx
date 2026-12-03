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
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-card lg:grid-cols-2 lg:grid-rows-1">
      <aside className="flex flex-col gap-6 bg-sidebar p-6 text-text-on-chrome lg:justify-between lg:gap-0 lg:p-12">
        <div className="flex items-center gap-3">
          <BrandMark label={brandLabel} size={36} />
          <span className="text-xl leading-[1.35] font-bold">{brandName}</span>
        </div>
        <div className="flex max-w-[420px] flex-col gap-3">
          <h1 className="text-2xl leading-[1.35] font-bold lg:text-[40px]">{title}</h1>
          <p className="hidden text-[15px] text-text-on-chrome-muted lg:block">{description}</p>
        </div>
        <p className="hidden items-center gap-2 text-xs text-text-on-chrome-muted lg:flex">
          {accessNoteIcon ? <Lock className="size-3.5 shrink-0" aria-hidden="true" /> : null}
          {accessNote}
        </p>
      </aside>
      <main className="relative flex items-center justify-center px-5 pt-20 pb-12 lg:py-16">
        {controls ? (
          <div className="absolute end-5 top-4 flex items-center gap-2">{controls}</div>
        ) : null}
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}
