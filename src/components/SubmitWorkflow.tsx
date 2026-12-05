import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Loader2,
  MapPin,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  CATEGORY_SUBCATEGORIES,
  MAIN_CATEGORIES,
  PROVINCES,
} from '../data/categories';
import {
  UI_TEXT,
  translateCategory,
  translateProvince,
  translateSubCategory,
} from '../data/i18n';
import { blobToBase64, normalizeAudioMimeType } from '../lib/audioUtils';
import { saveHeritageEntryToFirestore } from '../lib/heritageService';
import { compressImageFileToDataUrl } from '../lib/imageUtils';
import type {
  CheckerVerification,
  CollectorDraft,
  MainCategory,
  Province,
  UiLang,
} from '../types';
import { ImageAttachmentInput } from './ImageAttachmentInput';
import { SpeakAnswerButton } from './SpeakAnswerButton';
import {
  VoiceRecorderButton,
  type RecordedAudioPayload,
} from './VoiceRecorderButton';

interface SubmitWorkflowProps {
  user: User | null;
  uiLang: UiLang;
  onSignIn: () => Promise<User | null>;
  onSaved: (entryId: string) => void;
}

type WorkflowStage =
  | 'idle'
  | 'reading'
  | 'collecting'
  | 'checking'
  | 'saving'
  | 'saved';

