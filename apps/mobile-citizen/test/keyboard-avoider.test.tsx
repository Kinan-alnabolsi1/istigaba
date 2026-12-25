// Edge-to-edge Android does not resize the window for the keyboard, so the screens have to make room
// themselves (NFR-022): the composer and the form fields must stay above it on Android as on iOS.
import { KeyboardAvoider, ThemeProvider } from '@istigaba/ui';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DeviceEventEmitter, Platform, StyleSheet, Text } from 'react-native';

const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } }, persist() {} };
const keyboard = (screenY: number) => ({
  duration: 0,
  easing: 'keyboard',
  endCoordinates: { screenX: 0, screenY, width: 400, height: 800 - screenY },
});

describe('NFR-022 KeyboardAvoider', () => {
  let restore: { restore: () => void };
  beforeEach(() => {
    restore = jest.replaceProperty(Platform, 'OS', 'android');
  });
  afterEach(() => restore.restore());

  it('NFR-022 FR-013 on Android the content moves above the keyboard and back down when it closes', async () => {
    await render(
      <ThemeProvider preference="light" app="citizen" lang="ar">
        <KeyboardAvoider testID="avoider">
          <Text>composer</Text>
        </KeyboardAvoider>
      </ThemeProvider>,
    );
    const padding = () =>
      StyleSheet.flatten(screen.getByTestId('avoider').props.style)?.paddingBottom ?? 0;
    await fireEvent(screen.getByTestId('avoider'), 'layout', layout);
    expect(padding()).toBe(0);

    await act(async () => {
      DeviceEventEmitter.emit('keyboardDidShow', keyboard(500));
    });
    expect(padding()).toBe(300);

    await act(async () => {
      DeviceEventEmitter.emit('keyboardDidHide', keyboard(800));
    });
    expect(padding()).toBe(0);
  });
});
