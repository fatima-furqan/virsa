export type HeritageCategory =
  | 'Recipe'
  | 'Remedy'
  | 'Craft'
  | 'Farming Method'
  | 'Folk Story';

export type HeritageLanguage = 'English' | 'Urdu' | 'Bilingual';

export type SafetyStatus = 'verified_safe' | 'caution_flagged';

export type PakistanPracticeStatus =
  | 'confirmed_pakistani'
  | 'cross_regional_shared'
  | 'needs_review';

export interface CollectorDraft {
  title: string;
  category: HeritageCategory;
  region: string;
  materialsOrSteps: string[];
  learnedFrom: string;
  source: string;
  language: HeritageLanguage;
  summary: string;
  followUpQuestion: string;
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
  category: HeritageCategory;
  region: string;
  materialsOrSteps: string[];
  learnedFrom: string;
  source: string;
  rawText: string;
  language: HeritageLanguage;
  summary: string;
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
  answer: string;
  citedEntryIds: string[];
  citedTitles: string[];
}
