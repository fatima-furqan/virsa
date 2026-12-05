import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { LogIn, LogOut, Map as MapIcon } from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  cacheUrduTranslationInFirestore,
  deleteHeritageEntryFromFirestore,
  seedMissingEntriesToFirestore,
  subscribePublicEntries,
  updateHeritageEntryInFirestore,
} from './lib/heritageService';
import { SEED_HERITAGE_ENTRIES } from './data/seedEntries';
import { UI_TEXT } from './data/i18n';
import type {
  HeritageEntry,
  MainCategory,
  Province,
  ThemeMode,
  UiLang,
} from './types';
import { Header, type ActiveView } from './components/Header';
import { ArchiveBrowser } from './components/ArchiveBrowser';
import { AskArchive } from './components/AskArchive';
import { SubmitWorkflow } from './components/SubmitWorkflow';
import { MapView } from './components/MapView';
import { EntryDetailModal } from './components/EntryDetailModal';

const HERO_IMAGE_PATH = '/assets/photos/hero_wazir_khan.jpg';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem('virsa-theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function getInitialLang(): UiLang {
  if (typeof window === 'undefined') return 'en';
  const stored = window.localStorage.getItem('virsa-lang');
  return stored === 'ur' ? 'ur' : 'en';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [uiLang, setUiLang] = useState<UiLang>(getInitialLang);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [entries, setEntries] = useState<HeritageEntry[]>(SEED_HERITAGE_ENTRIES);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('browse');
  const [selectedMainCategory, setSelectedMainCategory] = useState<'All' | MainCategory>('All');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('All');
  const [selectedProvince, setSelectedProvince] = useState<'All' | Province>('All');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [translatingEntryId, setTranslatingEntryId] = useState<string | null>(null);

  const attemptedUrduIdsRef = useRef<Set<string>>(new Set());
  const translationInFlightRef = useRef(false);

  const t = UI_TEXT[uiLang];

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) ?? null,
    [entries, selectedEntryId],
  );

  // Sync dark/light class & persist choice
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('virsa-theme', theme);
  }, [theme]);

  // Sync RTL/Urdu lang & persist choice
  useEffect(() => {
    const root = document.documentElement;
    root.dir = uiLang === 'ur' ? 'rtl' : 'ltr';
    root.lang = uiLang === 'ur' ? 'ur' : 'en';
    window.localStorage.setItem('virsa-lang', uiLang);
  }, [uiLang]);

  useEffect(() => {
    void testFirestoreConnection();

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        void seedMissingEntriesToFirestore(currentUser).catch((err) => {
          console.error('Seed check error:', err);
        });
      }
    });

    const unsubEntries = subscribePublicEntries(
      (list) => {
        setEntries((prev) => {
          // Preserve in-memory Urdu translations if Firestore snapshot arrived prior to cache completion
          const prevMap = new Map(prev.map((item) => [item.id, item]));
          return list.map((item) => {
            const existing = prevMap.get(item.id);
            if (!item.urduTitle && existing?.urduTitle) {
              return {
                ...item,
                urduTitle: existing.urduTitle,
                urduSummary: existing.urduSummary,
                urduMaterialsOrSteps: existing.urduMaterialsOrSteps,
              };
            }
            return item;
          });
        });
        setEntriesLoading(false);
        setFirestoreError(null);
      },
      (err) => {
        setEntriesLoading(false);
        setFirestoreError(
          err.message.includes('permission')
            ? 'Firestore permission error while loading archive entries.'
            : 'Unable to sync live Firestore archive right now.',
        );
      },
    );

    return () => {
      unsubAuth();
      unsubEntries();
    };
  }, []);

  const ensureUrduTranslation = useCallback(async (entry: HeritageEntry) => {
    if (
      entry.urduTitle ||
      attemptedUrduIdsRef.current.has(entry.id) ||
      translationInFlightRef.current
    ) {
      return;
    }

    attemptedUrduIdsRef.current.add(entry.id);
    translationInFlightRef.current = true;
    setTranslatingEntryId(entry.id);

    try {
      const response = await fetch('/api/translate-urdu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: entry.title,
          summary: entry.summary,
          materialsOrSteps: entry.materialsOrSteps,
        }),
      });
      if (!response.ok) {
        return;
      }
      const data = await response.json();
      const urduTitle = String(data.urduTitle ?? '').trim();
      const urduSummary = String(data.urduSummary ?? '').trim();
      const urduMaterialsOrSteps = Array.isArray(data.urduMaterialsOrSteps)
        ? data.urduMaterialsOrSteps.map((s: unknown) => String(s))
        : [];

      if (!urduTitle) return;

      setEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? { ...item, urduTitle, urduSummary, urduMaterialsOrSteps }
            : item,
        ),
      );

      if (auth.currentUser) {
        await cacheUrduTranslationInFirestore(entry, {
          urduTitle,
          urduSummary,
          urduMaterialsOrSteps,
        });
      }
    } catch {
      // Quiet fallback to original entry text
    } finally {
      translationInFlightRef.current = false;
      setTranslatingEntryId(null);
    }
  }, []);

  // In Urdu mode, sequentially translate any uncached entries one at a time
  useEffect(() => {
    if (uiLang !== 'ur' || translationInFlightRef.current) return;
    const nextUncached = entries.find(
      (e) => !e.urduTitle && !attemptedUrduIdsRef.current.has(e.id),
    );
    if (nextUncached) {
      void ensureUrduTranslation(nextUncached);
    }
  }, [uiLang, entries, ensureUrduTranslation]);

  async function handleSignIn(): Promise<User | null> {
    setAuthLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      await seedMissingEntriesToFirestore(signedInUser);
      return signedInUser;
    } catch (err) {
      console.error('Sign in failed:', err);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    setAuthLoading(true);
    try {
      await signOutUser();
    } finally {
      setAuthLoading(false);
    }
  }

  function handleSelectCategory(main: 'All' | MainCategory, sub = 'All') {
    setSelectedMainCategory(main);
    setSelectedSubCategory(sub);
  }

  function handleNavigateView(view: ActiveView) {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-[var(--virsa-bg)] text-[var(--virsa-text)] flex flex-col transition-colors">
      <Header
        activeView={activeView}
        selectedMainCategory={selectedMainCategory}
        selectedSubCategory={selectedSubCategory}
        uiLang={uiLang}
        theme={theme}
        onNavigateView={handleNavigateView}
        onSelectCategory={handleSelectCategory}
        onToggleUrdu={() => setUiLang((prev) => (prev === 'en' ? 'ur' : 'en'))}
        onToggleTheme={() =>
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
        }
      />

      <main className="flex-1">
        {firestoreError && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
            <div className="p-3.5 rounded-xl bg-[var(--virsa-highlight)]/15 border border-[var(--virsa-highlight)]/40 text-xs text-[var(--virsa-text)]">
              {firestoreError}
            </div>
          </div>
        )}

        {activeView === 'browse' && (
          <>
            {/* Minimal Warm Pakistani Heritage Hero */}
            <section className="border-b border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)]/45">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                <div className="lg:col-span-6 space-y-5">
                  <h1
                    className="font-display text-4xl sm:text-5xl font-semibold text-[var(--virsa-text)] leading-[1.12]"
                    style={{ textWrap: 'balance' }}
                  >
                    {t.heroTitle}
                  </h1>

                  <p className="text-base md:text-lg text-[var(--virsa-text-muted)] leading-relaxed max-w-xl">
                    {t.heroSubtitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-3.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleNavigateView('submit')}
                      className="px-6 py-3 text-sm font-medium bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] rounded-xl hover:bg-[var(--virsa-primary-hover)] transition-colors cursor-pointer"
                    >
                      {t.heroCtaSubmit}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigateView('map')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium border border-[var(--virsa-border)] bg-[var(--virsa-surface)] text-[var(--virsa-text)] rounded-xl hover:bg-[var(--virsa-surface-alt)] transition-colors cursor-pointer"
                    >
                      <MapIcon className="w-4 h-4 text-[var(--virsa-accent)]" />
                      <span>{t.heroCtaMap}</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 flex justify-center">
                  <div className="mehrab-frame-tall w-full max-w-lg aspect-[4/3] border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)] shadow-lg">
                    <img
                      src={HERO_IMAGE_PATH}
                      alt={t.brandName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Quiet Contributor Account Utility Bar */}
              <div className="border-t border-[var(--virsa-border)] bg-[var(--virsa-bg)]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--virsa-text-muted)]">
                  <span>{t.showingCount(entries.length, entries.length)}</span>
                  <div>
                    {user ? (
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        disabled={authLoading}
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--virsa-text)] hover:text-[var(--virsa-accent)] cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>
                          {t.signOut} ({(user.displayName || 'Contributor').split(' ')[0]})
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSignIn()}
                        disabled={authLoading}
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] hover:underline underline-offset-4 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{authLoading ? t.connecting : t.signIn}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-16">
              <ArchiveBrowser
                entries={entries}
                loading={entriesLoading}
                uiLang={uiLang}
                selectedMainCategory={selectedMainCategory}
                selectedSubCategory={selectedSubCategory}
                selectedProvince={selectedProvince}
                onChangeMainCategory={(main) => {
                  setSelectedMainCategory(main);
                  setSelectedSubCategory('All');
                }}
                onChangeSubCategory={setSelectedSubCategory}
                onChangeProvince={setSelectedProvince}
                currentUserUid={user?.uid}
                onSelectEntry={(entry) => setSelectedEntryId(entry.id)}
                onGoToSubmit={() => handleNavigateView('submit')}
              />

              <AskArchive
                entries={entries}
                uiLang={uiLang}
                onSelectEntryById={(id) => setSelectedEntryId(id)}
              />
            </div>
          </>
        )}

        {activeView === 'submit' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-12 space-y-6">
            {!user && (
              <div className="virsa-card rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[var(--virsa-text-muted)]">
                  {t.signInToSaveHint}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] font-medium cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{authLoading ? t.connecting : t.signIn}</span>
                </button>
              </div>
            )}

            <SubmitWorkflow
              user={user}
              uiLang={uiLang}
              onSignIn={handleSignIn}
              onSaved={() => {
                // Keep user on submit confirmation or let them browse cleanly
              }}
            />
          </div>
        )}

        {activeView === 'map' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-12">
            <MapView
              entries={entries}
              uiLang={uiLang}
              onSelectEntry={(entry) => setSelectedEntryId(entry.id)}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)]/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--virsa-text-muted)]">
          <span className="font-medium text-[var(--virsa-text)]">
            {t.footerText}
          </span>
          <span>{t.slogan}</span>
        </div>
      </footer>

      <EntryDetailModal
        entry={selectedEntry}
        uiLang={uiLang}
        translatingEntryId={translatingEntryId}
        currentUserUid={user?.uid}
        onClose={() => setSelectedEntryId(null)}
        onEnsureUrduTranslation={(entry) => void ensureUrduTranslation(entry)}
        onUpdate={updateHeritageEntryInFirestore}
        onDelete={async (entryId) => {
          await deleteHeritageEntryFromFirestore(entryId);
          setSelectedEntryId(null);
        }}
      />
    </div>
  );
}
