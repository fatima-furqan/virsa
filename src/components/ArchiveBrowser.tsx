import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, Search } from 'lucide-react';
import type { HeritageCategory, HeritageEntry } from '../types';

interface ArchiveBrowserProps {
  entries: HeritageEntry[];
  loading: boolean;
  onSelectEntry: (entry: HeritageEntry) => void;
  onGoToSubmit: () => void;
}

const CATEGORIES: Array<'All' | HeritageCategory> = [
  'All',
  'Recipe',
  'Remedy',
  'Craft',
  'Farming Method',
  'Folk Story',
];

function EntryCardMedia({ entry }: { entry: HeritageEntry }) {
  const [failed, setFailed] = useState(false);

  if (entry.imageUrl && !failed) {
    return (
      <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFEAE0] border-b border-stone-200">
        <img
          src={entry.imageUrl}
          alt={entry.title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  return (
    <div className="aspect-[4/3] w-full bg-[#EFEAE0] border-b border-stone-200 p-6 flex flex-col justify-between">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-widest text-stone-500">
        <span>{entry.category}</span>
        <span>{entry.language}</span>
      </div>
      <div className="my-auto">
        <p className="font-display text-2xl font-medium text-[#1C1917] leading-snug line-clamp-3">
          {entry.title}
        </p>
      </div>
      <div className="flex items-center gap-2 text-xs text-stone-600">
        <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A]" />
        <span className="truncate">{entry.region}</span>
      </div>
    </div>
  );
}

export function ArchiveBrowser({
  entries,
  loading,
  onSelectEntry,
  onGoToSubmit,
}: ArchiveBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | HeritageCategory>('All');
  const [selectedRegion, setSelectedRegion] = useState<string>('All');

  const regions = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.region) set.add(e.region);
    }
    return ['All', ...Array.from(set).sort()];
  }, [entries]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (selectedCategory !== 'All' && entry.category !== selectedCategory) {
        return false;
      }
      if (selectedRegion !== 'All' && entry.region !== selectedRegion) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        entry.title,
        entry.category,
        entry.region,
        entry.learnedFrom,
        entry.source,
        entry.summary,
        entry.rawText,
        ...entry.materialsOrSteps,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, searchQuery, selectedCategory, selectedRegion]);

  return (
    <section aria-labelledby="browse-heading" className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-300 pb-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
            Catalog & Oral Repository
          </p>
          <h2
            id="browse-heading"
            className="font-display text-3xl md:text-4xl font-semibold text-[#1C1917]"
          >
            Browse & Search the Archive
          </h2>
        </div>
        <p className="text-sm text-stone-600 tabular-nums">
          Showing {filtered.length} of {entries.length} preserved entries
        </p>
      </div>

      {/* Search and filter controls */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recipes, crafts, remedies, Urdu text, regions, or elders..."
              aria-label="Search heritage archive"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-stone-300 rounded-md text-[#1C1917] placeholder:text-stone-400 focus:outline-2 focus:outline-[#1E3A8A]"
            />
          </div>

          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            aria-label="Filter by region"
            className="px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-md text-[#1C1917] focus:outline-2 focus:outline-[#1E3A8A] lg:w-64"
          >
            {regions.map((region) => (
              <option key={region} value={region}>
                {region === 'All' ? 'All Pakistani Regions' : region}
              </option>
            ))}
          </select>
        </div>

        {/* Interactive segmented category filter */}
        <div
          role="tablist"
          aria-label="Filter by heritage category"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-[#EFEAE0] rounded-lg w-fit border border-stone-300/70"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-stone-600 hover:text-[#1C1917]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results grid */}
      {loading && entries.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-80 rounded-lg border border-stone-300 bg-[#EFEAE0] animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-stone-300 bg-[#EFEAE0]/60 rounded-lg p-10 text-center space-y-3">
          <p className="font-display text-2xl font-medium text-[#1C1917]">
            No matching heritage records found
          </p>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Try clearing your search filters, or contribute this tradition directly to preserve it in Virsa.
          </p>
          <button
            type="button"
            onClick={onGoToSubmit}
            className="mt-2 px-4 py-2 text-xs font-medium bg-[#1E3A8A] text-[#F7F4EE] rounded-md hover:bg-[#172E6E] transition-colors cursor-pointer"
          >
            Submit a Tradition
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((entry) => (
            <article
              key={entry.id}
              onClick={() => onSelectEntry(entry)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectEntry(entry);
                }
              }}
              tabIndex={0}
              role="button"
              className="group flex flex-col border border-stone-300 bg-white rounded-lg overflow-hidden hover:border-stone-500 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
            >
              <EntryCardMedia entry={entry} />

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs text-stone-500 flex flex-wrap items-center gap-1.5">
                    <span>{entry.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.region}</span>
                  </div>

                  <h3 className="font-display text-xl font-semibold text-[#1C1917] leading-snug group-hover:text-[#1E3A8A] transition-colors">
                    {entry.title}
                  </h3>

                  <p className="font-editorial text-sm text-stone-700 leading-relaxed line-clamp-3">
                    {entry.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-stone-200 flex items-center justify-between gap-2 text-xs text-stone-600">
                  <span className="truncate">From: {entry.learnedFrom}</span>
                  {entry.safetyStatus === 'caution_flagged' && (
                    <span className="inline-flex items-center gap-1 text-[#78350F] font-medium shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Caution Note
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
