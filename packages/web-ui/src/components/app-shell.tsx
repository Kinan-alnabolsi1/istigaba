// Console shell from the approved PDFs (Ops p02/p13, Admin p02/p14): a 228 px sidebar on the
// inline-start side (`--sidebar`, brand block, navigation, user block) and a 60 px top bar
// (`--topbar`, page title 18/700 + caption subtitle, actions) above the content (padding 16 x 20).
// DESIGN_TOKENS.md §7.1/§7.2. No strings here: the app passes every text.
import type { ReactNode } from 'react';
import { BrandMark } from './brand-mark';

export interface AppShellProps {
  brand: { name: string; subtitle: string; markLabel: string };
  /** Accessible name of the navigation landmark. */
  navLabel: string;
  /** Sidebar navigation items (empty in S1; screens arrive in later slices). */
  nav?: ReactNode;
  title: string;
  subtitle?: string;
  /** Top-bar end: language and theme controls (later: live status, notifications). */
  actions?: ReactNode;
  /** The user block at the bottom of the sidebar. */
  user: ReactNode;
  children: ReactNode;
}

export function AppShell({
  brand,
  navLabel,
  nav,
  title,
  subtitle,
  actions,
  user,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background md:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-4 bg-sidebar px-3 py-4 text-sidebar-foreground md:sticky md:top-0 md:h-dvh md:w-[228px]">
        <div className="flex items-center gap-2.5 px-1">
          <BrandMark label={brand.markLabel} size={36} />
          <div className="min-w-0">
            <p className="truncate text-base leading-[1.35] font-bold text-text-on-chrome">
              {brand.name}
            </p>
            <p className="truncate text-xs text-sidebar-muted-foreground">{brand.subtitle}</p>
          </div>
        </div>
        <nav aria-label={navLabel} className="flex flex-1 flex-col gap-1">
          {nav}
        </nav>
        <div className="border-t border-sidebar-border pt-3">{user}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[60px] shrink-0 items-center justify-between gap-4 border-b border-border bg-topbar px-5">
          <div className="min-w-0">
            <h1 className="truncate text-lg leading-[1.35] font-bold">{title}</h1>
            {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </header>
        <main className="flex-1 px-5 py-4">{children}</main>
      </div>
    </div>
  );
}
