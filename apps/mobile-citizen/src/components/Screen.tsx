// Scrollable screen container that keeps inputs above the keyboard (forms use 24 px padding).
import { KeyboardAvoider } from '@istigaba/ui';
import type { ReactNode, Ref } from 'react';
import { ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function Screen({
  children,
  form = false,
  header = false,
  footer,
  scroll,
}: {
  children: ReactNode;
  form?: boolean;
  /** The screen sits under a native header, which already covers the top inset. */
  header?: boolean;
  /** Content pinned below the scroll area (e.g. a bottom action button). */
  footer?: ReactNode;
  /** For a screen that scrolls to one of its fields: the scroll view, its height and its test id. */
  scroll?: {
    ref: Ref<ScrollView>;
    onLayout: (event: LayoutChangeEvent) => void;
    testID?: string;
  };
}) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={header ? ['bottom'] : ['top', 'bottom']}>
      <KeyboardAvoider>
        <ScrollView
          {...scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName={`grow gap-6 ${form ? 'p-6' : 'p-4'}`}
        >
          {children}
        </ScrollView>
        {footer ? <View className="px-4 pb-4 pt-2">{footer}</View> : null}
      </KeyboardAvoider>
    </SafeAreaView>
  );
}
