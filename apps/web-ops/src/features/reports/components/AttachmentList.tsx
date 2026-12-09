// Attachments (design p04/p05, FR-023, S3 Q5): one tile per file. An image tile previews the picture
// below; audio and video tiles download the file. Bytes come through the authenticated client as a Blob,
// one transfer at a time, and object URLs are revoked when replaced or on unmount.
import { Button, cn } from '@istigaba/web-ui';
import { Download, Image as ImageIcon, Mic, Video, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Attachment, fetchAttachment } from '../api/reports.api';

const ICON: Record<Attachment['file_type'], LucideIcon> = {
  image: ImageIcon,
  video: Video,
  audio: Mic,
};

function saveBlob(url: string, name: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
}

export function AttachmentList({
  reportId,
  attachments,
}: {
  reportId: string;
  attachments: Attachment[];
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [preview, setPreview] = useState<{ id: string; url: string } | null>(null);
  const previewRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  if (attachments.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('web:ops.detail.noAttachments')}</p>;
  }

  const load = async (a: Attachment) => {
    if (busy) return;
    setBusy(a.id);
    setError(false);
    try {
      const url = URL.createObjectURL(await fetchAttachment(a.download_url, reportId));
      if (a.file_type === 'image') {
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        previewRef.current = url;
        setPreview({ id: a.id, url });
      } else {
        saveBlob(url, `attachment-${a.id}`);
        URL.revokeObjectURL(url);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-3">
        {attachments.map((a) => {
          const Icon = ICON[a.file_type];
          const label = t(`reports:fileType.${a.file_type}`);
          return (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => void load(a)}
                disabled={busy !== null}
                aria-pressed={a.file_type === 'image' ? preview?.id === a.id : undefined}
                aria-label={`${label}, ${a.file_type === 'image' ? t('web:ops.detail.open') : t('web:ops.detail.download')}`}
                className={cn(
                  'flex h-20 w-24 flex-col items-center justify-center gap-1.5 rounded-lg border bg-muted text-sm font-bold transition-colors',
                  'hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60',
                  preview?.id === a.id ? 'border-primary' : 'border-border',
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </button>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {t('web:ops.detail.attachmentError')}
        </p>
      ) : null}
      {preview ? (
        <figure className="flex flex-col gap-2">
          <img
            src={preview.url}
            alt={t('reports:fileType.image')}
            className="max-h-80 w-full rounded-lg border border-border object-contain"
          />
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => saveBlob(preview.url, `attachment-${preview.id}`)}
          >
            <Download className="size-4" aria-hidden />
            {t('web:ops.detail.download')}
          </Button>
        </figure>
      ) : null}
    </div>
  );
}
