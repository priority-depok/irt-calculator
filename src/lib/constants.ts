export type ExamMode = 'UTBK' | 'TKA' | 'SKD';

export type SubtestKey =
  | 'PU'
  | 'PPU'
  | 'PBM'
  | 'PK'
  | 'LBI'
  | 'LBE'
  | 'PM'
  | 'MTK'
  | 'ING'
  | 'IND'
  | 'TWK'
  | 'TIU'
  | 'TKP';

export const UTBK_SUBTEST_ORDER: SubtestKey[] = ['PU', 'PPU', 'PBM', 'PK', 'LBI', 'LBE', 'PM'];
export const TKA_SUBTEST_ORDER: SubtestKey[] = ['MTK', 'ING', 'IND'];
export const SKD_SUBTEST_ORDER: SubtestKey[] = ['TWK', 'TIU', 'TKP'];
export const SUBTEST_ORDER: SubtestKey[] = UTBK_SUBTEST_ORDER;

export function getSubtestOrder(mode: ExamMode): SubtestKey[] {
  if (mode === 'TKA') return TKA_SUBTEST_ORDER;
  if (mode === 'SKD') return SKD_SUBTEST_ORDER;
  return UTBK_SUBTEST_ORDER;
}

export const SKD_PASSING_GRADES: Record<'TWK' | 'TIU' | 'TKP', number> = {
  TWK: 65,
  TIU: 80,
  TKP: 156,
};

export const SUBTEST_LABELS: Record<SubtestKey, string> = {
  PU: 'Penalaran Umum (PU)',
  PPU: 'Pengetahuan & Pemahaman Umum (PPU)',
  PBM: 'Pemahaman Bacaan & Menulis (PBM)',
  PK: 'Pengetahuan Kuantitatif (PK)',
  LBI: 'Literasi dalam Bahasa Indonesia (LBI)',
  LBE: 'Literasi dalam Bahasa Inggris (LBE)',
  PM: 'Penalaran Matematika (PM)',
  MTK: 'Matematika (TKA)',
  ING: 'Bahasa Inggris (TKA)',
  IND: 'Bahasa Indonesia (TKA)',
  TWK: 'Tes Wawasan Kebangsaan (TWK)',
  TIU: 'Tes Intelegensi Umum (TIU)',
  TKP: 'Tes Karakteristik Pribadi (TKP)',
};

export interface JsbParam {
  a: number;
  b: number;
  loc: number;
  scale: number;
  officialMean: number;
  officialSd: number;
}

const JSB_PK: JsbParam  = { a: 2.27566, b: 1.30438, loc: 336.572, scale: 946.080, officialMean: 500, officialSd: 100.0 };
const JSB_LBI: JsbParam = { a: 1.05428, b: 1.87841, loc: 183.929, scale: 851.365, officialMean: 500, officialSd: 100.0 };
const JSB_LBE: JsbParam = { a: 1.07644, b: 1.12954, loc: 316.630, scale: 599.448, officialMean: 500, officialSd: 100.0 };

// Konstanta Exact Mean & SD Johnson SB SNPMB 2026 (TKA: MTK->PK, ING->LBE, IND->LBI)
export const JSB_SNPMB_2026: Record<SubtestKey, JsbParam> = {
  PU:  { a: 2.16454, b: 2.24102, loc: 269.157, scale: 812.688, officialMean: 500, officialSd: 71.52 },
  PPU: { a: 1.00535, b: 1.81218, loc: 192.883, scale: 822.928, officialMean: 500, officialSd: 100.0 },
  PBM: { a: 1.08035, b: 1.85147, loc: 190.449, scale: 844.395, officialMean: 500, officialSd: 100.0 },
  PK:  JSB_PK,
  LBI: JSB_LBI,
  LBE: JSB_LBE,
  PM:  { a: 1.51318, b: 1.71401, loc: 238.930, scale: 854.277, officialMean: 500, officialSd: 100.0 },
  MTK: JSB_PK,
  ING: JSB_LBE,
  IND: JSB_LBI,
  TWK: { a: 0, b: 1, loc: 0, scale: 150, officialMean: 65, officialSd: 25 },
  TIU: { a: 0, b: 1, loc: 0, scale: 175, officialMean: 80, officialSd: 30 },
  TKP: { a: 0, b: 1, loc: 0, scale: 225, officialMean: 156, officialSd: 25 },
};

