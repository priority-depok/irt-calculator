import * as XLSX from 'xlsx';
type MaterialMap = Map<string, MaterialRecord>;
type SheetRowObj = Record<string, unknown>;
import {
  DepokRosterEntry,
  MaterialRecord,
  ParsedRawDataset,
  RawItemHeader,
  RawStudentRow,
  SUBTEST_ORDER,
  SubtestKey,
} from './constants';

export function normalizeText(str: string): string {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeAccountKey(str: string): string {
  return normalizeText(str).replace(/[^a-z0-9]/g, '');
}

export function cleanItemId(raw: unknown): string {
  const s = String(raw ?? '').trim();
  const match = s.match(/(\d+)/);
  return match ? match[1] : s;
}

export function normalizeSubtestKey(raw: unknown): SubtestKey | null {
  const s = normalizeText(String(raw ?? ''));
  if (!s) return null;
  if (s === 'pu' || s.includes('penalaran umum') || s.includes('(pu)')) return 'PU';
  if (s === 'ppu' || s.includes('pengetahuan dan pemahaman umum') || s.includes('pengetahuan & pemahaman umum') || s.includes('(ppu)')) return 'PPU';
  if (s === 'pbm' || s.includes('pemahaman bacaan') || s.includes('(pbm)')) return 'PBM';
  if (s === 'pk' || s.includes('pengetahuan kuantitatif') || s.includes('(pk)')) return 'PK';
  if (s === 'lbi' || s.includes('bahasa indonesia') || s.includes('(lbi)')) return 'LBI';
  if (s === 'lbe' || s.includes('bahasa inggris') || s.includes('(lbe)')) return 'LBE';
  if (s === 'pm' || s.includes('penalaran matematika') || s.includes('(pm)')) return 'PM';
  return null;
}

/**
 * Parse File Raw Pengerjaan Siswa (format UTBK - TORIN 1.xlsx / CSV)
 */
export async function parseRawResponseFile(file: File): Promise<ParsedRawDataset> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  if (rows.length < 3) {
    throw new Error('File raw pengerjaan terlalu pendek (minimal header, baris ID, dan data siswa).');
  }

  const headerRow = rows[0].map((v) => String(v ?? '').trim());

  // Deteksi indeks kolom Name, Lokasi Cabang, dan mulai kolom soal (kolom bernomor 1, 2, 3...)
  let nameCol = headerRow.findIndex((h) => ['name', 'nama', 'username', 'akun', 'peserta'].includes(h.toLowerCase()));
  if (nameCol < 0) nameCol = 0;

  const cabangCol = headerRow.findIndex((h) => h.toLowerCase().includes('cabang') || h.toLowerCase().includes('lokasi'));

  const itemCols: { sheetCol: number; noUrut: number }[] = [];
  headerRow.forEach((h, idx) => {
    if (/^\d+$/.test(h)) {
      itemCols.push({ sheetCol: idx, noUrut: parseInt(h, 10) });
    }
  });

  if (itemCols.length === 0) {
    throw new Error('Tidak ditemukan kolom nomor soal (1, 2, 3, ...) pada baris pertama file raw.');
  }

  // Cek apakah baris ke-2 berisi "ID: xxxxx"
  const row1 = rows[1] || [];
  const hasIdRow = itemCols.slice(0, 5).some((c) => {
    const val = String(row1[c.sheetCol] ?? '').trim();
    return val.toLowerCase().includes('id') || (Number(val) > 100);
  });

  const dataStartRow = hasIdRow ? 2 : 1;
  const items: RawItemHeader[] = itemCols.map((c, colIndex) => ({
    colIndex,
    noUrut: c.noUrut,
    itemId: hasIdRow ? cleanItemId(row1[c.sheetCol]) : String(c.noUrut),
  }));

  const students: RawStudentRow[] = [];
  for (let r = dataStartRow; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    const accountName = String(row[nameCol] ?? '').trim();
    if (!accountName) continue;

    const cabang = cabangCol >= 0 ? String(row[cabangCol] ?? '-').trim() || '-' : '-';
    const responses: number[] = new Array(itemCols.length);
    let totalBenar = 0;
    for (let j = 0; j < itemCols.length; j++) {
      const rawVal = row[itemCols[j].sheetCol];
      const num = Number(rawVal) === 1 ? 1 : 0;
      responses[j] = num;
      totalBenar += num;
    }
    students.push({ accountName, cabang, totalBenar, responses });
  }

  if (students.length === 0) {
    throw new Error('Tidak ada baris siswa yang terbaca dari file raw.');
  }

  return {
    fileName: file.name,
    items,
    students,
  };
}

/**
 * Parse File Sebaran Materi (multi-sheet PU..PM atau single sheet gabungan)
 */
