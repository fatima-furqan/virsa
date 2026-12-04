import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { SEED_HERITAGE_ENTRIES } from '../data/seedEntries';
import type {
  CheckerVerification,
  CollectorDraft,
  HeritageEntry,
} from '../types';

const COLLECTION_NAME = 'heritage_entries';

function clampStr(value: string, maxLen: number, fallback = ''): string {
  const trimmed = (value || fallback).trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function normalizeSteps(items: string[]): string[] {
  const cleaned = items
    .map((item) => clampStr(item, 500))
    .filter((item) => item.length > 0)
    .slice(0, 20);
  return cleaned.length > 0 ? cleaned : ['Traditional oral method recorded in archive.'];
}

function mapDocToEntry(id: string, data: Record<string, unknown>): HeritageEntry {
  const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id,
    title: String(data.title ?? 'Untitled Heritage Entry'),
    category: (data.category as HeritageEntry['category']) ?? 'Folk Story',
    region: String(data.region ?? 'Pakistan'),
    materialsOrSteps: Array.isArray(data.materialsOrSteps)
      ? data.materialsOrSteps.map((s) => String(s))
      : [],
    learnedFrom: String(data.learnedFrom ?? 'Community elder'),
    source: String(data.source ?? 'Oral submission'),
    rawText: String(data.rawText ?? ''),
    language: (data.language as HeritageEntry['language']) ?? 'English',
    summary: String(data.summary ?? ''),
    safetyStatus: (data.safetyStatus as HeritageEntry['safetyStatus']) ?? 'verified_safe',
    safetyNotes: String(data.safetyNotes ?? ''),
    pakistanPracticeStatus:
      (data.pakistanPracticeStatus as HeritageEntry['pakistanPracticeStatus']) ??
      'confirmed_pakistani',
    pakistanPracticeNotes: String(data.pakistanPracticeNotes ?? ''),
    imageUrl: String(data.imageUrl ?? ''),
    visibility: 'public',
    isSeeded: Boolean(data.isSeeded),
    authorUid: String(data.authorUid ?? 'seed_archivist'),
    authorName: String(data.authorName ?? 'Virsa Contributor'),
    createdAtMs:
      createdAt && typeof createdAt.toMillis === 'function'
        ? createdAt.toMillis()
        : Date.now(),
  };
}

const VALID_CATEGORIES = new Set([
  'Recipe',
  'Remedy',
  'Craft',
  'Farming Method',
  'Folk Story',
]);
const VALID_LANGUAGES = new Set(['English', 'Urdu', 'Bilingual']);
const VALID_SAFETY = new Set(['verified_safe', 'caution_flagged']);
const VALID_PAKISTAN_STATUS = new Set([
  'confirmed_pakistani',
  'cross_regional_shared',
  'needs_review',
]);

let seedingPromise: Promise<number> | null = null;

export function subscribePublicEntries(
  onEntries: (entries: HeritageEntry[], hasRemoteData: boolean) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const colRef = collection(db, COLLECTION_NAME);

  return onSnapshot(
    colRef,
    (snapshot) => {
      const remoteEntries = snapshot.docs.map((d) =>
        mapDocToEntry(d.id, d.data() as Record<string, unknown>),
      );
      const byId = new Map<string, HeritageEntry>();

      // Ensure all 8 canonical entries are visible even before initial user sign-in seeds Firestore
      for (const seed of SEED_HERITAGE_ENTRIES) {
        byId.set(seed.id, seed);
      }
      for (const entry of remoteEntries) {
        byId.set(entry.id, entry);
      }

      const merged = Array.from(byId.values()).sort(
        (a, b) => b.createdAtMs - a.createdAtMs,
      );
      onEntries(merged, remoteEntries.length > 0);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function seedMissingEntriesToFirestore(user: User): Promise<number> {
  if (seedingPromise) {
    return seedingPromise;
  }

  seedingPromise = (async () => {
    let existingIds = new Set<string>();
    try {
      const snap = await getDocs(collection(db, COLLECTION_NAME));
      existingIds = new Set(snap.docs.map((d) => d.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    }

    let seededCount = 0;
    for (const seed of SEED_HERITAGE_ENTRIES) {
      if (existingIds.has(seed.id)) continue;
      const docPath = `${COLLECTION_NAME}/${seed.id}`;
      try {
        await setDoc(doc(db, COLLECTION_NAME, seed.id), {
          title: clampStr(seed.title, 160, 'Untitled Heritage Entry'),
          category: seed.category,
          region: clampStr(seed.region, 100, 'Pakistan'),
          materialsOrSteps: normalizeSteps(seed.materialsOrSteps),
          learnedFrom: clampStr(seed.learnedFrom, 160, 'Community elder'),
          source: clampStr(seed.source, 240, 'Virsa Archive'),
          rawText: clampStr(seed.rawText, 4000, seed.summary),
          language: seed.language,
          summary: clampStr(seed.summary, 600, seed.title),
          safetyStatus: seed.safetyStatus,
          safetyNotes: clampStr(seed.safetyNotes, 800),
          pakistanPracticeStatus: seed.pakistanPracticeStatus,
          pakistanPracticeNotes: clampStr(seed.pakistanPracticeNotes, 800),
          imageUrl: clampStr(seed.imageUrl, 300),
          visibility: 'public',
          isSeeded: true,
          authorUid: user.uid,
          authorName: clampStr(seed.authorName, 120, 'Virsa Editorial Desk'),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededCount += 1;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, docPath);
      }
    }
    return seededCount;
  })();

  try {
    return await seedingPromise;
  } finally {
    seedingPromise = null;
  }
}

export async function saveHeritageEntryToFirestore(
  user: User,
  draft: CollectorDraft,
  verification: CheckerVerification,
  rawText: string,
): Promise<string> {
  const entryId = `entry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${COLLECTION_NAME}/${entryId}`;

  const category = VALID_CATEGORIES.has(draft.category)
    ? draft.category
    : 'Folk Story';
  const language = VALID_LANGUAGES.has(draft.language)
    ? draft.language
    : 'English';
  const safetyStatus = VALID_SAFETY.has(verification.safetyStatus)
    ? verification.safetyStatus
    : 'verified_safe';
  const pakistanPracticeStatus = VALID_PAKISTAN_STATUS.has(
    verification.pakistanPracticeStatus,
  )
    ? verification.pakistanPracticeStatus
    : 'confirmed_pakistani';

  try {
    await setDoc(doc(db, COLLECTION_NAME, entryId), {
      title: clampStr(draft.title, 160, 'Untitled Tradition'),
      category,
      region: clampStr(draft.region, 100, 'Pakistan'),
      materialsOrSteps: normalizeSteps(draft.materialsOrSteps),
      learnedFrom: clampStr(draft.learnedFrom, 160, 'Community elder'),
      source: clampStr(draft.source, 240, 'Oral submission'),
      rawText: clampStr(rawText, 4000, draft.summary || draft.title),
      language,
      summary: clampStr(draft.summary, 600, draft.title || 'Cultural heritage entry'),
      safetyStatus,
      safetyNotes: clampStr(verification.safetyNotes, 800),
      pakistanPracticeStatus,
      pakistanPracticeNotes: clampStr(verification.pakistanPracticeNotes, 800),
      imageUrl: '',
      visibility: 'public',
      isSeeded: false,
      authorUid: user.uid,
      authorName: clampStr(user.displayName || 'Virsa Contributor', 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteHeritageEntryFromFirestore(entryId: string): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${entryId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
