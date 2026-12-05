import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MapPin,
  Pencil,
  Trash2,
  X,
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
import type { EditableHeritageFields } from '../lib/heritageService';
import type { HeritageEntry, MainCategory, Province, UiLang } from '../types';
import { ImageAttachmentInput } from './ImageAttachmentInput';
import { RegionalLocationStrip } from './RegionalLocationStrip';

interface EntryDetailModalProps {
  entry: HeritageEntry | null;
  uiLang: UiLang;
  translatingEntryId?: string | null;
  currentUserUid?: string | null;
  onClose: () => void;
  onEnsureUrduTranslation?: (entry: HeritageEntry) => void;
  onUpdate?: (entryId: string, updates: EditableHeritageFields) => Promise<void>;
  onDelete?: (entryId: string) => Promise<void>;
}

const HAS_URDU_SCRIPT = /[\u0600-\u06FF]/;

export function EntryDetailModal({
  entry,
  uiLang,
  translatingEntryId,
  currentUserUid,
  onClose,
  onEnsureUrduTranslation,
  onUpdate,
  onDelete,
}: EntryDetailModalProps) {
  const t = UI_TEXT[uiLang];
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState('');
  const [editMainCategory, setEditMainCategory] = useState<MainCategory>('Food');
  const [editSubCategory, setEditSubCategory] = useState('Main dishes');
  const [editProvince, setEditProvince] = useState<Province>('Punjab');
  const [editRegion, setEditRegion] = useState('');
  const [editLocationName, setEditLocationName] = useState('');
  const [editLatitude, setEditLatitude] = useState('');
  const [editLongitude, setEditLongitude] = useState('');
  const [editLearnedFrom, setEditLearnedFrom] = useState('');
  const [editSource, setEditSource] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editStepsText, setEditStepsText] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');

  useEffect(() => {
    setIsEditing(false);
    setConfirmDelete(false);
    setSavingEdit(false);
    setDeleting(false);
    setActionError(null);

    if (entry) {
      setEditTitle(entry.title);
      setEditMainCategory(entry.mainCategory);
      setEditSubCategory(entry.subCategory);
      setEditProvince(entry.province);
      setEditRegion(entry.region);
      setEditLocationName(entry.locationName ?? '');
      setEditLatitude(
        typeof entry.latitude === 'number' ? String(entry.latitude) : '',
      );
      setEditLongitude(
        typeof entry.longitude === 'number' ? String(entry.longitude) : '',
      );
      setEditLearnedFrom(entry.learnedFrom);
      setEditSource(entry.source);
      setEditSummary(entry.summary);
      setEditStepsText(entry.materialsOrSteps.join('\n'));
      setEditImageUrl(entry.imageUrl);
    }
  }, [entry?.id]);

  useEffect(() => {
    if (entry && uiLang === 'ur' && !entry.urduTitle && onEnsureUrduTranslation) {
      onEnsureUrduTranslation(entry);
    }
  }, [entry, uiLang, onEnsureUrduTranslation]);

  useEffect(() => {
    if (!entry) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingEdit && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [entry, savingEdit, deleting, onClose]);

  if (!entry) return null;

  const isOwner = Boolean(
    currentUserUid && !entry.isSeeded && entry.authorUid === currentUserUid,
  );
  const isRawUrdu = HAS_URDU_SCRIPT.test(entry.rawText);
  const isTranslatingThis =
    uiLang === 'ur' && !entry.urduTitle && translatingEntryId === entry.id;

  const displayTitle =
    uiLang === 'ur' ? entry.urduTitle || entry.title : entry.title;
  const displaySummary =
    uiLang === 'ur' ? entry.urduSummary || entry.summary : entry.summary;
  const displaySteps =
    uiLang === 'ur' &&
    entry.urduMaterialsOrSteps &&
    entry.urduMaterialsOrSteps.length > 0
      ? entry.urduMaterialsOrSteps
      : entry.materialsOrSteps;

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!entry || !onUpdate) return;
    setSavingEdit(true);
    setActionError(null);
    try {
      const steps = editStepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const latNum = editLatitude.trim() ? Number(editLatitude) : null;
      const lngNum = editLongitude.trim() ? Number(editLongitude) : null;

      await onUpdate(entry.id, {
        title: editTitle,
        mainCategory: editMainCategory,
        subCategory: editSubCategory,
        province: editProvince,
        region: editRegion,
        locationName: editLocationName,
        latitude: latNum !== null && Number.isFinite(latNum) ? latNum : null,
        longitude: lngNum !== null && Number.isFinite(lngNum) ? lngNum : null,
        learnedFrom: editLearnedFrom,
        source: editSource,
        summary: editSummary,
        materialsOrSteps: steps.length > 0 ? steps : entry.materialsOrSteps,
        imageUrl: editImageUrl,
      });
      setIsEditing(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not update this entry.',
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!entry || !onDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await onDelete(entry.id);
      setConfirmDelete(false);
      onClose();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not delete this entry.',
      );
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
      onClick={() => {
        if (!savingEdit && !deleting) onClose();
      }}
    >
      <div
        className="virsa-card rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto text-[var(--virsa-text)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-[var(--virsa-surface)]/95 backdrop-blur-xs px-6 py-4 border-b border-[var(--virsa-border)] flex items-center justify-between gap-4">
          <div className="text-xs font-medium text-[var(--virsa-text-muted)] truncate flex items-center gap-1.5">
            <span className="text-[var(--virsa-accent)]">
              {translateCategory(entry.mainCategory, uiLang)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{translateSubCategory(entry.subCategory, uiLang)}</span>
            <span aria-hidden="true">·</span>
            <span>{translateProvince(entry.province, uiLang)}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={savingEdit || deleting}
            aria-label="Close entry"
            className="p-2 rounded-lg text-[var(--virsa-text-muted)] hover:text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          {actionError && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-[var(--virsa-accent)] break-words">
              {actionError}
            </div>
          )}

          {isTranslatingThis && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-[var(--virsa-surface-alt)] border border-[var(--virsa-border)] text-xs text-[var(--virsa-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] shrink-0" />
              <span>{t.modalTranslatingUrdu}</span>
            </div>
          )}

          {isEditing ? (
            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--virsa-border)] pb-3">
                <h2
                  id="entry-modal-title"
                  className="font-display text-2xl font-semibold"
                >
                  {t.modalEdit}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setActionError(null);
                  }}
                  className="text-xs text-[var(--virsa-text-muted)] underline underline-offset-4 hover:text-[var(--virsa-text)] cursor-pointer"
                >
                  {t.modalCancel}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Category
                  </label>
                  <select
                    value={editMainCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value as MainCategory;
                      setEditMainCategory(nextCat);
                      setEditSubCategory(CATEGORY_SUBCATEGORIES[nextCat][0]);
                    }}
                    className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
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
                    value={editSubCategory}
                    onChange={(e) => setEditSubCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                  >
                    {CATEGORY_SUBCATEGORIES[editMainCategory].map((sub) => (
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
                    value={editProvince}
                    onChange={(e) => setEditProvince(e.target.value as Province)}
                    className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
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
                    required
                    value={editRegion}
                    onChange={(e) => setEditRegion(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                      Pin / Place Name
                    </label>
                    <input
                      type="text"
                      value={editLocationName}
                      onChange={(e) => setEditLocationName(e.target.value)}
                      placeholder="e.g., Shahi Qila, Lahore"
                      className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                      Latitude (optional)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="22"
                      max="39"
                      value={editLatitude}
                      onChange={(e) => setEditLatitude(e.target.value)}
                      placeholder="31.588"
                      className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                      Longitude (optional)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="60"
                      max="79"
                      value={editLongitude}
                      onChange={(e) => setEditLongitude(e.target.value)}
                      placeholder="74.315"
                      className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalLearnedFrom}
                  </label>
                  <input
                    type="text"
                    required
                    value={editLearnedFrom}
                    onChange={(e) => setEditLearnedFrom(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalSource}
                  </label>
                  <input
                    type="text"
                    required
                    value={editSource}
                    onChange={(e) => setEditSource(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Summary
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    className="w-full p-3 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl leading-relaxed"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    Details / Steps (one per line)
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={editStepsText}
                    onChange={(e) => setEditStepsText(e.target.value)}
                    className="w-full p-3 text-sm bg-[var(--virsa-bg)] border border-[var(--virsa-border)] rounded-xl leading-relaxed"
                  />
                </div>

                <div className="sm:col-span-2 pt-1">
                  <ImageAttachmentInput
                    value={editImageUrl}
                    onChange={setEditImageUrl}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--virsa-border)] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-medium border border-[var(--virsa-border)] rounded-xl hover:bg-[var(--virsa-surface-alt)] cursor-pointer"
                >
                  {t.modalCancel}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>...</span>
                    </>
                  ) : (
                    t.modalSaveChanges
                  )}
                </button>
              </div>
            </form>
          ) : (
            <>
              {entry.imageUrl && (
                <figure className="max-w-lg mx-auto">
                  <div className="mehrab-frame-tall border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)]">
                    <img
                      src={entry.imageUrl}
                      alt={displayTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-64 md:h-80 object-cover"
                    />
                  </div>
                  <figcaption className="mt-2 text-center text-xs text-[var(--virsa-text-muted)]">
                    {displayTitle} · {entry.region}
                  </figcaption>
                </figure>
              )}

              <header className="space-y-2.5">
                <h2
                  id="entry-modal-title"
                  className="font-display text-3xl md:text-4xl font-semibold leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {displayTitle}
                </h2>
                <p className="text-base text-[var(--virsa-text-muted)] leading-relaxed max-w-2xl">
                  {displaySummary}
                </p>
              </header>

              {/* Metadata Grid */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-[var(--virsa-border)] text-sm">
                <div className="space-y-1.5">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalProvince} / {t.modalRegion}
                  </dt>
                  <dd className="mt-1 font-medium flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--virsa-accent)] shrink-0" />
                      <span>
                        {translateProvince(entry.province, uiLang)} · {entry.region}
                      </span>
                    </span>
                  </dd>
                  <RegionalLocationStrip
                    province={entry.province}
                    variant="bar"
                    className="max-w-[230px]"
                  />
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalLearnedFrom}
                  </dt>
                  <dd className="mt-1 font-medium">{entry.learnedFrom}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalSource}
                  </dt>
                  <dd className="mt-1 text-[var(--virsa-text-muted)]">
                    {entry.source}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                    {t.modalArchivedBy}
                  </dt>
                  <dd className="mt-1 text-[var(--virsa-text-muted)]">
                    {entry.authorName}
                  </dd>
                </div>
              </dl>

              {/* Materials / Steps */}
              <section className="space-y-3">
                <h3 className="text-xs uppercase tracking-widest text-[var(--virsa-text-muted)] font-semibold">
                  {entry.mainCategory === 'Folk Stories'
                    ? t.modalStoryProgress
                    : t.modalMethod}
                </h3>
                <ol className="space-y-2.5 list-decimal list-inside text-[15px] leading-relaxed max-w-2xl">
                  {displaySteps.map((step, idx) => (
                    <li key={idx} className="ps-1">
                      {step}
                    </li>
                  ))}
                </ol>
              </section>

              {/* Original Record */}
              <section className="space-y-2 pt-2">
                <h3 className="text-xs uppercase tracking-widest text-[var(--virsa-text-muted)] font-semibold">
                  {t.modalOriginal}
                </h3>
                <div
                  dir={isRawUrdu ? 'rtl' : 'ltr'}
                  lang={isRawUrdu ? 'ur' : 'en'}
                  className={`p-4 rounded-xl bg-[var(--virsa-surface-alt)] border border-[var(--virsa-border)] ${
                    isRawUrdu
                      ? 'font-urdu text-lg text-right'
                      : 'text-sm leading-relaxed'
                  }`}
                >
                  {entry.rawText}
                </div>
              </section>

              {/* Checker Notes */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-xl border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)]/70 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                    {entry.safetyStatus === 'caution_flagged' ? (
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
                    {entry.safetyNotes}
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)]/70 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]">
                    <MapPin className="w-4 h-4" />
                    <span>
                      {entry.pakistanPracticeStatus === 'confirmed_pakistani'
                        ? t.modalConfirmedPk
                        : entry.pakistanPracticeStatus === 'cross_regional_shared'
                          ? t.modalSharedPk
                          : t.modalReviewPk}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--virsa-text-muted)] leading-relaxed">
                    {entry.pakistanPracticeNotes}
                  </p>
                </div>
              </section>

              {isOwner && (onUpdate || onDelete) && (
                <div className="pt-4 border-t border-[var(--virsa-border)] flex flex-wrap items-center justify-between gap-3">
                  {onUpdate && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDelete(false);
                        setActionError(null);
                        setEditTitle(entry.title);
                        setEditMainCategory(entry.mainCategory);
                        setEditSubCategory(entry.subCategory);
                        setEditProvince(entry.province);
                        setEditRegion(entry.region);
                        setEditLocationName(entry.locationName ?? '');
                        setEditLatitude(
                          typeof entry.latitude === 'number'
                            ? String(entry.latitude)
                            : '',
                        );
                        setEditLongitude(
                          typeof entry.longitude === 'number'
                            ? String(entry.longitude)
                            : '',
                        );
                        setEditLearnedFrom(entry.learnedFrom);
                        setEditSource(entry.source);
                        setEditSummary(entry.summary);
                        setEditStepsText(entry.materialsOrSteps.join('\n'));
                        setEditImageUrl(entry.imageUrl);
                        setIsEditing(true);
                      }}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-[var(--virsa-border)] rounded-xl hover:bg-[var(--virsa-surface-alt)] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{t.modalEdit}</span>
                    </button>
                  )}

                  {onDelete && (
                    <div className="flex items-center gap-2 ms-auto">
                      {confirmDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            disabled={deleting}
                            className="px-3 py-1.5 text-xs font-medium border border-[var(--virsa-border)] rounded-xl hover:bg-[var(--virsa-surface-alt)] cursor-pointer"
                          >
                            {t.modalCancel}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleConfirmDelete()}
                            disabled={deleting}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--virsa-accent)] text-white rounded-xl hover:bg-[var(--virsa-accent-hover)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {deleting ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              t.modalConfirmDelete
                            )}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[var(--virsa-accent)] border border-[var(--virsa-accent)]/40 rounded-xl hover:bg-[var(--virsa-accent)]/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t.modalDelete}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
