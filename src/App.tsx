import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  deleteHeritageEntryFromFirestore,
  seedMissingEntriesToFirestore,
  subscribePublicEntries,
} from './lib/heritageService';
import { SEED_HERITAGE_ENTRIES } from './data/seedEntries';
import type { HeritageEntry } from './types';
import { Header, type ActiveSection } from './components/Header';
import { ArchiveBrowser } from './components/ArchiveBrowser';
import { AskArchive } from './components/AskArchive';
import { SubmitWorkflow } from './components/SubmitWorkflow';
import { EntryDetailModal } from './components/EntryDetailModal';

const HERO_IMAGE_PATH = '/src/assets/images/virsa_hero_archive_1796404987695.jpg';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [entries, setEntries] = useState<HeritageEntry[]>(SEED_HERITAGE_ENTRIES);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<ActiveSection>('browse');
  const [selectedEntry, setSelectedEntry] = useState<HeritageEntry | null>(null);

  const browseRef = useRef<HTMLDivElement>(null);
  const askRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const aboutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void testFirestoreConnection();

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.emailVerified) {
        void seedMissingEntriesToFirestore(currentUser).catch((err) => {
          console.error('Seed check error:', err);
        });
      }
    });

    const unsubEntries = subscribePublicEntries(
      (list) => {
        setEntries(list);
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

  function handleNavigate(section: ActiveSection) {
    setActiveSection(section);
    const targetMap: Record<ActiveSection, React.RefObject<HTMLDivElement | null>> = {
      browse: browseRef,
      ask: askRef,
      submit: submitRef,
      about: aboutRef,
    };
    targetMap[section]?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleSignIn(): Promise<User | null> {
    setAuthLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser.emailVerified) {
        await seedMissingEntriesToFirestore(signedInUser);
      }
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

  function handleSelectById(id: string) {
    const match = entries.find((e) => e.id === id);
    if (match) setSelectedEntry(match);
  }

  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#1C1917] flex flex-col">
      <Header
        activeSection={activeSection}
        onNavigate={handleNavigate}
        user={user}
        authLoading={authLoading}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1">
        {/* Institutional Hero */}
        <section className="border-b border-stone-300 bg-[#EFEAE0]/50">
          <div className="max-w-7xl mx-auto px-6 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs uppercase tracking-widest text-stone-500">
                Pakistani Cultural Heritage Archive · ورثہ
              </p>

              <h1
                className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#1C1917] leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Living Memory, Recorded Before It Fades
              </h1>

              <p className="font-editorial text-base md:text-lg text-stone-700 leading-relaxed max-w-xl">
                Virsa preserves everyday Pakistani knowledge—heirloom recipes, household remedies, artisan crafts, dryland farming techniques, and regional folk stories—submitted in Urdu or English and verified before archiving.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => handleNavigate('submit')}
                  className="px-5 py-3 text-sm font-medium bg-[#1C1917] text-[#F7F4EE] rounded-md hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Submit a Tradition
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('ask')}
                  className="px-5 py-3 text-sm font-medium text-[#1C1917] border border-stone-400 rounded-md hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Ask the Archive
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <figure className="h-full min-h-[280px] lg:min-h-[380px] rounded-lg overflow-hidden border border-stone-300 bg-[#EFEAE0]">
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Multani blue pottery, Ajrak woodblocks, spices, and Urdu manuscripts on an archival table"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </figure>
            </div>
          </div>

          {/* Clean Operational Summary Ribbon */}
          <div className="border-t border-stone-300 bg-[#F7F4EE]">
            <div className="max-w-7xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-600">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-[#1C1917] tabular-nums">
                  {entries.length} Preserved Records
                </span>
                <span aria-hidden="true">·</span>
                <span>5 Disciplines (Recipes, Remedies, Crafts, Farming, Folk Stories)</span>
                <span aria-hidden="true">·</span>
                <span>Urdu & English Submissions</span>
              </div>
              <span>
                Two-stage AI Collector & Checker review prior to Firestore archival
              </span>
            </div>
          </div>
        </section>

        {firestoreError && (
          <div className="max-w-7xl mx-auto px-6 pt-6">
            <div className="p-4 rounded-md bg-amber-50 border border-amber-300 text-xs text-amber-900">
              {firestoreError}
            </div>
          </div>
        )}

        {/* Main Content Sections */}
        <div className="max-w-7xl mx-auto px-6 py-12 md:py-16 space-y-20">
          <div ref={browseRef} className="scroll-mt-24">
            <ArchiveBrowser
              entries={entries}
              loading={entriesLoading}
              onSelectEntry={(entry) => setSelectedEntry(entry)}
              onGoToSubmit={() => handleNavigate('submit')}
            />
          </div>

          <div ref={askRef} className="scroll-mt-24">
            <AskArchive
              entries={entries}
              onSelectEntryById={handleSelectById}
            />
          </div>

          <div ref={submitRef} className="scroll-mt-24">
            <SubmitWorkflow
              user={user}
              onSignIn={handleSignIn}
              onSaved={(newId) => {
                handleNavigate('browse');
                const found = entries.find((e) => e.id === newId);
                if (found) setSelectedEntry(found);
              }}
            />
          </div>

          <section
            ref={aboutRef}
            aria-labelledby="about-heading"
            className="scroll-mt-24 border-t border-stone-300 pt-12 grid grid-cols-1 md:grid-cols-3 gap-8"
          >
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-widest text-stone-500">
                01. Collector Agent
              </p>
              <h3
                id="about-heading"
                className="font-display text-2xl font-semibold text-[#1C1917]"
              >
                Bilingual Structuring
              </h3>
              <p className="font-editorial text-sm text-stone-700 leading-relaxed">
                Transforms stories written in Urdu or English—or pasted from social media with source credit—into consistent museum fields and asks one targeted follow-up question when a key detail is missing.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-widest text-stone-500">
                02. Checker Agent
              </p>
              <h3 className="font-display text-2xl font-semibold text-[#1C1917]">
                Safety & Regional Audit
              </h3>
              <p className="font-editorial text-sm text-stone-700 leading-relaxed">
                Flags unverified or hazardous health claims on traditional remedies and confirms where each practice lives across Pakistan’s provinces before committing to Firestore.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-widest text-stone-500">
                03. Grounded Reference
              </p>
              <h3 className="font-display text-2xl font-semibold text-[#1C1917]">
                Citation-Only Archive Q&A
              </h3>
              <p className="font-editorial text-sm text-stone-700 leading-relaxed">
                Answers reader questions exclusively from saved Virsa records, preserving provenance back to the elders, artisans, and families who shared them.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-stone-300 bg-[#EFEAE0]/60">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-600">
          <span>Virsa — Pakistani Cultural Heritage Archive</span>
          <span>Preserving Recipes, Remedies, Crafts, Farming Methods & Folk Stories</span>
        </div>
      </footer>

      <EntryDetailModal
        entry={selectedEntry}
        currentUserUid={user?.uid}
        onClose={() => setSelectedEntry(null)}
        onDelete={deleteHeritageEntryFromFirestore}
      />
    </div>
  );
}
