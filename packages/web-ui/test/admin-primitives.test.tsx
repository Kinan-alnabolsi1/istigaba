// S2 Part C shared primitives (docs/plans/S2.md §9.2): dialog, confirm dialog, badge, table, select,
// choice cards and pagination. Semantic tokens and logical properties only; focus trap and Escape from
// radix; the destructive action runs only from the confirm button.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  Badge,
  ChoiceCard,
  ConfirmDialog,
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  NativeSelect,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../src';

const HARD_CODED =
  /\b(?:bg|text|border|ring)-(?:white|black|(?:red|blue|green|gray|slate|zinc|neutral)-\d{2,3})\b|#[0-9a-f]{3,8}\b/i;
const PHYSICAL =
  /^(?:-?(?:ml|mr|pl|pr|left|right)-\S+|border-[lr](?:-\S+)?|rounded-[lr](?:-\S+)?|text-(?:left|right))$/;

function classesOf(root: ParentNode): string[] {
  return [...Array.from(root.querySelectorAll('[class]'))]
    .flatMap((el) => (el.getAttribute('class') ?? '').split(/\s+/))
    .filter(Boolean);
}

describe('NFR-022 S2 shared primitives', () => {
  it('NFR-022 keeps the labelled selector in place while its options load', () => {
    const { rerender } = render(<NativeSelect aria-label="role" aria-busy />);
    const picker = screen.getByRole('combobox', { name: 'role' });
    expect(picker).toBeDisabled();
    expect(
      picker.parentElement?.querySelector('[aria-hidden="true"][data-slot="skeleton"]'),
    ).toBeInTheDocument();
    rerender(
      <NativeSelect aria-label="role">
        <option>Dispatcher</option>
      </NativeSelect>,
    );
    expect(picker).toBeEnabled();
    expect(picker.parentElement?.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it('NFR-022 uses the available panel width for dense tables and keeps a single accessible label', () => {
    render(
      <Table wide>
        <TableHeader>
          <TableRow>
            <TableHead>Priority</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell mobileLabel="Priority">42</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    expect(screen.getByRole('table').parentElement).toHaveClass('@container/wide');
    expect(screen.getByRole('columnheader')).toHaveAccessibleName('Priority');
    expect(screen.getByRole('cell')).toHaveAccessibleName('42');
    expect(screen.getByRole('cell').firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('NFR-022 use semantic tokens and logical properties only (dialog open, RTL)', () => {
    render(
      <div dir="rtl">
        <Badge tone="role-admin">admin</Badge>
        <Badge tone="avail-busy">
          <CircleCheck aria-hidden />
          busy
        </Badge>
        <Badge tone="code-danger">identity.reveal</Badge>
        <NativeSelect aria-label="role">
          <option>x</option>
        </NativeSelect>
        <ChoiceCard type="radio" name="r">
          Dispatcher
        </ChoiceCard>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>h</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>c</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Pagination
          summary="1-10"
          previousLabel="prev"
          nextLabel="next"
          hasPrevious={false}
          hasNext
          onPrevious={() => {}}
          onNext={() => {}}
        />
        <Dialog open>
          <DialogContent closeLabel="close" aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>t</DialogTitle>
            </DialogHeader>
            <DialogBody>b</DialogBody>
          </DialogContent>
        </Dialog>
      </div>,
    );
    const classes = classesOf(document.body);

    expect(classes.join(' ')).not.toMatch(HARD_CODED);
    expect(classes.map((c) => c.split(':').at(-1) ?? c).filter((c) => PHYSICAL.test(c))).toEqual(
      [],
    );
  });

  it('NFR-022 the dialog is labelled by its title, traps focus and closes on Escape and the close button', async () => {
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <p>{open ? 'open' : 'closed'}</p>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent closeLabel="Close dialog" aria-describedby={undefined}>
              <DialogHeader>
                <DialogTitle>Create user account</DialogTitle>
              </DialogHeader>
              <DialogBody>
                <input aria-label="Full name" />
              </DialogBody>
            </DialogContent>
          </Dialog>
        </>
      );
    }
    render(<Harness />);

    const dialog = await screen.findByRole('dialog', { name: 'Create user account' });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByText('closed')).toBeInTheDocument());
  });

  it('NFR-022 the close button carries the given label', async () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent closeLabel="Close dialog" aria-describedby={undefined}>
          <DialogTitle>t</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('FR-034 a confirm dialog runs the action only from the confirm button', async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Deactivate this user account?"
        closeLabel="Close"
        confirmLabel="Deactivate account"
        cancelLabel="Go back"
        tone="destructive"
        onConfirm={onConfirm}
      >
        <p>warning</p>
      </ConfirmDialog>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);

    await userEvent.click(screen.getByRole('button', { name: 'Deactivate account' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('FR-034 while pending both buttons are disabled; an error is announced inside the dialog', () => {
    render(
      <ConfirmDialog
        open
        onOpenChange={() => {}}
        title="t"
        closeLabel="Close"
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        onConfirm={() => {}}
        pending
        error="This action is not allowed in the current state."
      />,
    );

    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('not allowed');
  });

  it('NFR-022 pagination disables the buttons at the ends', async () => {
    const onNext = vi.fn();
    render(
      <Pagination
        summary="Showing 1–10 of 12"
        previousLabel="Previous"
        nextLabel="Next"
        hasPrevious={false}
        hasNext
        onPrevious={() => {}}
        onNext={onNext}
      />,
    );

    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Showing 1–10 of 12')).toBeInTheDocument();
  });

  it('NFR-022 a radio choice card is selected by clicking anywhere on it', async () => {
    render(
      <fieldset>
        <ChoiceCard type="radio" name="role" value="a">
          Dispatcher
        </ChoiceCard>
        <ChoiceCard type="radio" name="role" value="b">
          Citizen
        </ChoiceCard>
      </fieldset>,
    );

    await userEvent.click(screen.getByText('Citizen'));
    expect(screen.getByRole('radio', { name: 'Citizen' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Dispatcher' })).not.toBeChecked();
  });
});
