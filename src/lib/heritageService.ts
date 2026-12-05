import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { SEED_HERITAGE_ENTRIES } from '../data/seedEntries';
import {
  CATEGORY_SUBCATEGORIES,
  MAIN_CATEGORIES,
  PROVINCES,
  inferProvinceFromRegion,
  migrateLegacyCategory,
} from '../data/categories';
import type {
  CheckerVerification,
  CollectorDraft,
  HeritageEntry,
  MainCategory,
  Province,
} from '../types';

const COLLECTION_NAME = 'heritage_entries';

function clampStr(value: string, maxLen: number, fallback = ''): string {
  const trimmed = (value || fallback).trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function normalizeSteps(items: string[], maxItemLen = 500): string[] {
  const cleaned = items
    .map((item) => clampStr(item, maxItemLen))
    .filter((item) => item.length > 0)
    .slice(0, 20);
  return cleaned.length > 0 ? cleaned : ['Traditional oral method recorded in archive.'];
}

function isLegacySeedImagePath(url: unknown): boolean {
  if (typeof url !== 'string') return true;
  const trimmed = url.trim();
  return (
    trimmed === '' ||
    trimmed.startsWith('/src/assets/images/virsa_') ||
    trimmed.startsWith('/assets/plates/')
  );
}

function normalizeMainCategory(
  rawMain: unknown,
  rawCategory: unknown,
  title: string,
  summary: string,
  subCat: unknown,
): { mainCategory: MainCategory; subCategory: string } {
  const mc = typeof rawMain === 'string' ? rawMain.trim() : '';
  const sc = typeof subCat === 'string' ? subCat.trim() : '';
  if ((MAIN_CATEGORIES as string[]).includes(mc)) {
    const typedMc = mc as MainCategory;
    const allowedSubs = CATEGORY_SUBCATEGORIES[typedMc];
    return {
      mainCategory: typedMc,
      subCategory: allowedSubs.includes(sc) ? sc : sc || allowedSubs[0],
    };
  }
  return migrateLegacyCategory(
    mc,
    typeof rawCategory === 'string' ? rawCategory : '',
    title,
    summary,
    sc,
  );
}

function normalizeProvince(rawProvince: unknown, region: string): Province {
  const p = typeof rawProvince === 'string' ? rawProvince.trim() : '';
  if (p === 'Pakistan' || (PROVINCES as string[]).includes(p)) {
    return p as Province;
  }
  return inferProvinceFromRegion(region, p);
}

function validCoords(
  lat: unknown,
  lng: unknown,
): { latitude?: number; longitude?: number } {
  const latNum = typeof lat === 'number' ? lat : typeof lat === 'string' && lat.trim() ? Number(lat) : NaN;
  const lngNum = typeof lng === 'number' ? lng : typeof lng === 'string' && lng.trim() ? Number(lng) : NaN;
  if (
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= 22.0 &&
    latNum <= 39.0 &&
    lngNum >= 60.0 &&
    lngNum <= 79.0
  ) {
    return {
      latitude: Number(latNum.toFixed(5)),
      longitude: Number(lngNum.toFixed(5)),
    };
  }
  return {};
}

function mapDocToEntry(id: string, data: Record<string, unknown>): HeritageEntry {
  const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
  const title = String(data.title ?? 'Untitled Heritage Entry');
  const summary = String(data.summary ?? '');
  const region = String(data.region ?? 'Pakistan');
  const { mainCategory, subCategory } = normalizeMainCategory(
    data.mainCategory,
    data.category,
    title,
    summary,
    data.subCategory,
  );
  const province = normalizeProvince(data.province, region);
  const coords = validCoords(data.latitude, data.longitude);

  return {
    id,
    title,
    mainCategory,
    subCategory,
    category: typeof data.category === 'string' ? data.category : mainCategory,
    province,
    region,
    locationName: typeof data.locationName === 'string' ? data.locationName : undefined,
    latitude: coords.latitude ?? null,
    longitude: coords.longitude ?? null,
    materialsOrSteps: Array.isArray(data.materialsOrSteps)
      ? data.materialsOrSteps.map((s) => String(s))
      : [],
    learnedFrom: String(data.learnedFrom ?? 'Community elder'),
    source: String(data.source ?? 'Oral submission'),
    rawText: String(data.rawText ?? ''),
    language: (data.language as HeritageEntry['language']) ?? 'English',
    summary,
    urduTitle: typeof data.urduTitle === 'string' && data.urduTitle.trim() ? data.urduTitle : undefined,
    urduSummary:
      typeof data.urduSummary === 'string' && data.urduSummary.trim()
        ? data.urduSummary
        : undefined,
    urduMaterialsOrSteps: Array.isArray(data.urduMaterialsOrSteps)
      ? data.urduMaterialsOrSteps.map((s) => String(s)).filter(Boolean)
      : undefined,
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

      // Seed records remain visible immediately and merge cleanly with Firestore overrides
      for (const seed of SEED_HERITAGE_ENTRIES) {
        byId.set(seed.id, seed);
      }
      for (const entry of remoteEntries) {
        const fallbackSeed = byId.get(entry.id);
        if (fallbackSeed && entry.isSeeded) {
          // Preserve seeded real photo, coords, and Urdu translations if older remote seed doc lacks them or used legacy paths
          byId.set(entry.id, {
            ...entry,
            imageUrl: isLegacySeedImagePath(entry.imageUrl)
              ? fallbackSeed.imageUrl
              : entry.imageUrl,
            locationName: entry.locationName || fallbackSeed.locationName,
            latitude: entry.latitude ?? fallbackSeed.latitude,
            longitude: entry.longitude ?? fallbackSeed.longitude,
            urduTitle: entry.urduTitle || fallbackSeed.urduTitle,
            urduSummary: entry.urduSummary || fallbackSeed.urduSummary,
            urduMaterialsOrSteps:
              entry.urduMaterialsOrSteps && entry.urduMaterialsOrSteps.length > 0
                ? entry.urduMaterialsOrSteps
                : fallbackSeed.urduMaterialsOrSteps,
          });
        } else {
          byId.set(entry.id, entry);
        }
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
    let existingDocs = new Map<string, Record<string, unknown>>();
    try {
      const snap = await getDocs(collection(db, COLLECTION_NAME));
      existingDocs = new Map(
        snap.docs.map((d) => [d.id, d.data() as Record<string, unknown>]),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
    }

    let seededCount = 0;
    for (const seed of SEED_HERITAGE_ENTRIES) {
      const existingData = existingDocs.get(seed.id);
      if (existingData) {
        // Backfill missing schema fields and/or replace legacy AI/SVG image paths on author's existing seeded docs
        const needsSchemaMigration = !('mainCategory' in existingData);
        const needsImageBackfill =
          isLegacySeedImagePath(existingData.imageUrl) &&
          Boolean(seed.imageUrl);

        if (
          existingData.authorUid === user.uid &&
          (needsSchemaMigration || needsImageBackfill)
        ) {
          try {
            const coords = validCoords(seed.latitude, seed.longitude);
            const patch: Record<string, unknown> = {
              updatedAt: serverTimestamp(),
            };
            if (needsSchemaMigration) {
              patch.mainCategory = seed.mainCategory;
              patch.subCategory = clampStr(seed.subCategory, 80);
              patch.province = seed.province;
              if (seed.locationName) {
                patch.locationName = clampStr(seed.locationName, 160);
              }
              Object.assign(patch, coords);
              if (seed.urduTitle) {
                patch.urduTitle = clampStr(seed.urduTitle, 240);
                patch.urduSummary = clampStr(seed.urduSummary ?? '', 1000);
                patch.urduMaterialsOrSteps = normalizeSteps(
                  seed.urduMaterialsOrSteps ?? [],
                  800,
                );
              }
            }
            if (needsImageBackfill) {
              patch.imageUrl = clampStr(seed.imageUrl, 250000);
            }
            await updateDoc(doc(db, COLLECTION_NAME, seed.id), patch);
          } catch {
            // Non-blocking backfill best-effort
          }
        }
        continue;
      }

      const docPath = `${COLLECTION_NAME}/${seed.id}`;
      try {
        const coords = validCoords(seed.latitude, seed.longitude);
        await setDoc(doc(db, COLLECTION_NAME, seed.id), {
          title: clampStr(seed.title, 160, 'Untitled Heritage Entry'),
          mainCategory: seed.mainCategory,
          subCategory: clampStr(seed.subCategory, 80),
          category: clampStr(seed.category ?? seed.mainCategory, 60),
          province: seed.province,
          region: clampStr(seed.region, 100, 'Pakistan'),
          ...(seed.locationName
            ? { locationName: clampStr(seed.locationName, 160) }
            : {}),
          ...coords,
          materialsOrSteps: normalizeSteps(seed.materialsOrSteps),
          learnedFrom: clampStr(seed.learnedFrom, 160, 'Community elder'),
          source: clampStr(seed.source, 240, 'Virsa Archive'),
          rawText: clampStr(seed.rawText, 4000, seed.summary),
          language: seed.language,
          summary: clampStr(seed.summary, 600, seed.title),
          ...(seed.urduTitle
            ? {
                urduTitle: clampStr(seed.urduTitle, 240),
                urduSummary: clampStr(seed.urduSummary ?? '', 1000),
                urduMaterialsOrSteps: normalizeSteps(
                  seed.urduMaterialsOrSteps ?? [],
                  800,
                ),
              }
            : {}),
          safetyStatus: seed.safetyStatus,
          safetyNotes: clampStr(seed.safetyNotes, 800),
          pakistanPracticeStatus: seed.pakistanPracticeStatus,
          pakistanPracticeNotes: clampStr(seed.pakistanPracticeNotes, 800),
          imageUrl: clampStr(seed.imageUrl, 250000),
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
  imageUrl = '',
): Promise<string> {
  const entryId = `entry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${COLLECTION_NAME}/${entryId}`;

  const { mainCategory, subCategory } = normalizeMainCategory(
    draft.mainCategory,
    undefined,
    draft.title,
    draft.summary,
    draft.subCategory,
  );
  const province = normalizeProvince(draft.province, draft.region);
  const coords = validCoords(draft.latitude, draft.longitude);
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
      mainCategory,
      subCategory: clampStr(subCategory, 80),
      category: clampStr(mainCategory, 60),
      province,
      region: clampStr(draft.region, 100, 'Pakistan'),
      ...(draft.locationName && draft.locationName.trim()
        ? { locationName: clampStr(draft.locationName, 160) }
        : {}),
      ...coords,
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
      imageUrl: clampStr(imageUrl, 250000),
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

export interface EditableHeritageFields {
  title: string;
  mainCategory: MainCategory;
  subCategory: string;
  province: Province;
  region: string;
  locationName?: string;
  latitude?: number | null;
  longitude?: number | null;
  materialsOrSteps: string[];
  learnedFrom: string;
  source: string;
  summary: string;
  imageUrl: string;
}

export async function updateHeritageEntryInFirestore(
  entryId: string,
  updates: EditableHeritageFields,
): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${entryId}`;
  const { mainCategory, subCategory } = normalizeMainCategory(
    updates.mainCategory,
    undefined,
    updates.title,
    updates.summary,
    updates.subCategory,
  );
  const province = normalizeProvince(updates.province, updates.region);
  const coords = validCoords(updates.latitude, updates.longitude);

  try {
    await updateDoc(doc(db, COLLECTION_NAME, entryId), {
      title: clampStr(updates.title, 160, 'Untitled Tradition'),
      mainCategory,
      subCategory: clampStr(subCategory, 80),
      category: clampStr(mainCategory, 60),
      province,
      region: clampStr(updates.region, 100, 'Pakistan'),
      ...(updates.locationName !== undefined
        ? { locationName: clampStr(updates.locationName, 160) }
        : {}),
      ...coords,
      materialsOrSteps: normalizeSteps(updates.materialsOrSteps),
      learnedFrom: clampStr(updates.learnedFrom, 160, 'Community elder'),
      source: clampStr(updates.source, 240, 'Oral submission'),
      summary: clampStr(updates.summary, 600, updates.title || 'Cultural heritage entry'),
      imageUrl: clampStr(updates.imageUrl, 250000),
      // Reset cached Urdu translation on edit so Urdu mode re-translates updated text cleanly
      urduTitle: '',
      urduSummary: '',
      urduMaterialsOrSteps: [],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function cacheUrduTranslationInFirestore(
  entry: HeritageEntry,
  urdu: {
    urduTitle: string;
    urduSummary: string;
    urduMaterialsOrSteps: string[];
  },
): Promise<void> {
  const docRef = doc(db, COLLECTION_NAME, entry.id);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return;
    }
    const existingData = snap.data() as Record<string, unknown>;
    if (
      typeof existingData.urduTitle === 'string' &&
      existingData.urduTitle.trim().length > 0
    ) {
      return;
    }

    const payload: Record<string, unknown> = {
      urduTitle: clampStr(urdu.urduTitle, 240, entry.title),
      urduSummary: clampStr(urdu.urduSummary, 1000, entry.summary),
      urduMaterialsOrSteps: normalizeSteps(urdu.urduMaterialsOrSteps, 800),
      updatedAt: serverTimestamp(),
    };

    // Action 2 rule backfills new required fields only if legacy doc lacked mainCategory
    if (!('mainCategory' in existingData)) {
      payload.mainCategory = entry.mainCategory;
      payload.subCategory = clampStr(entry.subCategory, 80);
      payload.province = entry.province;
    }

    await updateDoc(docRef, payload);
  } catch {
    // Non-fatal cache write; UI already holds the translated copy in memory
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
