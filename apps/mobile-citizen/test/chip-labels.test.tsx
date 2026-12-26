// Android measured a chip label one pixel too narrow and moved its last letters or word to a hidden
// second line ("تسرب غاز" showed "تسرب"). Seen on the emulator 2026-12-26 on the manual form (S8 J7).
import { Button, ChoiceGroup, ThemeProvider } from '@istigaba/ui';
import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { FilterChips } from '../src/features/my-reports/components/FilterChips';
import { TypeStep } from '../src/features/reports/components/TypeStep';

const mockTypes = [
  { id: 1, category: 'الطوارئ المدنية', name: 'تسرب غاز', responsible_authority: 'الدفاع المدني' },
  { id: 2, category: 'البلاغات الأمنية', name: 'ابتزاز', responsible_authority: 'الشرطة' },
];

jest.mock('../src/features/reports/hooks/useReportTypes', () => ({
  useReportTypes: () => ({ data: mockTypes, error: null, refetch: jest.fn() }),
}));

const wrap = (ui: ReactElement) =>
  render(
    <ThemeProvider preference="light" app="citizen" lang="ar">
      {ui}
    </ThemeProvider>,
  );

function expectWhole(label: string) {
  const text = screen.getByText(label);
  // Checked on the device: every one of these three is needed to keep the last word (LabelText).
  expect(text.props.numberOfLines).toBe(1);
  expect(text.props.adjustsFontSizeToFit).toBeFalsy();
  expect(StyleSheet.flatten(text.props.style)).toMatchObject({ paddingEnd: 2, marginEnd: -2 });
}

describe('chip labels are never cut on Android', () => {
  it.each([undefined, 1])(
    'FR-008 NFR-022 report type chips stay whole (selected: %s)',
    async (selectedId) => {
      await wrap(<TypeStep selectedId={selectedId} onSelect={jest.fn()} onContinue={jest.fn()} />);
      for (const type of mockTypes) expectWhole(type.name);
    },
  );

  it('FR-010 NFR-022 My Reports filter chips stay whole', async () => {
    await wrap(<FilterChips value="all" onChange={jest.fn()} />);
    const chips = screen.getAllByRole('radio');
    expect(chips).toHaveLength(3);
    for (const chip of chips) expectWhole(chip.props.accessibilityLabel);
  });

  it('NFR-022 ChoiceGroup options stay whole', async () => {
    await wrap(
      <ChoiceGroup
        label="السمة"
        options={[{ value: 'system', label: 'حسب النظام' }]}
        value="system"
        onChange={jest.fn()}
      />,
    );
    expectWhole('حسب النظام');
  });

  it('NFR-022 Button labels stay whole', async () => {
    await wrap(<Button label="تأكيد وإرسال البلاغ" onPress={jest.fn()} />);
    expectWhole('تأكيد وإرسال البلاغ');
  });
});
