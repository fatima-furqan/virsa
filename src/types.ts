export type MainCategory =
  | 'Food'
  | 'Clothes'
  | 'Places'
  | 'Folk Stories'
  | 'Crafts'
  | 'Remedies'
  | 'Farming';

export type LegacyCategory =
  | 'Recipe'
  | 'Remedy'
  | 'Craft'
  | 'Farming Method'
  | 'Folk Story';

export type Province =
  | 'Punjab'
  | 'Sindh'
  | 'Balochistan'
  | 'Khyber Pakhtunkhwa'
  | 'Gilgit-Baltistan'
  | 'Azad Kashmir'
  | 'Islamabad'
  | 'Pakistan';

export type HeritageLanguage = 'English' | 'Urdu' | 'Bilingual';
export type UiLang = 'en' | 'ur';
export type ThemeMode = 'light' | 'dark';

export type SafetyStatus = 'verified_safe' | 'caution_flagged';

export type PakistanPracticeStatus =
  | 'confirmed_pakistani'
  | 'cross_regional_shared'
  | 'needs_review';

export interface CollectorDraft {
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
  language: HeritageLanguage;
  summary: string;
  followUpQuestion: string;
  transcript?: string;
  followUpTranscript?: string;
}

export interface CheckerVerification {
  safetyStatus: SafetyStatus;
  safetyNotes: string;
  pakistanPracticeStatus: PakistanPracticeStatus;
  pakistanPracticeNotes: string;
}

export interface HeritageEntry {
  id: string;
  title: string;
  mainCategory: MainCategory;
  subCategory: string;
  category?: string;
  province: Province;
  region: string;
  locationName?: string;
  latitude?: number | null;
  longitude?: number | null;
  materialsOrSteps: string[];
  learnedFrom: string;
  source: string;
  rawText: string;
  language: HeritageLanguage;
  summary: string;
  urduTitle?: string;
  urduSummary?: string;
  urduMaterialsOrSteps?: string[];
  safetyStatus: SafetyStatus;
  safetyNotes: string;
  pakistanPracticeStatus: PakistanPracticeStatus;
  pakistanPracticeNotes: string;
  imageUrl: string;
  visibility: 'public';
  isSeeded: boolean;
  authorUid: string;
  authorName: string;
  createdAtMs: number;
}

export interface ArchiveAnswer {
  recognizedQuestion?: string;
  answer: string;
  citedEntryIds: string[];
  citedTitles: string[];
}
