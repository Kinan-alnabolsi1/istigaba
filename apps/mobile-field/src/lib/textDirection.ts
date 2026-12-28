// Server text keeps its own direction (S6 owner Q8): the base direction of a title or body is taken
// from its first strong character, so an English body in the Arabic UI is not reordered (and the
// other way round). Ranges are listed explicitly because Hermes regex support for \p{...} varies.
export type TextDirection = 'rtl' | 'ltr' | 'auto';

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const LTR = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/;

/** 'rtl' or 'ltr' from the first strong character; 'auto' when there is none (digits, spaces). */
export function textDirection(text: string): TextDirection {
  for (const char of text) {
    if (RTL.test(char)) return 'rtl';
    if (LTR.test(char)) return 'ltr';
  }
  return 'auto';
}
