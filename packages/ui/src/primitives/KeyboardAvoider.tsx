// Keeps inputs and buttons above the keyboard on both platforms. The apps draw edge-to-edge (Expo SDK
// 57), so Android no longer resizes the window for the keyboard (`adjustResize` has no effect): without
// this the composer and the lower form fields stay hidden behind it. The top offset is measured, so it
// is right under any header (KeyboardAvoidingView only knows its position inside its own parent).
import { useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';

export function KeyboardAvoider({ children, testID }: { children: ReactNode; testID?: string }) {
  const frame = useRef<View>(null);
  const [top, setTop] = useState(0);
  return (
    <View
      ref={frame}
      collapsable={false}
      className="flex-1"
      onLayout={() => frame.current?.measureInWindow((_x, y) => setTop(y))}
    >
      <KeyboardAvoidingView
        className="flex-1"
        behavior="padding"
        keyboardVerticalOffset={top}
        {...(testID !== undefined ? { testID } : {})}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
