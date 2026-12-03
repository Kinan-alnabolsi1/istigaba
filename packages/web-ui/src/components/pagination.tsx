// Table footer (design Admin p02/p08): a summary on the start side ("Showing 1–10 of 1,248 users"),
// Previous / Next on the end side. No strings here: the caller passes the summary and the labels.
import { Button } from './ui/button';

export interface PaginationProps {
  summary: string;
  previousLabel: string;
  nextLabel: string;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

export function Pagination({
  summary,
  previousLabel,
  nextLabel,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
}: PaginationProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
      <p className="num text-sm text-muted-foreground" aria-live="polite">
        {summary}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" disabled={!hasPrevious} onClick={onPrevious}>
          {previousLabel}
        </Button>
        <Button variant="outline" disabled={!hasNext} onClick={onNext}>
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
