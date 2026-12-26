// Sidebar user block from the approved PDFs (Ops p02): avatar initial, name, role and a sign-out
// icon button. The name can be wrapped by the app (e.g. a link to the profile) via renderName.
import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';

export interface UserBlockProps {
  name: string;
  role: string;
  signOutLabel: string;
  onSignOut: () => void;
  /** Wraps the name (for example a router link to the profile page). */
  renderName?: (name: ReactNode) => ReactNode;
}

export function UserBlock({ name, role, signOutLabel, onSignOut, renderName }: UserBlockProps) {
  const initial = Array.from(name.trim())[0] ?? '';
  const nameNode = (
    <span className="line-clamp-2 wrap-anywhere text-sm font-bold text-text-on-chrome">{name}</span>
  );
  return (
    <div className="flex items-center gap-2.5 px-1">
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-sidebar-accent text-sm font-bold text-sidebar-accent-foreground"
      >
        {initial}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        {renderName ? renderName(nameNode) : nameNode}
        <span className="truncate text-xs text-sidebar-muted-foreground">{role}</span>
      </div>
      <button
        type="button"
        aria-label={signOutLabel}
        title={signOutLabel}
        onClick={onSignOut}
        className="grid size-11 md:size-10 shrink-0 place-items-center rounded-md text-sidebar-foreground transition-colors duration-150 ease-out hover:bg-sidebar-hover focus-visible:outline-sidebar-ring"
      >
        {/* The arrow points out of the sidebar in both directions. */}
        <LogOut className="size-[18px] rtl:-scale-x-100" aria-hidden="true" />
      </button>
    </div>
  );
}
