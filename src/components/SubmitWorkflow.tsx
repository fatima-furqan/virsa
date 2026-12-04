import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type {
  CheckerVerification,
  CollectorDraft,
  HeritageCategory,
} from '../types';
import { saveHeritageEntryToFirestore } from '../lib/heritageService';

interface SubmitWorkflowProps {
  user: User | null;
  onSignIn: () => Promise<User | null>;
  onSaved: (entryId: string) => void;
}

type InputMode = 'story' | 'social';

const CATEGORIES: HeritageCategory[] = [
  'Recipe',
  'Remedy',
  'Craft',
  'Farming Method',
  'Folk Story',
];

const SAMPLE_SUBMISSIONS = [
  {
    label: 'Urdu Remedy (Kahwa)',
    mode: 'story' as InputMode,
    source: 'Nani Amma oral recipe, Rawalpindi',
    text: 'میری نانی سردیوں میں کھانسی اور گلے کی خراش کے لیے دارچینی، لونگ، ادرک اور تلسی کے پتوں کا قہوہ بناتی تھیں اور کہتی تھیں کہ یہ ہر بیماری کا علاج ہے۔',
  },
  {
    label: 'Social Post (Balochi Embroidery)',
    mode: 'social' as InputMode,
    source: '@makrancrafts on Instagram',
    text: 'Just watched my aunt finish a Balochi Doch (needlework) dress in Turbat! Four panels—zi, guptan, astin, and pado—stitched over 5 months with silk thread and tiny shisha mirrors passed down from her mother.',
  },
];