export function SubmitWorkflow({
  user,
  uiLang,
  onSignIn,
  onSaved,
}: SubmitWorkflowProps) {
  const t = UI_TEXT[uiLang];
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const [inputMode, setInputMode] = useState<'story' | 'social'>('story');
  const [rawText, setRawText] = useState('');
  const [socialUrl, setSocialUrl] = useState('');
  const [sourceCredit, setSourceCredit] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [followUpAnswer, setFollowUpAnswer] = useState('');
  const [transcriptReady, setTranscriptReady] = useState(false);
  const [fetchingLink, setFetchingLink] = useState(false);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);

  const [draft, setDraft] = useState<CollectorDraft | null>(null);
  const [verification, setVerification] = useState<CheckerVerification | null>(
    null,
  );
  const [stage, setStage] = useState<WorkflowStage>('idle');
  const [error, setError] = useState<string | null>(null);

  const isBusy =
    stage === 'reading' ||
    stage === 'collecting' ||
    stage === 'checking' ||
    stage === 'saving';

  async function handleSpeechRecorded(audio: RecordedAudioPayload) {
    setStage('reading');
    setError(null);
    setTranscriptReady(false);
    try {
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: audio.audioBase64,
          mimeType: audio.mimeType,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Audio transcription failed.');
      }
      const spoken = String(data.transcript ?? '').trim();
      if (!spoken) {
        throw new Error('Could not hear clear speech. Please try recording again.');
      }
      setRawText((prev) => (prev.trim() ? `${prev.trim()}\n\n${spoken}` : spoken));
      setTranscriptReady(true);
      setStage('idle');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not transcribe voice input.',
      );
      setStage('idle');
    }
  }

  async function handleUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadInputRef.current) {
      uploadInputRef.current.value = '';
    }

    setStage('reading');
    setError(null);
    setTranscriptReady(false);

    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageFileToDataUrl(file);
        setImageUrl(compressed);

        const response = await fetch('/api/extract-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: compressed,
            mimeType: 'image/jpeg',
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Could not read the uploaded image.');
        }
        const extracted = String(data.extractedText ?? '').trim();
        if (extracted) {
          setRawText((prev) =>
            prev.trim() ? `${prev.trim()}\n\n${extracted}` : extracted,
          );
          setTranscriptReady(true);
        }
      } else if (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|webm|aac)$/i.test(file.name)) {
        if (file.size > 8 * 1024 * 1024) {
          throw new Error('Please upload an audio clip under 8 MB.');
        }
        const audioBase64 = await blobToBase64(file);
        const mimeType = normalizeAudioMimeType(file.type || 'audio/mpeg');
        const response = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioBase64, mimeType }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Could not transcribe uploaded audio.');
        }
        const spoken = String(data.transcript ?? '').trim();
        if (spoken) {
          setRawText((prev) =>
            prev.trim() ? `${prev.trim()}\n\n${spoken}` : spoken,
          );
          setTranscriptReady(true);
        }
      } else {
        throw new Error('Please upload an image file (JPG/PNG) or an audio recording.');
      }
      setStage('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File reading failed.');
      setStage('idle');
    }
  }

  async function handleFetchSocialLink() {
    const trimmed = socialUrl.trim();
    if (!trimmed) return;
    setFetchingLink(true);
    setError(null);
    setLinkNotice(null);

    try {
      const response = await fetch('/api/social-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not inspect that link.');
      }

      const creditParts = [data.suggestedAuthor, data.platform, trimmed]
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .filter((v, i, arr) => arr.indexOf(v) === i);
      if (!sourceCredit.trim() && creditParts.length > 0) {
        setSourceCredit(creditParts.join(' · '));
      }

      if (data.imageUrl && !imageUrl.trim()) {
        setImageUrl(String(data.imageUrl));
      }

      const extractedParts = [data.title, data.description]
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean);

      if (data.reachable && extractedParts.length > 0) {
        const snippet = extractedParts.join('\n\n');
        setRawText((prev) =>
          prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet,
        );
        setLinkNotice(t.socialFetchedHint);
      } else {
        setLinkNotice(t.socialBlockedHint);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not fetch link details.',
      );
    } finally {
      setFetchingLink(false);
    }
  }

  function loadSampleSocialPost() {
    setSocialUrl('https://www.instagram.com/p/balochi-doch-makran-archive');
    setSourceCredit('@makrancrafts · Instagram · https://www.instagram.com/p/balochi-doch-makran-archive');
    setRawText(
      'Traditional Balochi Doch & Shisha Mirror Embroidery shared from Makran Coast elders: Women stitch dense silk thread panels (jeeg and pandol) directly onto handwoven cotton kurtas using interlocking buttonhole and cross-stitch motifs framing tiny hand-cut glass mirrors.',
    );
    setLinkNotice(t.socialFetchedHint);
    setError(null);
  }

  function combinedSourceCredit(): string | undefined {
    const sc = sourceCredit.trim();
    const link = socialUrl.trim();
    if (sc && link && !sc.includes(link)) {
      return `${sc} · ${link}`;
    }
    return sc || link || undefined;
  }

  async function runCollector(isFollowUp = false) {
    if (!rawText.trim() && !socialUrl.trim()) return;
    setStage('collecting');
    setError(null);
    setVerification(null);

    const payloadRaw = rawText.trim()
      ? rawText.trim()
      : `Social media heritage link submitted: ${socialUrl.trim()}`;

    try {
      const response = await fetch('/api/collector', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: payloadRaw,
          sourceCredit: combinedSourceCredit(),
          followUpAnswer: isFollowUp ? followUpAnswer : undefined,
          previousDraft: isFollowUp ? draft : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Collector agent failed.');
      }
      const nextDraft = data.draft as CollectorDraft;
      setDraft(nextDraft);
      if (isFollowUp) {
        setFollowUpAnswer('');
      }
      setStage('idle');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not structure submission.',
      );
      setStage('idle');
    }
  }

  async function runVoiceFollowUpCollector(audio: RecordedAudioPayload) {
    if (!draft) return;
    setStage('collecting');
    setError(null);
    setVerification(null);

    try {
      const response = await fetch('/api/collector', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: rawText || draft.summary || draft.title,
          sourceCredit: combinedSourceCredit(),
          followUpAudioBase64: audio.audioBase64,
          followUpMimeType: audio.mimeType,
          previousDraft: draft,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Collector could not process voice reply.');
      }
      setDraft(data.draft as CollectorDraft);
      setFollowUpAnswer('');
      setStage('idle');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not process voice reply.',
      );
      setStage('idle');
    }
  }

  async function runChecker() {
    if (!draft) return;
    setStage('checking');
    setError(null);
    try {
      const response = await fetch('/api/checker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entry: draft }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Checker agent failed.');
      }
      setVerification(data.verification as CheckerVerification);
      setStage('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
      setStage('idle');
    }
  }

  async function handleSaveToFirestore() {
    if (!draft || !verification) return;
    setStage('saving');
    setError(null);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await onSignIn();
      }
      if (!activeUser) {
        throw new Error(t.signInToSaveHint);
      }
      const newId = await saveHeritageEntryToFirestore(
        activeUser,
        draft,
        verification,
        rawText || socialUrl,
        imageUrl,
      );
      setRawText('');
      setSocialUrl('');
      setSourceCredit('');
      setImageUrl('');
      setFollowUpAnswer('');
      setTranscriptReady(false);
      setLinkNotice(null);
      setDraft(null);
      setVerification(null);
      setStage('saved');
      onSaved(newId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save entry to Firestore.',
      );
      setStage('idle');
    }
  }

  function resetForm() {
    setRawText('');
    setSocialUrl('');
    setSourceCredit('');
    setImageUrl('');
    setFollowUpAnswer('');
    setTranscriptReady(false);
    setLinkNotice(null);
    setDraft(null);
    setVerification(null);
    setError(null);
    setStage('idle');
  }

  const stageStatusMessage =
    stage === 'reading'
      ? t.progressReading
      : stage === 'collecting'
        ? t.progressCollecting
        : stage === 'checking'
          ? t.progressChecking
          : stage === 'saved'
            ? t.progressSaved
            : null;

  return (
    <section aria-labelledby="submit-heading" className="space-y-8">
      <div className="border-b border-[var(--virsa-border)] pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2
            id="submit-heading"
            className="font-display text-3xl md:text-4xl font-semibold text-[var(--virsa-text)]"
          >
            {t.submitHeading}
          </h2>
          <p className="text-sm md:text-base text-[var(--virsa-text-muted)] mt-1 leading-relaxed">
            {t.submitSub}
          </p>
        </div>

        {(draft || rawText || socialUrl || imageUrl) && (
          <button
            type="button"
            onClick={resetForm}
            className="text-xs font-medium text-[var(--virsa-text-muted)] underline underline-offset-4 hover:text-[var(--virsa-text)] shrink-0 cursor-pointer"
          >
            {t.startFresh}
          </button>
        )}
      </div>

      {/* Clear Agent Progress Indicator */}
      {stageStatusMessage && (
        <div
          role="status"
          className={`rounded-xl p-4 border flex items-center gap-3 text-sm font-medium ${
            stage === 'saved'
              ? 'bg-[var(--virsa-primary)]/10 border-[var(--virsa-primary)]/30 text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]'
              : 'bg-[var(--virsa-surface-alt)] border-[var(--virsa-border)] text-[var(--virsa-text)]'
          }`}
        >
          {stage === 'saved' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <Loader2 className="w-5 h-5 animate-spin text-[var(--virsa-accent)] shrink-0" />
          )}
          <span>{stageStatusMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Input Mode Switch + Speech / Upload / Social Link + Textbox */}
        <div className="lg:col-span-5 space-y-5 virsa-card rounded-2xl p-6">
          <div
            role="tablist"
            aria-label={t.submitHeading}
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--virsa-surface-alt)] border border-[var(--virsa-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'story'}
              onClick={() => setInputMode('story')}
              className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                inputMode === 'story'
                  ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] shadow-xs'
                  : 'text-[var(--virsa-text-muted)] hover:text-[var(--virsa-text)]'
              }`}
            >
              {t.tabStoryUpload}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'social'}
              onClick={() => setInputMode('social')}
              className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                inputMode === 'social'
                  ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] shadow-xs'
                  : 'text-[var(--virsa-text-muted)] hover:text-[var(--virsa-text)]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.tabSocialLink}</span>
            </button>
          </div>

          {inputMode === 'story' ? (
            /* Two side-by-side equal-sized buttons in the same row */
            <div className="grid grid-cols-2 gap-3 items-stretch">
              <VoiceRecorderButton
                fullWidth
                onRecorded={handleSpeechRecorded}
                disabled={isBusy}
                idleLabel={t.speechBtn}
                stopLabel={t.speechStopBtn}
              />

              <div className="flex w-full">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*,audio/*"
                  onChange={(e) => void handleUploadFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  disabled={isBusy}
                  className="w-full h-full min-h-[3.25rem] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium border border-[var(--virsa-border)] bg-[var(--virsa-surface)] text-[var(--virsa-text)] rounded-xl hover:bg-[var(--virsa-surface-alt)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4 text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] shrink-0" />
                  <span className="truncate">{t.uploadBtn}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label
                htmlFor="social-post-url"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]"
              >
                {t.socialUrlLabel}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="social-post-url"
                  type="url"
                  dir="ltr"
                  value={socialUrl}
                  onChange={(e) => setSocialUrl(e.target.value)}
                  placeholder={t.socialUrlPlaceholder}
                  className="flex-1 px-3.5 py-2.5 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] placeholder:text-[var(--virsa-text-muted)]/60 focus:outline-2 focus:outline-[var(--virsa-primary)]"
                />
                <button
                  type="button"
                  onClick={() => void handleFetchSocialLink()}
                  disabled={isBusy || fetchingLink || !socialUrl.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)] text-[var(--virsa-text)] rounded-xl hover:border-[var(--virsa-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {fetchingLink ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{t.fetchingLinkBtn}</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5 text-[var(--virsa-accent)]" />
                      <span>{t.fetchLinkBtn}</span>
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={loadSampleSocialPost}
                className="text-xs text-[var(--virsa-text-muted)] underline decoration-[var(--virsa-border)] underline-offset-4 hover:text-[var(--virsa-accent)] cursor-pointer"
              >
                {t.sampleSocialBtn}
              </button>
              {linkNotice && (
                <div className="p-3 rounded-xl bg-[var(--virsa-surface-alt)] border border-[var(--virsa-border)] text-xs text-[var(--virsa-text-muted)] leading-relaxed">
                  {linkNotice}
                </div>
              )}
            </div>
          )}

          {/* Transcript / OCR confirmation notice */}
          {transcriptReady && rawText.trim() && (
            <div className="p-3.5 rounded-xl bg-[var(--virsa-highlight)]/15 border border-[var(--virsa-highlight)]/40 text-xs space-y-1">
              <div className="font-semibold text-[var(--virsa-text)]">
                {t.transcriptConfirmTitle}
              </div>
              <p className="text-[var(--virsa-text-muted)]">
                {t.transcriptConfirmBody}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="raw-heritage-text"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]"
            >
              {inputMode === 'social' ? t.socialCaptionLabel : t.rawTextLabel}
            </label>
            <textarea
              id="raw-heritage-text"
              dir="auto"
              rows={7}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (stage === 'saved') setStage('idle');
              }}
              placeholder={
                inputMode === 'social'
                  ? t.socialCaptionPlaceholder
                  : t.rawTextPlaceholder
              }
              className="w-full p-3.5 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] placeholder:text-[var(--virsa-text-muted)]/60 focus:outline-2 focus:outline-[var(--virsa-primary)] leading-relaxed"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="source-credit-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]"
            >
              {t.sourceLabel}
            </label>
            <input
              id="source-credit-input"
              type="text"
              value={sourceCredit}
              onChange={(e) => setSourceCredit(e.target.value)}
              placeholder={t.sourcePlaceholder}
              className="w-full px-3.5 py-2.5 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] placeholder:text-[var(--virsa-text-muted)]/60 focus:outline-2 focus:outline-[var(--virsa-primary)]"
            />
          </div>

          <ImageAttachmentInput value={imageUrl} onChange={setImageUrl} />

          {/* Primary CTA for Collector step when no draft yet */}
          {!draft && (
            <button
              type="button"
              onClick={() => void runCollector(false)}
              disabled={isBusy || (!rawText.trim() && !socialUrl.trim())}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {stage === 'collecting' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.progressCollecting}</span>
                </>
              ) : (
                t.collectBtn
              )}
            </button>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-[var(--virsa-accent)] leading-relaxed break-words">
              {error}
            </div>
          )}
        </div>

        {/* Right column: Collector Draft -> Follow-Up -> Checker -> Save */}
        <div className="lg:col-span-7 space-y-6">
          {!draft ? (
            <div className="space-y-4">
              {stage === 'saved' && (
                <div className="p-4 rounded-xl bg-[var(--virsa-primary)]/10 border border-[var(--virsa-primary)]/30 text-sm text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] font-medium flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.savedBanner}</span>
                </div>
              )}

              <div className="virsa-card rounded-2xl p-8 space-y-4 border-dashed">
                <h3 className="font-display text-2xl font-medium text-[var(--virsa-text)]">
                  {uiLang === 'ur'
                    ? 'محفوظ کرنے سے پہلے دو مرحلہ جاتی جائزہ'
                    : 'Two-Agent Review Before Archiving'}
                </h3>
                <ol className="space-y-2.5 text-sm text-[var(--virsa-text-muted)] list-decimal list-inside leading-relaxed">
                  <li>
                    {uiLang === 'ur'
                      ? 'کلیکٹر ایجنٹ عنوان، زمرہ، ذیلی قسم، صوبہ، مقام اور مراحل ترتیب دیتا ہے اور کمی ہونے پر ایک سوال پوچھتا ہے۔'
                      : 'Collector Agent extracts title, main category, sub-category, province, approximate map coordinates, materials/steps, and attribution—asking one clarifying question if needed.'}
                  </li>
                  <li>
                    {uiLang === 'ur'
                      ? 'چیکر ایجنٹ غیر مصدقہ طبی دعووں کی جانچ اور پاکستانی ثقافتی تناظر کی تصدیق کے بعد محفوظ کرتا ہے۔'
                      : 'Checker Agent audits health claims and verifies Pakistani origin before saving to the archive.'}
                  </li>
                </ol>
              </div>
            </div>
          ) : (
            <div className="virsa-card rounded-2xl p-6 md:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-[var(--virsa-border)] pb-4">
                <h3 className="font-display text-2xl font-semibold text-[var(--virsa-text)]">
                  {draft.title || 'Structured Draft'}
                </h3>
                <span className="text-xs text-[var(--virsa-text-muted)]">
                  {draft.language}
                </span>
              </div>

              {/* Collector Single Follow-Up Question */}
              {draft.followUpQuestion && draft.followUpQuestion.trim() !== '' && (
                <div className="p-4 rounded-xl bg-[var(--virsa-surface-alt)] border border-[var(--virsa-border)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-accent)]">
                      {t.followUpTitle}
                    </p>
                    <SpeakAnswerButton
                      text={draft.followUpQuestion}
                      label={uiLang === 'ur' ? 'سنیں' : 'Listen'}
                    />
                  </div>
                  <p className="text-sm text-[var(--virsa-text)]">
                    {draft.followUpQuestion}
                  </p>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      dir="auto"
                      value={followUpAnswer}
                      onChange={(e) => setFollowUpAnswer(e.target.value)}
                      placeholder={t.followUpPlaceholder}
                      className="flex-1 px-3 py-2 text-sm bg-[var(--virsa-surface)] border border-[var(--virsa-border)] rounded-xl focus:outline-2 focus:outline-[var(--virsa-primary)]"
                    />
                    <VoiceRecorderButton
                      compact
                      onRecorded={runVoiceFollowUpCollector}
                      disabled={isBusy}
                      idleLabel={uiLang === 'ur' ? 'جواب بولیں' : 'Speak Reply'}
                      stopLabel={uiLang === 'ur' ? 'بھیجیں' : 'Send'}
                    />
                    <button
                      type="button"
                      onClick={() => void runCollector(true)}
                      disabled={isBusy || !followUpAnswer.trim()}
                      className="px-4 py-2 text-xs font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {t.updateDraftBtn}
                    </button>
                  </div>
                </div>
              )}

              {/* Editable Structured Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Title
                  </label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Category
                  </label>
                  <select
                    value={draft.mainCategory}
                    onChange={(e) => {
                      const nextMain = e.target.value as MainCategory;
                      setDraft({
                        ...draft,
                        mainCategory: nextMain,
                        subCategory: CATEGORY_SUBCATEGORIES[nextMain][0],
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                  >
                    {MAIN_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {translateCategory(c, uiLang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Sub-category
                  </label>
                  <select
                    value={draft.subCategory}
                    onChange={(e) =>
                      setDraft({ ...draft, subCategory: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                  >
                    {CATEGORY_SUBCATEGORIES[draft.mainCategory].map((sub) => (
                      <option key={sub} value={sub}>
                        {translateSubCategory(sub, uiLang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalProvince}
                  </label>
                  <select
                    value={draft.province}
                    onChange={(e) =>
                      setDraft({ ...draft, province: e.target.value as Province })
                    }
                    className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                  >
                    {[...PROVINCES, 'Pakistan' as Province].map((p) => (
                      <option key={p} value={p}>
                        {translateProvince(p, uiLang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalRegion}
                  </label>
                  <input
                    type="text"
                    value={draft.region}
                    onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                      Map Area / Place
                    </label>
                    <input
                      type="text"
                      value={draft.locationName ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, locationName: e.target.value })
                      }
                      placeholder="Optional landmark or town"
                      className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={draft.latitude ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          latitude: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={draft.longitude ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          longitude: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalLearnedFrom}
                  </label>
                  <input
                    type="text"
                    value={draft.learnedFrom}
                    onChange={(e) =>
                      setDraft({ ...draft, learnedFrom: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalSource}
                  </label>
                  <input
                    type="text"
                    value={draft.source}
                    onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)]"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Details / Steps
                  </label>
                  <textarea
                    rows={4}
                    value={draft.materialsOrSteps.join('\n')}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        materialsOrSteps: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full p-3 text-sm border border-[var(--virsa-border)] rounded-xl bg-[var(--virsa-bg)] leading-relaxed"
                  />
                </div>
              </div>

              {/* Checker Step & Save */}
              <div className="pt-3 border-t border-[var(--virsa-border)] space-y-4">
                {!verification ? (
                  <button
                    type="button"
                    onClick={() => void runChecker()}
                    disabled={isBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {stage === 'checking' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t.progressChecking}</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>{t.checkerBtn}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl border border-[var(--virsa-border)] bg-[var(--virsa-bg)] space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                          {verification.safetyStatus === 'caution_flagged' ? (
                            <>
                              <AlertTriangle className="w-4 h-4 text-[var(--virsa-accent)]" />
                              <span className="text-[var(--virsa-accent)]">
                                {t.modalSafetyCaution}
                              </span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]" />
                              <span className="text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]">
                                {t.modalSafetyCleared}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-[var(--virsa-text-muted)] leading-relaxed">
                          {verification.safetyNotes}
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-[var(--virsa-border)] bg-[var(--virsa-bg)] space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]">
                          <MapPin className="w-4 h-4" />
                          <span>
                            {verification.pakistanPracticeStatus ===
                            'confirmed_pakistani'
                              ? t.modalConfirmedPk
                              : verification.pakistanPracticeStatus ===
                                  'cross_regional_shared'
                                ? t.modalSharedPk
                                : t.modalReviewPk}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--virsa-text-muted)] leading-relaxed">
                          {verification.pakistanPracticeNotes}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <p className="text-xs text-[var(--virsa-text-muted)]">
                        {user
                          ? t.savingAsHint(user.displayName || 'Contributor')
                          : t.signInToSaveHint}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleSaveToFirestore()}
                        disabled={isBusy}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {stage === 'saving' ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>...</span>
                          </>
                        ) : (
                          t.saveFirestoreBtn
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
