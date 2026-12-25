// packages/ui form primitives are exercised here (the package has no test runner of its own).
import { colorsFor } from '@istigaba/config';
import { Button, ChoiceGroup, SwitchRow, TextField, ThemeProvider } from '@istigaba/ui';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

const wrap = (ui: ReactElement) =>
  render(
    <ThemeProvider preference="light" app="citizen" lang="ar">
      {ui}
    </ThemeProvider>,
  );

describe('NFR-022 mobile form primitives', () => {
  it('NFR-022 Button exposes disabled and busy states to assistive tech', async () => {
    const onPress = jest.fn();
    await wrap(<Button label="Go" onPress={onPress} loading />);

    const button = screen.getByRole('button', { name: 'Go' });
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('NFR-022 S8 Button keeps its whole label on one line (Android dropped the last word)', async () => {
    // Android can lay a wrap-content label out a pixel too narrow and move its last word to a hidden
    // second line: "تأكيد وإرسال البلاغ" was drawn "تأكيد وإرسال" on the draft review.
    await wrap(<Button label="تأكيد وإرسال البلاغ" onPress={jest.fn()} />);
    const label = screen.getByText('تأكيد وإرسال البلاغ');
    expect(label.props.numberOfLines).toBe(1);
    // "Review the report before sending" is wider than the draft card's button: it shrinks, uncut.
    expect(label.props.adjustsFontSizeToFit).toBe(true);
  });

  it('NFR-022 TextField shows its error as text, not only as colour', async () => {
    await wrap(<TextField label="Email" value="" onChangeText={jest.fn()} error="Required" />);

    expect(screen.getByText('Required')).toBeTruthy();
    expect(screen.getByLabelText('Email').props.accessibilityHint).toBe('Required');
  });

  it('NFR-022 TextField toggles secure entry with a labelled button', async () => {
    await wrap(
      <TextField
        label="Password"
        value="x"
        onChangeText={jest.fn()}
        secure={{ showLabel: 'Show', hideLabel: 'Hide' }}
      />,
    );

    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
    // Eye icon only: the localized label names the button for screen readers, no visible text.
    expect(screen.queryByText('Show')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();
  });

  it('NFR-022 ChoiceGroup marks the selected option in its accessibility state', async () => {
    const onChange = jest.fn();
    await wrap(
      <ChoiceGroup
        label="Theme"
        options={[
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value="light"
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Light' }).props.accessibilityState.selected).toBe(
      true,
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(onChange).toHaveBeenCalledWith('dark');
  });

  // DESIGN_TOKENS.md §5.3: switch track `toggle-off` / `toggle-on`, thumb #FFFFFF in both modes.
  // A card-coloured thumb disappears on a dark card when the switch is off.
  it.each(['light', 'dark'] as const)(
    'NFR-022 SwitchRow uses the toggle tokens and a white thumb in %s mode',
    async (scheme) => {
      const tokens = colorsFor(scheme, 'citizen');
      await render(
        <ThemeProvider preference={scheme} app="citizen" lang="ar">
          <SwitchRow label="Hide my identity" value={false} onValueChange={jest.fn()} />
        </ThemeProvider>,
      );

      // Jest renders the iOS switch: trackColor.true → onTintColor, trackColor.false → tintColor,
      // thumbColor → thumbTintColor.
      const toggle = screen.getByRole('switch', { name: 'Hide my identity' });
      expect(toggle.props.accessibilityState.checked).toBe(false);
      expect(toggle.props.tintColor).toBe(tokens['toggle-off']);
      expect(toggle.props.onTintColor).toBe(tokens['toggle-on']);
      expect(toggle.props.thumbTintColor).toBe('#FFFFFF');
    },
  );
});