export interface SubtestCalibration {
  mu: number;
  sigma: number;
}

export type CalibrationPresetKey = 'kesiapan' | 'proyeksi_a' | 'lokal' | 'custom';

export const PRESET_PROYEKSI_A: Record<SubtestKey, SubtestCalibration> = {
  PU:  { mu: 1.18, sigma: 1.35 },
  PPU: { mu: 0.68, sigma: 1.35 },
  PBM: { mu: 0.87, sigma: 1.00 },
  PK:  { mu: 1.31, sigma: 0.95 },
  LBI: { mu: 0.49, sigma: 1.23 },
  LBE: { mu: 0.98, sigma: 1.27 },
  PM:  { mu: 0.63, sigma: 1.20 },
  MTK: { mu: 1.31, sigma: 0.95 }, // Acuan PK
  ING: { mu: 0.98, sigma: 1.27 }, // Acuan LBE
  IND: { mu: 0.49, sigma: 1.23 }, // Acuan LBI
  TWK: { mu: 0.0, sigma: 1.0 },
  TIU: { mu: 0.0, sigma: 1.0 },
  TKP: { mu: 0.0, sigma: 1.0 },
};

export const PRESET_KESIAPAN: Record<SubtestKey, SubtestCalibration> = {
  PU:  { mu: 0.88, sigma: 1.15 },
  PPU: { mu: 0.38, sigma: 1.15 },
  PBM: { mu: 0.57, sigma: 1.00 },
  PK:  { mu: 1.01, sigma: 0.95 },
  LBI: { mu: 0.19, sigma: 1.15 },
  LBE: { mu: 0.68, sigma: 1.15 },
  PM:  { mu: 0.33, sigma: 1.15 },
  MTK: { mu: 1.01, sigma: 0.95 }, // Acuan PK
  ING: { mu: 0.68, sigma: 1.15 }, // Acuan LBE
  IND: { mu: 0.19, sigma: 1.15 }, // Acuan LBI
  TWK: { mu: 0.0, sigma: 1.0 },
  TIU: { mu: 0.0, sigma: 1.0 },
  TKP: { mu: 0.0, sigma: 1.0 },
};

export const PRESET_LOKAL: Record<SubtestKey, SubtestCalibration> = {
  PU:  { mu: 0.0, sigma: 1.0 },
  PPU: { mu: 0.0, sigma: 1.0 },
  PBM: { mu: 0.0, sigma: 1.0 },
  PK:  { mu: 0.0, sigma: 1.0 },
  LBI: { mu: 0.0, sigma: 1.0 },
  LBE: { mu: 0.0, sigma: 1.0 },
  PM:  { mu: 0.0, sigma: 1.0 },
  MTK: { mu: 0.0, sigma: 1.0 },
  ING: { mu: 0.0, sigma: 1.0 },
  IND: { mu: 0.0, sigma: 1.0 },
  TWK: { mu: 0.0, sigma: 1.0 },
  TIU: { mu: 0.0, sigma: 1.0 },
  TKP: { mu: 0.0, sigma: 1.0 },
};

export interface RawItemHeader {
  colIndex: number;
  noUrut: number;
  itemId: string;
  sourceFile?: string;
  detectedSubtes?: SubtestKey | null;
}

export interface RawStudentRow {
  accountName: string;
  cabang: string;
  totalBenar: number;
  responses: number[];
}

export interface ParsedRawDataset {
  fileName: string;
  fileNames: string[];
  items: RawItemHeader[];
  students: RawStudentRow[];
}

export interface MaterialRecord {
  itemId: string;
  subtes: SubtestKey;
  noSubtes: number;
  kategori: string;
  jenisSoal: string;
  materi: string;
  subMateri: string;
  objektif: string;
}

export type MaterialMap = Map<string, MaterialRecord>;

export interface DepokRosterEntry {
  idSiswa: string;
  namaLengkap: string;
  akun: string;
  kelas?: string;
}

export interface EngineOptions {
  examMode: ExamMode;
  jenisTo: string;
  examDate: string;
  preset: CalibrationPresetKey;
  calibration: Record<SubtestKey, SubtestCalibration>;
  useRobustZ: boolean;
  dropNegativeRpbis: boolean;
  manualRanges: Record<SubtestKey, string>;
  manualEssayNumbers: string;
  packageTitle: string;
}

