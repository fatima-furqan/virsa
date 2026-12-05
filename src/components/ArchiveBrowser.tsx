import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, MapPin, Search } from 'lucide-react';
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
import type { HeritageEntry, MainCategory, Province, UiLang } from '../types';
import { RegionalLocationStrip } from './RegionalLocationStrip';

interface ArchiveBrowserProps {
  entries: HeritageEntry[];
  loading: boolean;
  uiLang: UiLang;
  selectedMainCategory: 'All' | MainCategory;
  selectedSubCategory: string;
  selectedProvince: 'All' | Province;
  onChangeMainCategory: (main: 'All' | MainCategory) => void;
  onChangeSubCategory: (sub: string) => void;
  onChangeProvince: (province: 'All' | Province) => void;
  currentUserUid?: string | null;
  onSelectEntry: (entry: HeritageEntry) => void;
  onGoToSubmit: () => void;
}

function EntryCardMedia({
  entry,
  uiLang,
}: {
  entry: HeritageEntry;
  uiLang: UiLang;
}) {
  const [failed, setFailed] = useState(false);
  const displayTitle =
    uiLang === 'ur' ? entry.urduTitle || entry.title : entry.title;
  const displayCat = translateCategory(entry.mainCategory, uiLang);
  const displayProvince = translateProvince(entry.province, uiLang);

  return (
    <div className="p-4 pb-0">
      <div className="mehrab-frame aspect-[4/3] w-full bg-[var(--virsa-surface-alt)] border border-[var(--virsa-border)] relative">
        {entry.imageUrl && !failed ? (
          <img
            src={entry.imageUrl}
            alt={displayTitle}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full p-5 flex flex-col justify-between text-center bg-gradient-to-b from-[var(--virsa-surface-alt)] to-[var(--virsa-bg)]">
            <div className="text-[11px] font-medium uppercase tracking-widest text-[var(--virsa-text-muted)] pt-3">
              {displayCat}
            </div>
            <p className="font-display text-lg font-semibold text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] leading-snug line-clamp-3 px-2">
              {displayTitle}
            </p>
            <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--virsa-text-muted)] pb-1">
              {entry.mainCategory === 'Places' ? (
                <MapPin className="w-3.5 h-3.5 text-[var(--virsa-accent)] shrink-0" />
              ) : (
                <BookOpen className="w-3.5 h-3.5 text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] shrink-0" />
              )}
              <span className="truncate">{displayProvince}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ArchiveBrowser({
  entries,
  loading,
  uiLang,
  selectedMainCategory,
  selectedSubCategory,
  selectedProvince,
  onChangeMainCategory,
  onChangeSubCategory,
  onChangeProvince,
  currentUserUid,
  onSelectEntry,
  onGoToSubmit,
}: ArchiveBrowserProps) {
  const t = UI_TEXT[uiLang];
  const [searchQuery, setSearchQuery] = useState('');

  const subCategories = useMemo(() => {
    if (selectedMainCategory === 'All') return [];
    return CATEGORY_SUBCATEGORIES[selectedMainCategory];
  }, [selectedMainCategory]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (
        selectedMainCategory !== 'All' &&
        entry.mainCategory !== selectedMainCategory
      ) {
        return false;
      }
      if (
        selectedMainCategory !== 'All' &&
        selectedSubCategory !== 'All' &&
        entry.subCategory !== selectedSubCategory
      ) {
        return false;
      }
      if (selectedProvince !== 'All' && entry.province !== selectedProvince) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        entry.title,
        entry.urduTitle ?? '',
        entry.mainCategory,
        entry.subCategory,
        entry.province,
        entry.region,
        entry.locationName ?? '',
        entry.learnedFrom,
        entry.source,
        entry.summary,
        entry.urduSummary ?? '',
        entry.rawText,
        ...entry.materialsOrSteps,
        ...(entry.urduMaterialsOrSteps ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    entries,
    searchQuery,
    selectedMainCategory,
    selectedSubCategory,
    selectedProvince,
  ]);

  return (
    <section aria-labelledby="browse-heading" className="space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--virsa-border)] pb-5">
        <div>
          <h2
            id="browse-heading"
            className="font-display text-3xl md:text-4xl font-semibold text-[var(--virsa-text)]"
          >
            {t.browseHeading}
          </h2>
          <p className="text-sm text-[var(--virsa-text-muted)] mt-1">
            {t.browseSub}
          </p>
        </div>
        <p className="text-sm text-[var(--virsa-text-muted)] tabular-nums">
          {t.showingCount(filtered.length, entries.length)}
        </p>
      </div>

      {/* Search and filter controls */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row gap-3.5">
          <div className="relative flex-1">
            <Search
              className={`w-4 h-4 text-[var(--virsa-text-muted)] absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                uiLang === 'ur' ? 'right-3.5' : 'left-3.5'
              }`}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.browseHeading}
              className={`w-full py-2.5 text-sm bg-[var(--virsa-surface)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] placeholder:text-[var(--virsa-text-muted)]/70 focus:outline-2 focus:outline-[var(--virsa-primary)] ${
                uiLang === 'ur' ? 'pr-10 pl-4' : 'pl-10 pr-4'
              }`}
            />
          </div>

          <select
            value={selectedProvince}
            onChange={(e) =>
              onChangeProvince(e.target.value as 'All' | Province)
            }
            aria-label={t.modalProvince}
            className="px-3.5 py-2.5 text-sm bg-[var(--virsa-surface)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] focus:outline-2 focus:outline-[var(--virsa-primary)] lg:w-64"
          >
            <option value="All">{t.allProvinces}</option>
            {PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {translateProvince(prov, uiLang)}
              </option>
            ))}
          </select>
        </div>

        {/* Main category tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label={t.navCategories}
            className="flex flex-wrap items-center gap-1.5 p-1 bg-[var(--virsa-surface-alt)] rounded-xl border border-[var(--virsa-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedMainCategory === 'All'}
              onClick={() => onChangeMainCategory('All')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                selectedMainCategory === 'All'
                  ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] shadow-xs'
                  : 'text-[var(--virsa-text-muted)] hover:text-[var(--virsa-text)]'
              }`}
            >
              {t.navAllCategories}
            </button>
            {MAIN_CATEGORIES.map((category) => {
              const active = selectedMainCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeMainCategory(category)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] shadow-xs'
                      : 'text-[var(--virsa-text-muted)] hover:text-[var(--virsa-text)]'
                  }`}
                >
                  {translateCategory(category, uiLang)}
                </button>
              );
            })}
          </div>

          {/* Sub-category selector when a main category is active */}
          {subCategories.length > 0 && (
            <select
              value={selectedSubCategory}
              onChange={(e) => onChangeSubCategory(e.target.value)}
              aria-label={t.allSubCategories}
              className="px-3.5 py-2 text-xs font-medium bg-[var(--virsa-surface)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] focus:outline-2 focus:outline-[var(--virsa-primary)]"
            >
              <option value="All">{t.allSubCategories}</option>
              {subCategories.map((sub) => (
                <option key={sub} value={sub}>
                  {translateSubCategory(sub, uiLang)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {loading && entries.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-80 rounded-2xl border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)] animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="virsa-card rounded-2xl p-10 text-center space-y-3">
          <p className="font-display text-2xl font-medium text-[var(--virsa-text)]">
            {t.emptyTitle}
          </p>
          <p className="text-sm text-[var(--virsa-text-muted)] max-w-md mx-auto">
            {t.emptyBody}
          </p>
          <button
            type="button"
            onClick={onGoToSubmit}
            className="mt-2 px-5 py-2.5 text-xs font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors cursor-pointer"
          >
            {t.heroCtaSubmit}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((entry) => {
            const displayTitle =
              uiLang === 'ur' ? entry.urduTitle || entry.title : entry.title;
            const displaySummary =
              uiLang === 'ur'
                ? entry.urduSummary || entry.summary
                : entry.summary;

            return (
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
                className="group virsa-card rounded-2xl overflow-hidden flex flex-col hover:border-[var(--virsa-primary)] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--virsa-primary)]"
              >
                <EntryCardMedia entry={entry} uiLang={uiLang} />

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-xs text-[var(--virsa-accent)] font-medium flex flex-wrap items-center gap-1.5">
                      <span>{translateCategory(entry.mainCategory, uiLang)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {translateSubCategory(entry.subCategory, uiLang)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[var(--virsa-text-muted)] font-normal">
                        {translateProvince(entry.province, uiLang)}
                      </span>
                    </div>

                    <h3 className="font-display text-xl font-semibold text-[var(--virsa-text)] leading-snug group-hover:text-[var(--virsa-primary)] dark:group-hover:text-[var(--virsa-highlight)] transition-colors">
                      {displayTitle}
                    </h3>

                    <p className="text-sm text-[var(--virsa-text-muted)] leading-relaxed line-clamp-3">
                      {displaySummary}
                    </p>
                  </div>

                  <div className="pt-2.5 space-y-2.5">
                    <RegionalLocationStrip province={entry.province} variant="bar" />
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--virsa-text-muted)]">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--virsa-accent)]" />
                        <span className="truncate">{entry.region}</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {currentUserUid &&
                          !entry.isSeeded &&
                          entry.authorUid === currentUserUid && (
                            <span className="text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] font-semibold">
                              {t.yourEntry}
                            </span>
                          )}
                        {entry.safetyStatus === 'caution_flagged' && (
                          <span className="inline-flex items-center gap-1 text-[var(--virsa-accent)] font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {t.cautionNote}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
