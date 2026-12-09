// Scrollable screen container that keeps inputs above the keyboard (forms use 24 px padding).
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function Screen({
  children,
  form = false,
  header = false,
  footer,
}: {
  children: ReactNode;
  form?: boolean;
  /** The screen sits under a native header, which already covers the top inset. */
  header?: boolean;
  /** Content pinned below the scroll area (e.g. a bottom action button). */
  footer?: ReactNode;
}) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={header ? ['bottom'] : ['top', 'bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName={`grow gap-6 ${form ? 'p-6' : 'p-4'}`}
        >
          {children}
        </ScrollView>
        {footer ? <View className="px-4 pb-4 pt-2">{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
