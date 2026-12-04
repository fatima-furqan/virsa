import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, MapPin, Trash2, X } from 'lucide-react';
import type { HeritageEntry } from '../types';

interface EntryDetailModalProps {
  entry: HeritageEntry | null;
  currentUserUid?: string | null;
  onClose: () => void;
  onDelete?: (entryId: string) => Promise<void>;
}

const HAS_URDU_SCRIPT = /[\u0600-\u06FF]/;

export function EntryDetailModal({
  entry,
  currentUserUid,
  onClose,
  onDelete,
}: EntryDetailModalProps) {
  useEffect(() => {
    if (!entry) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [entry, onClose]);

  if (!entry) return null;

  const isOwner = Boolean(
    currentUserUid && !entry.isSeeded && entry.authorUid === currentUserUid,
  );
  const isUrduText = HAS_URDU_SCRIPT.test(entry.rawText);

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#F7F4EE] text-[#1C1917] border border-stone-300 rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-[#F7F4EE]/95 backdrop-blur-xs px-6 py-4 border-b border-stone-300 flex items-center justify-between gap-4">
          <div className="text-xs uppercase tracking-widest text-stone-500 truncate">
            <span>{entry.category}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{entry.region}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{entry.language}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close entry"
            className="p-2 rounded-md text-stone-600 hover:text-[#1C1917] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          {entry.imageUrl && (
            <figure className="overflow-hidden rounded-md border border-stone-200 bg-[#EFEAE0]">
              <img
                src={entry.imageUrl}
                alt={entry.title}
                referrerPolicy="no-referrer"
                className="w-full h-64 md:h-80 object-cover"
              />
              <figcaption className="px-4 py-2 text-xs font-editorial italic text-stone-600 border-t border-stone-200">
                Archival Plate — {entry.title}, {entry.region}
              </figcaption>
            </figure>
          )}

          <header className="space-y-3">
            <h2
              id="entry-modal-title"
              className="font-display text-3xl md:text-4xl font-semibold text-[#1C1917] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {entry.title}
            </h2>
            <p className="font-editorial text-base text-stone-700 leading-relaxed max-w-2xl">
              {entry.summary}
            </p>
          </header>

          {/* Accession Metadata Grid */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-stone-300 text-sm">
            <div>
              <dt className="text-xs uppercase tracking-wider text-stone-500">
                Region in Pakistan
              </dt>
              <dd className="mt-1 font-medium text-[#1C1917]">{entry.region}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-stone-500">
                Learned From
              </dt>
              <dd className="mt-1 font-medium text-[#1C1917]">
                {entry.learnedFrom}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-stone-500">
                Source Attribution
              </dt>
              <dd className="mt-1 text-stone-800">{entry.source}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-stone-500">
                Archived By
              </dt>
              <dd className="mt-1 text-stone-800">{entry.authorName}</dd>
            </div>
          </dl>

          {/* Materials or Steps */}
          <section className="space-y-3">
            <h3 className="text-xs uppercase tracking-widest text-stone-500 font-semibold">
              {entry.category === 'Folk Story'
                ? 'Narrative Progression'
                : 'Materials & Method'}
            </h3>
            <ol className="space-y-2.5 list-decimal list-inside font-editorial text-[15px] text-stone-800 leading-relaxed max-w-2xl">
              {entry.materialsOrSteps.map((step, idx) => (
                <li key={idx} className="pl-1">
                  {step}
                </li>
              ))}
            </ol>
          </section>

          {/* Original Submission Text */}
          <section className="space-y-2 pt-2">
            <h3 className="text-xs uppercase tracking-widest text-stone-500 font-semibold">
              Original Oral or Text Record
            </h3>
            <div
              dir={isUrduText ? 'rtl' : 'ltr'}
              lang={isUrduText ? 'ur' : 'en'}
              className={`p-4 rounded-md bg-[#EFEAE0] border border-stone-300/80 text-stone-800 ${
                isUrduText
                  ? 'font-urdu text-lg text-right'
                  : 'font-editorial text-sm leading-relaxed'
              }`}
            >
              {entry.rawText}
            </div>
          </section>

          {/* Checker Agent Audit Notes */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-md border border-stone-300 bg-[#EFEAE0]/60 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                {entry.safetyStatus === 'caution_flagged' ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-[#78350F]" />
                    <span className="text-[#78350F]">
                      Health Claim Caution Flagged
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#14532D]" />
                    <span className="text-[#14532D]">
                      Safety Audit Cleared
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                {entry.safetyNotes}
              </p>
            </div>

            <div className="p-4 rounded-md border border-stone-300 bg-[#EFEAE0]/60 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
                <MapPin className="w-4 h-4" />
                <span>
                  {entry.pakistanPracticeStatus === 'confirmed_pakistani'
                    ? 'Confirmed Practiced in Pakistan'
                    : entry.pakistanPracticeStatus === 'cross_regional_shared'
                      ? 'Practiced in Pakistan & Region'
                      : 'Regional Origin Needs Review'}
                </span>
              </div>
              <p className="text-xs text-stone-700 leading-relaxed">
                {entry.pakistanPracticeNotes}
              </p>
            </div>
          </section>

          {isOwner && onDelete && (
            <div className="pt-4 border-t border-stone-300 flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  await onDelete(entry.id);
                  onClose();
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-red-800 border border-red-300 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove My Entry
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
