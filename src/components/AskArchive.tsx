import { useState } from 'react';
import { ArrowRight, BookMarked, Loader2 } from 'lucide-react';
import { UI_TEXT } from '../data/i18n';
import type { ArchiveAnswer, HeritageEntry, UiLang } from '../types';
import { SpeakAnswerButton } from './SpeakAnswerButton';
import {
  VoiceRecorderButton,
  type RecordedAudioPayload,
} from './VoiceRecorderButton';

interface AskArchiveProps {
  entries: HeritageEntry[];
  uiLang: UiLang;
  onSelectEntryById: (id: string) => void;
}

const EXAMPLE_QUESTIONS_EN = [
  'How is Multani blue pottery glazed and fired?',
  'What does the Balochistan Karez irrigation system do?',
  'Tell me about Lahore Fort and Badshahi Mosque.',
];

const EXAMPLE_QUESTIONS_UR = [
  'ملتانی کاشی گری کے برتن کیسے بنائے جاتے ہیں؟',
  'بلوچستان میں کاریز کا نظام کیسے کام کرتا ہے؟',
  'شاہی قلعہ لاہور کے بارے میں محفوظ معلومات بتائیں۔',
];

export function AskArchive({
  entries,
  uiLang,
  onSelectEntryById,
}: AskArchiveProps) {
  const t = UI_TEXT[uiLang];
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ArchiveAnswer | null>(null);

  const examples =
    uiLang === 'ur' ? EXAMPLE_QUESTIONS_UR : EXAMPLE_QUESTIONS_EN;

  async function handleAsk(promptText?: string) {
    const q = (promptText ?? question).trim();
    if (!q) return;
    if (promptText) setQuestion(promptText);

    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/archive/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, entries }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not query the archive.');
      }
      setResult(data as ArchiveAnswer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Archive query failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVoiceAsk(audio: RecordedAudioPayload) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/archive/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: audio.audioBase64,
          mimeType: audio.mimeType,
          entries,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not process voice question.');
      }
      const archiveResult = data as ArchiveAnswer;
      if (archiveResult.recognizedQuestion) {
        setQuestion(archiveResult.recognizedQuestion);
      }
      setResult(archiveResult);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Voice archive query failed.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      aria-labelledby="ask-archive-heading"
      className="virsa-card rounded-2xl p-6 md:p-9 space-y-6"
    >
      <div className="max-w-2xl space-y-1.5">
        <h2
          id="ask-archive-heading"
          className="font-display text-2xl md:text-3xl font-semibold text-[var(--virsa-text)]"
        >
          {t.askHeading}
        </h2>
        <p className="text-sm text-[var(--virsa-text-muted)] leading-relaxed">
          {t.askSub}
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk();
        }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <input
          type="text"
          dir="auto"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t.askPlaceholder}
          aria-label={t.askHeading}
          className="flex-1 px-4 py-3 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] placeholder:text-[var(--virsa-text-muted)]/70 focus:outline-2 focus:outline-[var(--virsa-primary)]"
        />
        <VoiceRecorderButton
          onRecorded={handleVoiceAsk}
          disabled={loading}
          idleLabel={uiLang === 'ur' ? 'بولیں' : 'Speak'}
          stopLabel={uiLang === 'ur' ? 'بھیجیں' : 'Stop & Ask'}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t.askSearching}</span>
            </>
          ) : (
            <>
              <span>{t.askButton}</span>
              <ArrowRight className={`w-4 h-4 ${uiLang === 'ur' ? 'rotate-180' : ''}`} />
            </>
          )}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--virsa-text-muted)]">
        {examples.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => void handleAsk(sample)}
            className="text-start underline decoration-[var(--virsa-border)] underline-offset-4 hover:text-[var(--virsa-accent)] transition-colors cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-[var(--virsa-accent)] leading-relaxed break-words">
          {error}
        </div>
      )}

      {result && (
        <div className="bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-widest text-[var(--virsa-text-muted)]">
                {t.askResponse}
              </div>
              {result.recognizedQuestion && (
                <p dir="auto" className="text-xs text-[var(--virsa-text-muted)]">
                  {t.askUnderstood}{' '}
                  <span className="font-medium text-[var(--virsa-text)]">
                    {result.recognizedQuestion}
                  </span>
                </p>
              )}
            </div>
            <SpeakAnswerButton
              text={result.answer}
              label={uiLang === 'ur' ? 'سنیں' : 'Listen'}
            />
          </div>

          <p
            dir="auto"
            className="text-base text-[var(--virsa-text)] leading-relaxed whitespace-pre-line max-w-2xl"
          >
            {result.answer}
          </p>

          {result.citedEntryIds && result.citedEntryIds.length > 0 && (
            <div className="pt-4 border-t border-[var(--virsa-border)] space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--virsa-text-muted)]">
                <BookMarked className="w-3.5 h-3.5 text-[var(--virsa-accent)]" />
                <span>{t.citedRecords}:</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {result.citedEntryIds.map((id, idx) => {
                  const found = entries.find((e) => e.id === id);
                  const title =
                    uiLang === 'ur'
                      ? found?.urduTitle || result.citedTitles?.[idx] || found?.title || id
                      : result.citedTitles?.[idx] || found?.title || id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectEntryById(id)}
                      className="text-xs font-medium text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] underline underline-offset-4 hover:text-[var(--virsa-accent)] cursor-pointer"
                    >
                      {title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
