// Attachments (FR-023, S3 Q5): fetched through the authenticated client as a Blob, one at a time. Images
// preview inline; every file can be saved. Object URLs are revoked when replaced or on unmount.
import { Button } from '@istigaba/web-ui';
import { FileAudio, FileImage, FileVideo } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Attachment, fetchAttachment } from '../api/reports.api';

const ICON = { image: FileImage, video: FileVideo, audio: FileAudio } as const;

export function AttachmentList({
  reportId,
  attachments,
}: {
  reportId: string;
  attachments: Attachment[];
}) {
  const { t, i18n } = useTranslation();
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

  const load = async (a: Attachment, save: boolean) => {
    if (busy) return;
    setBusy(a.id);
    setError(false);
    try {
      const blob = await fetchAttachment(a.download_url, reportId);
      const url = URL.createObjectURL(blob);
      if (save) {
        const link = document.createElement('a');
        link.href = url;
        link.download = `attachment-${a.id}`;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        previewRef.current = url;
        setPreview({ id: a.id, url });
      }
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  const size = (bytes: number | null | undefined) =>
    bytes == null
      ? ''
      : new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-SY' : 'en-GB', {
          style: 'unit',
          unit: bytes > 1048576 ? 'megabyte' : 'kilobyte',
          maximumFractionDigits: 1,
        }).format(bytes > 1048576 ? bytes / 1048576 : bytes / 1024);

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {t('web:ops.detail.attachmentError')}
        </p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {attachments.map((a) => {
          const Icon = ICON[a.file_type];
          return (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3"
            >
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="font-bold">{t(`reports:fileType.${a.file_type}`)}</span>
              <span className="text-sm text-muted-foreground">
                <bdi>{a.mime_type}</bdi> {size(a.size_bytes)}
              </span>
              <span className="ms-auto flex gap-2">
                {a.file_type === 'image' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => void load(a, false)}
                  >
                    {t('web:ops.detail.open')}
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => void load(a, true)}
                >
                  {t('web:ops.detail.download')}
                </Button>
              </span>
              {preview?.id === a.id ? (
                <img
                  src={preview.url}
                  alt={t(`reports:fileType.${a.file_type}`)}
                  className="max-h-80 w-full rounded-md object-contain"
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
