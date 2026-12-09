export type SubtestKey = 'PU' | 'PPU' | 'PBM' | 'PK' | 'LBI' | 'LBE' | 'PM';

export const SUBTEST_ORDER: SubtestKey[] = ['PU', 'PPU', 'PBM', 'PK', 'LBI', 'LBE', 'PM'];

export const SUBTEST_LABELS: Record<SubtestKey, string> = {
  PU: 'Penalaran Umum (PU)',
  PPU: 'Pengetahuan & Pemahaman Umum (PPU)',
  PBM: 'Pemahaman Bacaan & Menulis (PBM)',
  PK: 'Pengetahuan Kuantitatif (PK)',
  LBI: 'Literasi dalam Bahasa Indonesia (LBI)',
  LBE: 'Literasi dalam Bahasa Inggris (LBE)',
  PM: 'Penalaran Matematika (PM)',
};

export interface JsbParam {
  a: number;
  b: number;
  loc: number;
  scale: number;
  officialMean: number;
  officialSd: number;
}

// Konstanta Exact Mean & SD Johnson SB dari Statistik Resmi SNPMB UTBK 2026
export const JSB_SNPMB_2026: Record<SubtestKey, JsbParam> = {
  PU:  { a: 2.16454, b: 2.24102, loc: 269.157, scale: 812.688, officialMean: 500, officialSd: 71.52 },
  PPU: { a: 1.00535, b: 1.81218, loc: 192.883, scale: 822.928, officialMean: 500, officialSd: 100.0 },
  PBM: { a: 1.08035, b: 1.85147, loc: 190.449, scale: 844.395, officialMean: 500, officialSd: 100.0 },
  PK:  { a: 2.27566, b: 1.30438, loc: 336.572, scale: 946.080, officialMean: 500, officialSd: 100.0 },
  LBI: { a: 1.05428, b: 1.87841, loc: 183.929, scale: 851.365, officialMean: 500, officialSd: 100.0 },
  LBE: { a: 1.07644, b: 1.12954, loc: 316.630, scale: 599.448, officialMean: 500, officialSd: 100.0 },
  PM:  { a: 1.51318, b: 1.71401, loc: 238.930, scale: 854.277, officialMean: 500, officialSd: 100.0 },
};

export interface SubtestCalibration {
  mu: number;
  sigma: number;
}

export type CalibrationPresetKey = 'kesiapan' | 'proyeksi_a' | 'lokal' | 'custom';

// Mode Proyeksi Hari-H (Opsi A — Kalibrasi Empiris 10 Alumni TO 2–5, Shrinkage 20%)
export const PRESET_PROYEKSI_A: Record<SubtestKey, SubtestCalibration> = {
  PU:  { mu: 1.18, sigma: 1.35 },
  PPU: { mu: 0.68, sigma: 1.35 },
  PBM: { mu: 0.87, sigma: 1.00 },
  PK:  { mu: 1.31, sigma: 0.95 },
  LBI: { mu: 0.49, sigma: 1.23 },
  LBE: { mu: 0.98, sigma: 1.27 },
  PM:  { mu: 0.63, sigma: 1.20 },
};

// Mode Kesiapan Saat Ini (TO Awal / Konservatif: mu - 0.30, sigma dibatasi <= 1.15)
export const PRESET_KESIAPAN: Record<SubtestKey, SubtestCalibration> = {
  PU:  { mu: 0.88, sigma: 1.15 },
  PPU: { mu: 0.38, sigma: 1.15 },
  PBM: { mu: 0.57, sigma: 1.00 },
  PK:  { mu: 1.01, sigma: 0.95 },
  LBI: { mu: 0.19, sigma: 1.15 },
  LBE: { mu: 0.68, sigma: 1.15 },
  PM:  { mu: 0.33, sigma: 1.15 },
};

// Mode Lokal Murni (Tanpa Pergeseran Populasi)
export const PRESET_LOKAL: Record<SubtestKey, SubtestCalibration> = {
  PU:  { mu: 0.0, sigma: 1.0 },
  PPU: { mu: 0.0, sigma: 1.0 },
  PBM: { mu: 0.0, sigma: 1.0 },
  PK:  { mu: 0.0, sigma: 1.0 },
  LBI: { mu: 0.0, sigma: 1.0 },
  LBE: { mu: 0.0, sigma: 1.0 },
  PM:  { mu: 0.0, sigma: 1.0 },
};

export interface RawItemHeader {
  colIndex: number;   // 0-based index di array responses
  noUrut: number;     // Nomor urut di file raw (1..160)
  itemId: string;     // Angka ID bersih, misal "23782"
}

export interface RawStudentRow {
  accountName: string;
  cabang: string;
  totalBenar: number;
  responses: number[]; // Array 1/0 panjang N_soal
}

export interface ParsedRawDataset {
  fileName: string;
  items: RawItemHeader[];
  students: RawStudentRow[];
}

export interface MaterialRecord {
  itemId: string;
  subtes: SubtestKey;
  noSubtes: number;
  jenisSoal: string;
  materi: string;
  subMateri: string;
  objektif: string;
}

export interface DepokRosterEntry {
  namaLengkap: string;
  akun: string;
  kelas?: string;
}

export interface EngineOptions {
  preset: CalibrationPresetKey;
  calibration: Record<SubtestKey, SubtestCalibration>;
  useRobustZ: boolean;
  dropNegativeRpbis: boolean;
  manualRanges: Record<SubtestKey, string>;
  manualEssayNumbers: string; // Contoh: "55, 66, 75, 76"
  packageTitle: string;
}

export interface ItemAnalysisResult {
  colIndex: number;
  noUrut: number;
  noSubtes: number;
  itemId: string;
  subtes: SubtestKey;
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

export interface StudentSubtestResult {
  benar: number;
  totalSoal: number;
  theta: number;
  zLocal: number;
  zNational: number;
  score: number;
}

export interface StudentResult {
  rawIndex: number;
  accountName: string;
  displayName: string;
  kelas: string;
  cabang: string;
  isDepok: boolean;
  isActive: boolean;
  totalBenar: number;
  totalSoal: number;
  subtests: Record<SubtestKey, StudentSubtestResult>;
  averageScore: number;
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