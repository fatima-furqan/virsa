import { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { compressImageFileToDataUrl } from '../lib/imageUtils';

interface ImageAttachmentInputProps {
  value: string;
  onChange: (nextUrl: string) => void;
  label?: string;
}

export function ImageAttachmentInput({
  value,
  onChange,
  label = 'Heritage Photo',
}: ImageAttachmentInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  const isDataUrl = value.startsWith('data:image/');

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    setPreviewFailed(false);

    try {
      const compressed = await compressImageFileToDataUrl(file);
      onChange(compressed);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to process image file.',
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
          {label}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setUploadError(null);
              setPreviewFailed(false);
            }}
            className="inline-flex items-center gap-1 text-xs text-[var(--virsa-text-muted)] hover:text-[var(--virsa-accent)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Remove photo
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)] text-[var(--virsa-text)] rounded-lg hover:border-[var(--virsa-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {uploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Preparing...
            </>
          ) : (
            <>
              <ImagePlus className="w-3.5 h-3.5" />
              Upload Photo
            </>
          )}
        </button>

        <input
          type="url"
          value={isDataUrl ? '' : value}
          onChange={(e) => {
            setPreviewFailed(false);
            onChange(e.target.value);
          }}
          placeholder={
            isDataUrl
              ? 'Uploaded photo attached (or paste an image URL)'
              : 'Or paste an image URL (https://...)'
          }
          aria-label="Image URL"
          className="flex-1 px-3 py-2 text-xs bg-[var(--virsa-surface)] border border-[var(--virsa-border)] rounded-lg text-[var(--virsa-text)] placeholder:text-[var(--virsa-text-muted)]/60 focus:outline-2 focus:outline-[var(--virsa-primary)]"
        />
      </div>

      {uploadError && (
        <p className="text-xs text-[var(--virsa-accent)]">{uploadError}</p>
      )}

      {value && !previewFailed && (
        <div className="mehrab-frame border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)] max-w-[14rem]">
          <img
            src={value}
            alt="Heritage attachment preview"
            referrerPolicy="no-referrer"
            onError={() => setPreviewFailed(true)}
            className="w-full h-36 object-cover"
          />
        </div>
      )}

      {value && previewFailed && (
        <p className="text-xs text-[var(--virsa-accent)]">
          Preview could not load from that URL. Check the link or upload a file directly.
        </p>
      )}
    </div>
  );
}
