import { ChevronLeft, ChevronRight } from 'lucide-react';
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
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {summary}
      </p>
      <div className="flex w-full gap-2 max-sm:[&>button]:flex-1 sm:w-auto">
        <Button variant="outline" disabled={!hasPrevious} onClick={onPrevious}>
          <ChevronLeft aria-hidden className="size-4 rtl:-scale-x-100" />
          {previousLabel}
        </Button>
        <Button variant="outline" disabled={!hasNext} onClick={onNext}>
          {nextLabel}
          <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
        </Button>
      </div>
    </div>
  );
}