export async function parseMaterialFile(file: File): Promise<MaterialMap> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const map: MaterialMap = new Map();

  for (const sheetName of wb.SheetNames) {
    const sheetSubtestFallback = normalizeSubtestKey(sheetName);
    const ws = wb.Sheets[sheetName];
    const jsonRows = XLSX.utils.sheet_to_json(ws, { defval: '' }) as SheetRowObj[];

    for (const rawObj of jsonRows) {
      // Normalisasi nama kolom
      const norm: Record<string, unknown> = {};
      Object.entries(rawObj).forEach(([k, v]) => {
        norm[normalizeText(k)] = v;
      });

      const idRaw = norm['id'] ?? norm['id soal'] ?? norm['kode soal'] ?? '';
      const itemId = cleanItemId(idRaw);
      if (!itemId) continue;

      const subtes = normalizeSubtestKey(norm['subtes'] ?? norm['sub test']) ?? sheetSubtestFallback;
      if (!subtes) continue;

      const noSubtes = Number(norm['no'] ?? norm['nomor'] ?? 0) || 0;
      const jenisSoal = String(norm['jenis soal'] ?? norm['jenis'] ?? norm['tipe soal'] ?? 'Pilihan Ganda').trim() || 'Pilihan Ganda';
      const materi = String(norm['materi'] ?? '-').trim() || '-';
      const subMateri = String(norm['sub materi'] ?? norm['submateri'] ?? '-').trim() || '-';
      const objektif = String(norm['objektif soal'] ?? norm['objektif'] ?? norm['indikator'] ?? '-').trim() || '-';

      map.set(itemId, {
        itemId,
        subtes,
        noSubtes,
        jenisSoal,
        materi,
        subMateri,
        objektif,
      });
    }
  }

  return map;
}

/**
 * Parse Daftar Siswa Depok dari File Excel/CSV
 * Mendukung variasi header: Nama/Nama Siswa, Akun/Username/Nama Akun, dan opsional Kelas
 */
export async function parseDepokRosterFile(file: File): Promise<DepokRosterEntry[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  return parseRosterMatrix(rows);
}

/**
 * Parse Daftar Siswa Depok dari paste teks (TSV dari Excel/Sheets atau CSV)
 */
export function parseDepokRosterText(text: string): DepokRosterEntry[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const matrix = lines.map((line) => {
    if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
    if (line.includes(';')) return line.split(';').map((c) => c.trim());
    return line.split(',').map((c) => c.trim());
  });
  return parseRosterMatrix(matrix);
}

function parseRosterMatrix(rows: unknown[][]): DepokRosterEntry[] {
  if (rows.length === 0) return [];
  const firstRow = rows[0].map((v) => normalizeText(String(v ?? '')));

  const isHeader = firstRow.some(
    (c) =>
      c.includes('nama') ||
      c.includes('akun') ||
      c.includes('username') ||
      c.includes('name') ||
      c.includes('siswa')
  );

  let namaIdx = 0;
  let akunIdx = 1;
  let kelasIdx = -1;

  if (isHeader) {
    const foundAkun = firstRow.findIndex(
      (c) => c.includes('akun') || c.includes('username') || c.includes('user') || c === 'name'
    );
    const foundNama = firstRow.findIndex(
      (c) => (c.includes('nama') || c.includes('siswa')) && !c.includes('akun') && !c.includes('user')
    );
    const foundKelas = firstRow.findIndex((c) => c.includes('kelas') || c.includes('cohort') || c.includes('program'));

    if (foundNama >= 0) namaIdx = foundNama;
    if (foundAkun >= 0) akunIdx = foundAkun;
    else if (firstRow.length === 1) akunIdx = 0;
    else akunIdx = namaIdx === 0 ? 1 : 0;

    kelasIdx = foundKelas;
  } else {
    if (firstRow.length === 1) {
      namaIdx = 0;
      akunIdx = 0;
    } else {
      namaIdx = 0;
      akunIdx = 1;
      if (firstRow.length >= 3) kelasIdx = 2;
    }
  }

  const start = isHeader ? 1 : 0;
  const result: DepokRosterEntry[] = [];
  for (let r = start; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const nama = String(row[namaIdx] ?? '').trim();
    const akun = String(row[akunIdx] ?? '').trim();
    const kelas = kelasIdx >= 0 ? String(row[kelasIdx] ?? '').trim() : '';
    if (!nama && !akun) continue;
    result.push({
      namaLengkap: nama || akun,
      akun: akun || nama,
      kelas: kelas || '-',
    });
  }
  return result;
}

/**
 * Parse rentang nomor soal manual, misal "1-30" atau "1-10, 15, 20-25"
 */
export function parseNumberRanges(rangeStr: string): number[] {
  const nums = new Set<number>();
  const parts = String(rangeStr ?? '')
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = parseInt(m[1], 10);
      const b = parseInt(m[2], 10);
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let x = lo; x <= hi; x++) nums.add(x);
    } else if (/^\d+$/.test(part)) {
      nums.add(parseInt(part, 10));
    }
  }
  return Array.from(nums).sort((a, b) => a - b);
}

/**
 * Default pembagian standar 160 soal (30, 20, 20, 20, 30, 20, 20)
 */
export function buildDefaultManualRanges(totalItems: number): Record<SubtestKey, string> {
  if (totalItems === 160) {
    return {
      PU: '1-30',
      PPU: '31-50',
      PBM: '51-70',
      PK: '71-90',
      LBI: '91-120',
      LBE: '121-140',
      PM: '141-160',
    };
  }
  // Pembagian proporsional jika jumlah soal berbeda
  const weights = [30, 20, 20, 20, 30, 20, 20];
  const sumW = 160;
  const out = {} as Record<SubtestKey, string>;
  let cursor = 1;
  SUBTEST_ORDER.forEach((key, idx) => {
    const count =
      idx === SUBTEST_ORDER.length - 1
        ? Math.max(0, totalItems - cursor + 1)
        : Math.round((weights[idx] / sumW) * totalItems);
    if (count > 0 && cursor <= totalItems) {
      const end = Math.min(totalItems, cursor + count - 1);
      out[key] = `${cursor}-${end}`;
      cursor = end + 1;
    } else {
      out[key] = '';
    }
  });
  return out;
}