// Brings one field of the review form into view and hands it the focus (FR-016, FR-017; Huawei
// follow-up H1). The position is measured when it is needed, so the keyboard, the font scale and the
// text above the field are always taken as they are: no stored offsets and no timers.
// - The field goes to the top of the visible part, which stays visible if the keyboard then opens. A
//   field taller than that is shown from its end, where its error is.
// - A text field gets the cursor. The scroll before it is not animated: Android scrolls to a focused
//   input that is still out of view, and the two movements would fight.
// - Anything else (the type picker, a severity chip) gets accessibility focus, and the keyboard closes.
import { useCallback, useRef } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  type LayoutChangeEvent,
  type ScrollView,
  type TextInput,
  type View,
} from 'react-native';
import type { ReviewFormField } from '../schemas/review.schema';

/** The padding of `Screen` around the content, kept as a margin above and below the field. */
const MARGIN = 16;

export function useRevealField() {
  const scrollRef = useRef<ScrollView>(null);
  /** The view that holds the fields: positions are measured from it. */
  const contentRef = useRef<View>(null);
  const viewportHeight = useRef(0);
  const fields = useRef<Partial<Record<ReviewFormField, View | null>>>({});
  const inputs = useRef<Partial<Record<ReviewFormField, TextInput | null>>>({});
  const controls = useRef<Partial<Record<ReviewFormField, View | null>>>({});

  const onScrollLayout = useCallback((event: LayoutChangeEvent) => {
    viewportHeight.current = event.nativeEvent.layout.height;
  }, []);

  const reveal = useCallback((name: ReviewFormField) => {
    const field = fields.current[name];
    const content = contentRef.current;
    if (!field || !content) return;
    const input = inputs.current[name];
    if (!input) Keyboard.dismiss();
    field.measureLayout(content, (_x, y, _width, height) => {
      const visible = viewportHeight.current;
      const fits = visible === 0 || height + 2 * MARGIN <= visible;
      scrollRef.current?.scrollTo({
        y: fits ? y : y + height + 2 * MARGIN - visible,
        animated: !input,
      });
      if (input) {
        input.focus();
        return;
      }
      const control = controls.current[name];
      if (control) AccessibilityInfo.sendAccessibilityEvent(control, 'focus');
    });
  }, []);

  return {
    scrollRef,
    contentRef,
    onScrollLayout,
    reveal,
    /** Refs per field: its box, and what gets the focus inside it. */
    fieldRef: (name: ReviewFormField) => (view: View | null) => {
      fields.current[name] = view;
    },
    inputRef: (name: ReviewFormField) => (input: TextInput | null) => {
      inputs.current[name] = input;
    },
    controlRef: (name: ReviewFormField) => (view: View | null) => {
      controls.current[name] = view;
    },
  };
}
