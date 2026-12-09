// Anonymous reporter identity disclosure (FR-037, design Admin p09-p11): request card → audited
// confirmation dialog → revealed identity. The identity is kept only in this page's state and dropped on
// "Hide and close", on a new request and when the page unmounts (H1, web-admin CLAUDE.md).
import { useEffect, useState } from 'react';
import { useCurrentUser } from '../../auth';
import { useRevealIdentity, type RevealedIdentity } from '../api/identityReveal.api';
import { RestrictedStrip } from '../components/RestrictedStrip';
import { RevealConfirmDialog } from '../components/RevealConfirmDialog';
import { RevealHistoryPanel } from '../components/RevealHistoryPanel';
import { RevealRequestCard } from '../components/RevealRequestCard';
import { RevealedIdentityCard } from '../components/RevealedIdentityCard';

interface Revealed {
  identity: RevealedIdentity;
  reason: string;
}

export function IdentityRevealPage() {
  const { data: me } = useCurrentUser();
  const reveal = useRevealIdentity();
  const { reset } = reveal;
  const [pendingReportId, setPendingReportId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Revealed | null>(null);
  const canViewHistory = me?.permissions.includes('audit.view') ?? false;

  // Leaving the page drops the identity from the mutation as well as from state.
  useEffect(() => reset, [reset]);

  const hide = () => {
    setRevealed(null);
    reset();
  };

  return (
    <div className="flex flex-col">
      <RestrictedStrip />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
        {revealed ? (
          <RevealedIdentityCard
            identity={revealed.identity}
            reason={revealed.reason}
            onHide={hide}
          />
        ) : (
          <RevealRequestCard
            onContinue={(reportId) => {
              reset();
              setPendingReportId(reportId);
            }}
          />
        )}
        {canViewHistory ? <RevealHistoryPanel /> : null}
      </div>
      {pendingReportId !== null ? (
        <RevealConfirmDialog
          key={pendingReportId}
          reportId={pendingReportId}
          actorName={me?.full_name ?? ''}
          pending={reveal.isPending}
          error={reveal.isError ? reveal.error : null}
          onCancel={() => {
            setPendingReportId(null);
            reset();
          }}
          onConfirm={(reason) =>
            reveal.mutate(
              { reportId: pendingReportId, reason },
              {
                onSuccess: (identity) => {
                  setPendingReportId(null);
                  setRevealed({ identity, reason });
                  // The identity now lives only in `revealed`; drop it from the mutation state.
                  reset();
                },
              },
            )
          }
        />
      ) : null}
    </div>
  );
}