export interface ItemAnalysisResult {
  colIndex: number;
  noUrut: number;
  noSubtes: number;
  itemId: string;
  subtes: SubtestKey;
  kategori: string;
  jenisSoal: string;
  materi: string;
  subMateri: string;
  objektif: string;
  pAll: number;
  pDepok: number | null;
  pLow15: number;
  rPbis: number;
  a: number;
  b: number;
  c: number;
  cSource: 'essay_lock' | 'kompleks_lock' | 'empirical_bounded';
  isAnomalous: boolean;
  excludedFromScoring: boolean;
}

export interface SkdScoreRecord {
  name: string;
  cabang: string;
  twk: number;
  tiu: number;
  tkp: number;
  total: number;
  status: 'PG' | 'TL';
}

export type SkdScoreMap = Map<string, SkdScoreRecord>;

export interface StudentSubtestResult {
  benar: number;
  totalSoal: number;
  theta: number;
  zLocal: number;
  zNational: number;
  score: number;
  passedPg?: boolean | null; // Khusus SKD (true = PG, false = TL)
}

export interface StudentResult {
  rawIndex: number;
  idSiswa: string;
  accountName: string;
  displayName: string;
  kelas: string;
  cabang: string;
  isDepok: boolean;
  isActive: boolean;
  totalBenar: number;
  totalSoal: number;
  subtests: Record<SubtestKey, StudentSubtestResult>;
  averageScore: number;         // UTBK/TKA = Rata-rata; SKD = Total Nilai
  skdStatus?: 'PG' | 'TL' | null;
  skdFromResultFile?: boolean;
  rankAll: number | null;
  rankDepok: number | null;
  personFitLz: number;
  personCorr: number;
  isAberrant: boolean;
  responses: number[];
}

export interface TopicStat {
  subtes: SubtestKey;
  materi: string;
  questionCount: number;
  avgAccAll: number;
  avgAccDepok: number | null;
  subTopics: {
    subMateri: string;
    questionCount: number;
    avgAccAll: number;
    avgAccDepok: number | null;
  }[];
}

export interface CalculationOutput {
  examMode: ExamMode;
  jenisTo: string;
  examDate: string;
  activeSubtests: SubtestKey[];
  packageTitle: string;
  totalParticipants: number;
  activeParticipants: number;
  zeroParticipants: number;
  depokMatchedCount: number;
  depokUnmatched: DepokRosterEntry[];
  items: ItemAnalysisResult[];
  students: StudentResult[];
  topicStats: TopicStat[];
  subtestSummary: Record<
    SubtestKey,
    {
      questionCount: number;
      anomalousCount: number;
      medianAll: number;
      meanAll: number;
      medianDepok: number | null;
      meanDepok: number | null;
      maxAll: number;
    }
  >;
}

export const SUBTEST_FULL_NAMES: Record<SubtestKey, string> = {
  PU: 'Penalaran Umum',
  PPU: 'Pengetahuan dan Pemahaman Umum',
  PBM: 'Pemahaman Bacaan dan Menulis',
  PK: 'Pengetahuan Kuantitatif',
  LBI: 'Literasi dalam Bahasa Indonesia',
  LBE: 'Literasi dalam Bahasa Inggris',
  PM: 'Penalaran Matematika',
  MTK: 'Matematika',
  ING: 'Bahasa Inggris',
  IND: 'Bahasa Indonesia',
  TWK: 'Tes Wawasan Kebangsaan',
  TIU: 'Tes Intelegensi Umum',
  TKP: 'Tes Karakteristik Pribadi',
};

export const SUBTEST_DEFAULT_KATEGORI: Record<SubtestKey, string> = {
  PU: 'Tes Potensi Skolastik',
  PPU: 'Tes Potensi Skolastik',
  PBM: 'Tes Potensi Skolastik',
  PK: 'Tes Potensi Skolastik',
  LBI: 'Tes Literasi',
  LBE: 'Tes Literasi',
  PM: 'Tes Literasi',
  MTK: 'TKA',
  ING: 'TKA',
  IND: 'TKA',
  TWK: 'SKD',
  TIU: 'SKD',
  TKP: 'SKD',
};