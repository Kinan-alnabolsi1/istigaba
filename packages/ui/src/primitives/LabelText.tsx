// Text of a button or chip, which must never lose its end. Android can lay a wrap-content label out a
// fraction of a pixel too narrow and hide its last letters or word ("تسرب غاز" showed "تسرب", "ابتزاز"
// showed "ابتزا"). All three parts are needed; each one missing cut a label on the emulator (2026-12-26):
// - one line, so the last word cannot move to a hidden second line;
// - end padding for the missing room, with an equal negative margin so the visible layout is unchanged;
// - no `adjustsFontSizeToFit`: it dropped words even with the padding. A label that is really too long
//   ends in a visible ellipsis.
import type { TypeVariant, Weight } from '@istigaba/config';
import type { TextProps } from 'react-native';
import { Text } from './Text';

const SLACK = { paddingEnd: 2, marginEnd: -2 } as const;

export function LabelText({
  style,
  ...props
}: Omit<TextProps, 'numberOfLines' | 'adjustsFontSizeToFit'> & {
  variant?: TypeVariant;
  weight?: Weight;
  className?: string;
}) {
  return <Text {...props} numberOfLines={1} style={[style, SLACK]} />;
}
