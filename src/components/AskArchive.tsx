import { useState } from 'react';
import { ArrowRight, BookMarked, Loader2 } from 'lucide-react';
import type { ArchiveAnswer, HeritageEntry } from '../types';

interface AskArchiveProps {
  entries: HeritageEntry[];
  onSelectEntryById: (id: string) => void;
}

const EXAMPLE_QUESTIONS = [
  'How is Multani blue pottery glazed and fired?',
  'Which saved entries mention winter food or drinks from Punjab?',
  'How does the Balochistan Karez irrigation system work?',
  'Do you have a recipe for Italian truffle risotto?',
];

export function AskArchive({ entries, onSelectEntryById }: AskArchiveProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ArchiveAnswer | null>(null);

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

  return (
    <section
      aria-labelledby="ask-archive-heading"
      className="border border-stone-300 bg-[#EFEAE0]/70 rounded-lg p-6 md:p-10 space-y-6"
    >
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs uppercase tracking-widest text-stone-500">
          Grounded Reference Desk
        </p>
        <h2
          id="ask-archive-heading"
          className="font-display text-3xl md:text-4xl font-semibold text-[#1C1917]"
        >
          Ask the Archive
        </h2>
        <p className="font-editorial text-sm md:text-base text-stone-700 leading-relaxed">
          Answers are drawn strictly from the {entries.length} saved entries in Virsa—never from outside guesswork—with citations back to each recorded tradition.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk();
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask in Urdu or English (e.g., What natural dyes are used in Sindhi Ajrak?)"
          aria-label="Ask a question about saved Virsa entries"
          className="flex-1 px-4 py-3 text-sm bg-white border border-stone-300 rounded-md text-[#1C1917] placeholder:text-stone-400 focus:outline-2 focus:outline-[#1E3A8A]"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium bg-[#1E3A8A] text-[#F7F4EE] rounded-md hover:bg-[#172E6E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Searching Records...
            </>
          ) : (
            <>
              Ask Archive
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-600">
        <span className="uppercase tracking-wider text-stone-500">Try:</span>
        {EXAMPLE_QUESTIONS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => void handleAsk(sample)}
            className="text-left underline decoration-stone-400 underline-offset-4 hover:text-[#1E3A8A] transition-colors cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-md bg-red-50 border border-red-200 text-xs text-red-900">
          {error}
        </div>
      )}

      {result && (
        <div className="bg-white border border-stone-300 rounded-md p-6 space-y-4">
          <div className="text-xs uppercase tracking-widest text-stone-500">
            Archive Response
          </div>
          <p
            dir="auto"
            className="font-editorial text-base text-[#1C1917] leading-relaxed whitespace-pre-line max-w-2xl"
          >
            {result.answer}
          </p>

          {result.citedEntryIds && result.citedEntryIds.length > 0 && (
            <div className="pt-4 border-t border-stone-200 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-stone-600">
                <BookMarked className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>Cited Archive Records:</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {result.citedEntryIds.map((id, idx) => {
                  const title =
                    result.citedTitles?.[idx] ||
                    entries.find((e) => e.id === id)?.title ||
                    id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectEntryById(id)}
                      className="text-xs font-medium text-[#1E3A8A] underline underline-offset-4 hover:text-[#172E6E] cursor-pointer"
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
