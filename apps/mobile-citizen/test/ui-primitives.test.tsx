// packages/ui form primitives are exercised here (the package has no test runner of its own).
import { Button, ChoiceGroup, TextField, ThemeProvider } from '@istigaba/ui';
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
});