export function SubmitWorkflow({
  user,
  onSignIn,
  onSaved,
}: SubmitWorkflowProps) {
  const [mode, setMode] = useState<InputMode>('story');
  const [rawText, setRawText] = useState('');
  const [sourceCredit, setSourceCredit] = useState('');
  const [followUpAnswer, setFollowUpAnswer] = useState('');

  const [draft, setDraft] = useState<CollectorDraft | null>(null);
  const [verification, setVerification] = useState<CheckerVerification | null>(
    null,
  );

  const [collecting, setCollecting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSuccessId, setSavedSuccessId] = useState<string | null>(null);

  async function runCollector(isFollowUp = false) {
    if (!rawText.trim()) return;
    setCollecting(true);
    setError(null);
    setVerification(null);
    setSavedSuccessId(null);

    try {
      const response = await fetch('/api/collector', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText,
          sourceCredit: mode === 'social' ? sourceCredit : sourceCredit || undefined,
          followUpAnswer: isFollowUp ? followUpAnswer : undefined,
          previousDraft: isFollowUp ? draft : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Collector agent failed.');
      }
      setDraft(data.draft as CollectorDraft);
      if (isFollowUp) {
        setFollowUpAnswer('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not structure submission.');
    } finally {
      setCollecting(false);
    }
  }

  async function runChecker() {
    if (!draft) return;
    setChecking(true);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setChecking(false);
    }
  }

  async function handleSaveToFirestore() {
    if (!draft || !verification) return;
    setSaving(true);
    setError(null);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await onSignIn();
      }
      if (!activeUser) {
        throw new Error('Please sign in with Google to save entries to Firestore.');
      }
      const newId = await saveHeritageEntryToFirestore(
        activeUser,
        draft,
        verification,
        rawText,
      );
      setSavedSuccessId(newId);
      onSaved(newId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save entry to Firestore.',
      );
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setRawText('');
    setSourceCredit('');
    setFollowUpAnswer('');
    setDraft(null);
    setVerification(null);
    setError(null);
    setSavedSuccessId(null);
  }

  return (
    <section aria-labelledby="submit-heading" className="space-y-8">
      <div className="border-b border-stone-300 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs uppercase tracking-widest text-stone-500">
            Community Submission Desk
          </p>
          <h2
            id="submit-heading"
            className="font-display text-3xl md:text-4xl font-semibold text-[#1C1917]"
          >
            Preserve a Tradition in Virsa
          </h2>
          <p className="font-editorial text-sm md:text-base text-stone-700 leading-relaxed">
            Type a family recipe, remedy, craft, farming method, or folk tale in Urdu or English, or paste a social media post with attribution.
          </p>
        </div>

        {(draft || rawText) && (
          <button
            type="button"
            onClick={resetForm}
            className="text-xs font-medium text-stone-600 underline underline-offset-4 hover:text-[#1C1917] shrink-0 cursor-pointer"
          >
            Start Fresh
          </button>
        )}
      </div>

      {/* Mode toggle + quick sample fills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Submission input mode"
          className="inline-flex items-center gap-1 p-1 bg-[#EFEAE0] border border-stone-300/80 rounded-lg w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'story'}
            onClick={() => setMode('story')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'story'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-stone-600 hover:text-[#1C1917]'
            }`}
          >
            Write Story (Urdu / English)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'social'}
            onClick={() => setMode('social')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'social'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-stone-600 hover:text-[#1C1917]'
            }`}
          >
            Paste Social Media Post
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
          <span className="uppercase tracking-wider text-stone-500">Examples:</span>
          {SAMPLE_SUBMISSIONS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setMode(sample.mode);
                setRawText(sample.text);
                setSourceCredit(sample.source);
                setDraft(null);
                setVerification(null);
                setError(null);
              }}
              className="underline decoration-stone-400 underline-offset-4 hover:text-[#1E3A8A] cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Raw submission input */}
        <div className="lg:col-span-5 space-y-5 bg-white border border-stone-300 rounded-lg p-6">
          <div className="space-y-2">
            <label
              htmlFor="raw-heritage-text"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-600"
            >
              {mode === 'social'
                ? 'Pasted Social Post Text (Urdu or English)'
                : 'Your Story or Tradition (Urdu or English)'}
            </label>
            <textarea
              id="raw-heritage-text"
              dir="auto"
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                mode === 'social'
                  ? 'Paste the Instagram, Facebook, X, or WhatsApp post text here...'
                  : 'یہاں اردو یا انگریزی میں اپنی خاندانی ترکیب، ٹوٹکا، ہنر یا لوک کہانی لکھیں...'
              }
              className="w-full p-3.5 text-sm bg-[#F7F4EE]/50 border border-stone-300 rounded-md text-[#1C1917] placeholder:text-stone-400 focus:outline-2 focus:outline-[#1E3A8A] leading-relaxed"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="source-credit-input"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-600"
            >
              {mode === 'social'
                ? 'Source Credit (Author, Handle, or Link)'
                : 'Optional Source or Family Attribution'}
            </label>
            <input
              id="source-credit-input"
              type="text"
              value={sourceCredit}
              onChange={(e) => setSourceCredit(e.target.value)}
              placeholder={
                mode === 'social'
                  ? 'e.g., @lahoreheritage on Instagram'
                  : 'e.g., Learned from Dadi in Bahawalpur'
              }
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7F4EE]/50 border border-stone-300 rounded-md text-[#1C1917] placeholder:text-stone-400 focus:outline-2 focus:outline-[#1E3A8A]"
            />
          </div>

          <button
            type="button"
            onClick={() => void runCollector(false)}
            disabled={collecting || !rawText.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium bg-[#1C1917] text-[#F7F4EE] rounded-md hover:bg-stone-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            {collecting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Collector Agent Structuring...
              </>
            ) : (
              'Structure with Collector Agent'
            )}
          </button>

          {error && (
            <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed">
              {error}
            </div>
          )}
        </div>

        {/* Right column: Collector output -> Follow-up -> Checker -> Save */}
        <div className="lg:col-span-7 space-y-6">
          {!draft ? (
            <div className="border border-stone-300 border-dashed rounded-lg p-8 bg-[#EFEAE0]/40 space-y-3">
              <p className="text-xs uppercase tracking-widest text-stone-500">
                Archival Workflow
              </p>
              <h3 className="font-display text-2xl font-medium text-[#1C1917]">
                Two-Agent Review Before Archiving
              </h3>
              <ol className="space-y-2 text-sm text-stone-700 font-editorial list-decimal list-inside">
                <li>
                  <strong>Collector Agent</strong> extracts title, category, Pakistani region, materials or steps, who it was learned from, and source attribution—asking one clarifying question if something key is missing.
                </li>
                <li>
                  <strong>Checker Agent</strong> flags unsafe or unverified health claims and verifies whether the tradition is practiced in Pakistan before saving to Firestore.
                </li>
              </ol>
            </div>
          ) : (
            <div className="bg-white border border-stone-300 rounded-lg p-6 md:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-stone-200 pb-4">
                <div>
                  <p className="text-xs uppercase tracking-widest text-stone-500">
                    Step 1 · Collector Draft
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[#1C1917]">
                    Structured Heritage Record
                  </h3>
                </div>
                <span className="text-xs text-stone-500">{draft.language}</span>
              </div>

              {/* Single Follow-Up Question from Collector */}
              {draft.followUpQuestion && draft.followUpQuestion.trim() !== '' && (
                <div className="p-4 rounded-md bg-[#EFEAE0] border border-stone-300 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
                    Collector Follow-Up Question
                  </p>
                  <p className="text-sm text-[#1C1917] font-editorial">
                    {draft.followUpQuestion}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={followUpAnswer}
                      onChange={(e) => setFollowUpAnswer(e.target.value)}
                      placeholder="Reply here to complete the entry..."
                      className="flex-1 px-3 py-2 text-sm bg-white border border-stone-300 rounded-md focus:outline-2 focus:outline-[#1E3A8A]"
                    />
                    <button
                      type="button"
                      onClick={() => void runCollector(true)}
                      disabled={collecting || !followUpAnswer.trim()}
                      className="px-4 py-2 text-xs font-medium bg-[#1E3A8A] text-[#F7F4EE] rounded-md hover:bg-[#172E6E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {collecting ? 'Updating...' : 'Update Draft'}
                    </button>
                  </div>
                </div>
              )}

              {/* Editable structured fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs uppercase tracking-wider text-stone-500">
                    Title
                  </label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) =>
                      setDraft({ ...draft, title: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F7F4EE]/40"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs uppercase tracking-wider text-stone-500">
                    Category
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        category: e.target.value as HeritageCategory,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F7F4EE]/40"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs uppercase tracking-wider text-stone-500">
                    Region
                  </label>
                  <input
                    type="text"
                    value={draft.region}
                    onChange={(e) =>
                      setDraft({ ...draft, region: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F7F4EE]/40"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs uppercase tracking-wider text-stone-500">
                    Learned From
                  </label>
                  <input
                    type="text"
                    value={draft.learnedFrom}
                    onChange={(e) =>
                      setDraft({ ...draft, learnedFrom: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F7F4EE]/40"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs uppercase tracking-wider text-stone-500">
                    Source Credit
                  </label>
                  <input
                    type="text"
                    value={draft.source}
                    onChange={(e) =>
                      setDraft({ ...draft, source: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F7F4EE]/40"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs uppercase tracking-wider text-stone-500">
                    Materials or Steps (one per line)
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
                    className="w-full p-3 text-sm border border-stone-300 rounded-md bg-[#F7F4EE]/40 leading-relaxed"
                  />
                </div>
              </div>

              {/* Checker Step */}
              <div className="pt-2 border-t border-stone-200 space-y-4">
                {!verification ? (
                  <button
                    type="button"
                    onClick={() => void runChecker()}
                    disabled={checking}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1E3A8A] text-[#F7F4EE] rounded-md hover:bg-[#172E6E] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {checking ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Running Checker Agent...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        Run Checker Verification
                      </>
                    )}
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-md border border-stone-300 bg-[#F7F4EE] space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                          {verification.safetyStatus === 'caution_flagged' ? (
                            <>
                              <AlertTriangle className="w-4 h-4 text-[#78350F]" />
                              <span className="text-[#78350F]">
                                Caution Flagged
                              </span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-[#14532D]" />
                              <span className="text-[#14532D]">
                                Safety Check Cleared
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-stone-700 leading-relaxed">
                          {verification.safetyNotes}
                        </p>
                      </div>

                      <div className="p-4 rounded-md border border-stone-300 bg-[#F7F4EE] space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
                          <MapPin className="w-4 h-4" />
                          <span>
                            {verification.pakistanPracticeStatus ===
                            'confirmed_pakistani'
                              ? 'Confirmed in Pakistan'
                              : verification.pakistanPracticeStatus ===
                                  'cross_regional_shared'
                                ? 'Practiced in Pakistan & Region'
                                : 'Needs Regional Review'}
                          </span>
                        </div>
                        <p className="text-xs text-stone-700 leading-relaxed">
                          {verification.pakistanPracticeNotes}
                        </p>
                      </div>
                    </div>

                    {savedSuccessId ? (
                      <div className="p-4 rounded-md bg-[#EFEAE0] border border-stone-300 text-sm text-[#14532D] font-medium">
                        Saved to Virsa Firestore archive. You can view it in Browse Archive now.
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <p className="text-xs text-stone-600">
                          {user
                            ? `Saving to Firestore as ${user.displayName || 'Contributor'}.`
                            : 'You will be prompted to sign in with Google before saving to Firestore.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleSaveToFirestore()}
                          disabled={saving}
                          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#14532D] text-[#F7F4EE] rounded-md hover:bg-[#0F3F22] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {saving ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Saving to Firestore...
                            </>
                          ) : (
                            'Save Entry to Firestore'
                          )}
                        </button>
                      </div>
                    )}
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
