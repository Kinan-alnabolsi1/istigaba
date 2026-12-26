// Console shell from the approved PDFs (Ops p02/p13, Admin p02/p14): a 228 px sidebar on the
// inline-start side (`--sidebar`, brand block, navigation, user block) and a 60 px top bar
// (`--topbar`, page title 18/700 + caption subtitle, actions) above the content (padding 16 x 20).
// DESIGN_TOKENS.md §7.1/§7.2. No strings here: the app passes every text.
import { type ReactNode, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './brand-mark';

export interface AppShellProps {
  brand: { name: string; subtitle: string; markLabel: string };
  /** Accessible name of the navigation landmark. */
  navLabel: string;
  /** Sidebar navigation items (empty in S1; screens arrive in later slices). */
  nav?: ReactNode;
  title: string;
  subtitle?: string;
  titleStatus?: ReactNode;
  /** Top-bar end: language and theme controls (later: live status, notifications). */
  actions?: ReactNode;
  preferences?: ReactNode;
  /** The user block at the bottom of the sidebar. */
  user: ReactNode;
  children: ReactNode;
}

const compactQuery =
  typeof window === 'undefined' ? undefined : window.matchMedia?.('(width < 48rem)');
function subscribe(listener: () => void) {
  compactQuery?.addEventListener('change', listener);
  return () => compactQuery?.removeEventListener('change', listener);
}
export function AppShell({
  brand,
  navLabel,
  nav,
  title,
  subtitle,
  titleStatus,
  actions,
  preferences,
  user,
  children,
}: AppShellProps) {
  const compact = useSyncExternalStore(
    subscribe,
    () => compactQuery?.matches ?? false,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const navId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex min-h-dvh flex-col bg-background md:flex-row">
      <aside
        className="flex w-full shrink-0 flex-col bg-sidebar px-3 py-2 text-sidebar-foreground md:sticky md:top-0 md:h-dvh md:w-[228px] md:overflow-y-auto md:py-5"
        onKeyDown={(e) => {
          if (open && e.key === 'Escape') {
            setOpen(false);
            trigger.current?.focus();
          }
        }}
      >
        <div className="flex items-center gap-2.5 px-1 md:px-2">
          <BrandMark label={brand.markLabel} size={36} />
          <div className="min-w-0">
            <p className="truncate text-base leading-[1.35] font-bold text-text-on-chrome">
              {brand.name}
            </p>
            <p className="truncate text-xs text-sidebar-muted-foreground">{brand.subtitle}</p>
          </div>
          <button
            type="button"
            ref={trigger}
            className="ms-auto grid size-11 place-items-center rounded-md hover:bg-sidebar-hover md:hidden"
            aria-label={navLabel}
            aria-expanded={open}
            aria-controls={navId}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
        <div
          id={navId}
          className={`${open ? 'flex' : 'hidden'} mt-4 flex-1 flex-col gap-4 border-t border-sidebar-border pt-4 md:flex`}
          onClickCapture={(event) => {
            if (event.target instanceof Element && event.target.closest('a')) setOpen(false);
          }}
        >
          <nav aria-label={navLabel} className="flex flex-1 flex-col gap-1">
            {nav}
          </nav>
          {compact && preferences && (
            <div className="flex justify-center rounded-lg bg-sidebar-hover p-1 text-sidebar-foreground [&_button]:text-sidebar-foreground [&_button:hover]:bg-sidebar-hover [&_button[data-state=open]]:bg-sidebar-hover [&_svg]:text-sidebar-foreground [&_span]:bg-sidebar-border">
              {preferences}
            </div>
          )}
          <div className="border-t border-sidebar-border pt-3">{user}</div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-[60px] shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border bg-topbar px-4 py-3 sm:px-5 lg:py-2">
          <div className="min-w-0 flex-1 basis-40">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="wrap-anywhere text-lg leading-[1.35] font-bold">{title}</h1>
              {titleStatus}
            </div>
            {subtitle ? <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p> : null}
          </div>
          {actions || (!compact && preferences) ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2 empty:hidden">
              {actions}
              {!compact && preferences}
            </div>
          ) : null}
        </header>
        <main className="min-w-0 flex-1 px-4 py-4 sm:px-5">{children}</main>
      </div>
    </div>
  );
}
