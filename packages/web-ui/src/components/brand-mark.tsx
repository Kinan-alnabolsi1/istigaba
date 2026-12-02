// The Istigaba brand mark on web: the mobile app's official PNG (owner decision 2026-12-03),
// copied byte-for-byte from packages/ui/assets/logo-mark.png (033bf53) to
// packages/config/assets/brand/logo-mark.png. It is raster and full-colour by design, so it sits on a
// constant-white tile with a border, exactly like packages/ui Logo.tsx (rounded-xl, no padding).
// Follow-up: replace with an SVG when Track B provides the vector original.
// This is the ONLY place the mark is rendered: swapping it is a one-file change.
import logoMarkUrl from '@istigaba/config/assets/brand/logo-mark.png';
import { cn } from '../lib/utils';

export interface BrandMarkProps {
  /** Alt text from i18n (`web:brand.mark`). */
  label: string;
  /** Tile size in px (the image fills it, like the mobile Logo). */
  size?: number;
  className?: string;
}

export function BrandMark({ label, size = 40, className }: BrandMarkProps) {
  return (
    <span
      data-brand-mark=""
      // `--text-on-chrome` is #FFFFFF in both modes: the tile stays white so the full-colour
      // mark keeps its own background on navy, near-black and dark surfaces alike.
      className={cn(
        'inline-flex shrink-0 overflow-hidden rounded-xl border border-border bg-text-on-chrome',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <img
        src={logoMarkUrl}
        alt={label}
        width={size}
        height={size}
        decoding="async"
        className="size-full object-contain"
      />
    </span>
  );
}
