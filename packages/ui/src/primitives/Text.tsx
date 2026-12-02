// Text picks the font family per language and weight (RN cannot pick a weight inside a custom
// family) and sets an absolute line height (DESIGN_TOKENS.md §9.6).
//
// Native rendering guards (tokens stay unchanged, these only apply on device):
// - Line-height floor: IBM Plex Sans Arabic (and Inter descenders) are taller than 1.0 × size, so the
//   `single` leading of `button-mobile` clipped glyph bottoms on Android. The floor keeps the full
//   glyph box inside the line.
// - `textBreakStrategy="simple"`: Android's default "highQuality" breaker under-measures custom fonts
//   in wrap-content containers and silently drops the last word (badge "تطبيق المواطن" → "تطبيق").
import { font, lineHeightPx, typeScale, type TypeVariant, type Weight } from '@istigaba/config';
import { Text as RNText, type TextProps } from 'react-native';
import { useLang } from '../theme/ThemeProvider';

const MIN_LEADING = { ar: 1.5, en: 1.3 } as const;

export function Text({
  variant = 'body-lg',
  weight,
  style,
  className,
  ...props
}: TextProps & { variant?: TypeVariant; weight?: Weight; className?: string }) {
  const lang = useLang();
  const t = typeScale[variant];
  const script = 'latin' in t ? 'en' : lang;
  const family = font.native[script][weight ?? t.weight];
  const base = lineHeightPx(variant, lang);
  // Latin-only display numerals (SOS, timer, KPI) keep their tight design leading.
  const lineHeight = 'latin' in t ? base : Math.max(base, Math.ceil(t.size * MIN_LEADING[lang]));
  return (
    <RNText
      textBreakStrategy="simple"
      {...props}
      className={`text-foreground ${className ?? ''}`}
      style={[
        {
          fontFamily: family,
          fontSize: t.size,
          lineHeight,
          letterSpacing: 'tracking' in t ? t.tracking : 0,
        },
        style,
      ]}
    />
  );
}

/** Numbers, IDs, coordinates, times: Inter, tabular, always LTR. */
export function Num({ style, ...props }: TextProps & { className?: string }) {
  return (
    <Text
      {...props}
      weight={600}
      style={[
        { fontFamily: font.native.en[600], fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
        style,
      ]}
    />
  );
}
