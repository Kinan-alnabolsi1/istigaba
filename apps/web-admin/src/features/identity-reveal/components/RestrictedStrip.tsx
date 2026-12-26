// "Restricted area" strip under the top bar of the disclosure pages (design Admin p09-p11,
// DESIGN_TOKENS §5.11 `--sensitive-strip`). Full width: it cancels the shell's main padding.
import { Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function RestrictedStrip() {
  const { t } = useTranslation();
  return (
    <div
      role="note"
      className="mb-4 flex items-center gap-3 rounded-lg bg-sensitive-strip px-4 py-3.5 text-sm text-sensitive-header-fg"
    >
      <Lock className="size-5 shrink-0" aria-hidden />
      <p>
        <strong>{t('web:admin.identityReveal.bannerTitle')}</strong>{' '}
        {t('web:admin.identityReveal.bannerText')}{' '}
        <code dir="ltr" className="font-bold">
          identity.reveal
        </code>
        .
      </p>
    </div>
  );
}
