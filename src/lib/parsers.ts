import * as XLSX from 'xlsx';
import {
  DepokRosterEntry,
  ExamMode,
  MaterialMap,
  ParsedRawDataset,
  RawItemHeader,
  RawStudentRow,
  SubtestKey,
  TKA_SUBTEST_ORDER,
  UTBK_SUBTEST_ORDER,
  SKD_PASSING_GRADES,
  SKD_SUBTEST_ORDER,
  SkdScoreMap,
  SkdScoreRecord,
} from './constants';

type SheetRowObj = Record<string, unknown>;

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

export function normalizeSubtestKey(raw: unknown, examMode: ExamMode = 'UTBK'): SubtestKey | null {
  const s = normalizeText(String(raw ?? ''));
  if (!s) return null;

  if (examMode === 'TKA') {
    if (s === 'mtk' || s.includes('matematika') || s.includes('math') || s === 'pk') return 'MTK';
    if (s === 'ing' || s.includes('inggris') || s.includes('english') || s === 'lbe') return 'ING';
    if (s === 'ind' || s.includes('indonesia') || s.includes('indo') || s === 'lbi') return 'IND';
    return null;
  }
    if (examMode === 'SKD') {
    if (s === 'twk' || s.includes('wawasan kebangsaan') || s.includes('(twk)')) return 'TWK';
    if (s === 'tiu' || s.includes('intelegensi umum') || s.includes('inteligensi umum') || s.includes('(tiu)')) return 'TIU';
    if (s === 'tkp' || s.includes('karakteristik pribadi') || s.includes('(tkp)')) return 'TKP';
    return null;
  }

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
 * Parse 1 File Raw Pengerjaan Siswa (format 1-0)
 */
export async function parseRawResponseFile(
  file: File,
  examMode: ExamMode = 'UTBK'
): Promise<ParsedRawDataset> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as unknown[][];

  if (rows.length < 3) {
    throw new Error(`File "${file.name}" terlalu pendek (minimal header, baris ID, dan data siswa).`);
  }

  const headerRow = rows[0].map((v) => String(v ?? '').trim());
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
    throw new Error(`Tidak ditemukan kolom nomor soal (1, 2, 3, ...) pada file "${file.name}".`);
  }

  const row1 = rows[1] || [];
  const hasIdRow = itemCols.slice(0, 5).some((c) => {
    const val = String(row1[c.sheetCol] ?? '').trim();
    return val.toLowerCase().includes('id') || Number(val) > 100;
  });

  // Coba deteksi subtes dari nama file atau nama sheet (sangat berguna untuk file TKA terpisah per mapel)
  const detectedFromName =
    normalizeSubtestKey(file.name.replace(/\.[^.]+$/, ''), examMode) ??
    normalizeSubtestKey(wb.SheetNames[0], examMode);

  const dataStartRow = hasIdRow ? 2 : 1;
  const items: RawItemHeader[] = itemCols.map((c, colIndex) => ({
    colIndex,
    noUrut: c.noUrut,
    itemId: hasIdRow ? cleanItemId(row1[c.sheetCol]) : `${file.name}_${c.noUrut}`,
    sourceFile: file.name,
    detectedSubtes: detectedFromName,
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
      const num = Number(row[itemCols[j].sheetCol]) === 1 ? 1 : 0;
      responses[j] = num;
      totalBenar += num;
    }
    students.push({ accountName, cabang, totalBenar, responses });
  }

  if (students.length === 0) {
    throw new Error(`Tidak ada baris siswa yang terbaca dari file "${file.name}".`);
  }

  return {
    fileName: file.name,
    fileNames: [file.name],
    items,
    students,
  };
}

/**
 * Parse & Gabungkan Banyak File Raw (1-0) Sekaligus
 * Siswa digabungkan berdasarkan akun (normalisasi); soal dari semua file disusun berurutan.
 */
export async function parseMultipleRawResponseFiles(
  files: File[],
  examMode: ExamMode = 'UTBK'
): Promise<ParsedRawDataset> {
  if (files.length === 0) {
    throw new Error('Tidak ada file raw yang dipilih.');
  }
  if (files.length === 1) {
    return parseRawResponseFile(files[0], examMode);
  }

  const parsedList: ParsedRawDataset[] = [];
  for (const f of files) {
    parsedList.push(await parseRawResponseFile(f, examMode));
  }

  // Gabungkan semua item dengan colIndex & noUrut berurutan
  const mergedItems: RawItemHeader[] = [];
  const fileOffsets: number[] = [];
  let cursor = 0;
  for (const ds of parsedList) {
    fileOffsets.push(cursor);
    for (const it of ds.items) {
      mergedItems.push({
        colIndex: cursor,
        noUrut: cursor + 1,
        itemId: it.itemId,
        sourceFile: it.sourceFile,
        detectedSubtes: it.detectedSubtes,
      });
      cursor++;
    }
  }
  const totalMergedItems = mergedItems.length;

  // Gabungkan seluruh siswa berdasarkan normalized account key
  const studentMap = new Map<string, RawStudentRow>();
  parsedList.forEach((ds, fIdx) => {
    const offset = fileOffsets[fIdx];
    for (const st of ds.students) {
      const key = normalizeAccountKey(st.accountName) || normalizeText(st.accountName);
      let entry = studentMap.get(key);
      if (!entry) {
        entry = {
          accountName: st.accountName,
          cabang: st.cabang,
          totalBenar: 0,
          responses: new Array<number>(totalMergedItems).fill(0),
        };
        studentMap.set(key, entry);
      } else if (entry.cabang === '-' && st.cabang !== '-') {
        entry.cabang = st.cabang;
      }

      for (let j = 0; j < st.responses.length; j++) {
        entry.responses[offset + j] = st.responses[j];
      }
    }
  });

  // Hitung ulang totalBenar gabungan
  const mergedStudents = Array.from(studentMap.values()).map((st) => {
    let sum = 0;
    for (let j = 0; j < st.responses.length; j++) sum += st.responses[j];
    return { ...st, totalBenar: sum };
  });

  const fileNames = parsedList.map((d) => d.fileName);
  return {
    fileName: `${fileNames.length} file (${fileNames[0]} + ${fileNames.length - 1} lainnya)`,
    fileNames,
    items: mergedItems,
    students: mergedStudents,
  };
}

/**
 * Parse 1 File Sebaran Materi
 */
export async function parseMaterialFile(
  file: File,
  examMode: ExamMode = 'UTBK'
): Promise<MaterialMap> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const map: MaterialMap = new Map();
  const fileSubtestFallback = normalizeSubtestKey(file.name.replace(/\.[^.]+$/, ''), examMode);

  for (const sheetName of wb.SheetNames) {
    const sheetSubtestFallback = normalizeSubtestKey(sheetName, examMode) ?? fileSubtestFallback;
    const ws = wb.Sheets[sheetName];
    const jsonRows = XLSX.utils.sheet_to_json(ws, { defval: '' }) as SheetRowObj[];

    for (const rawObj of jsonRows) {
      const norm: Record<string, unknown> = {};
      Object.entries(rawObj).forEach(([k, v]) => {
        norm[normalizeText(k)] = v;
      });

      const idRaw = norm['id'] ?? norm['id soal'] ?? norm['kode soal'] ?? '';
      const itemId = cleanItemId(idRaw);
      if (!itemId) continue;

      const subtes =
        normalizeSubtestKey(norm['subtes'] ?? norm['sub test'] ?? norm['mapel'] ?? norm['mata pelajaran'], examMode) ??
        sheetSubtestFallback;
      if (!subtes) continue;

      const noSubtes = Number(norm['no'] ?? norm['nomor'] ?? 0) || 0;
      const jenisSoal =
        String(norm['jenis soal'] ?? norm['jenis'] ?? norm['tipe soal'] ?? 'Pilihan Ganda').trim() || 'Pilihan Ganda';
      const materi = String(norm['materi'] ?? '-').trim() || '-';
      const subMateri = String(norm['sub materi'] ?? norm['submateri'] ?? '-').trim() || '-';
      const objektif = String(norm['objektif soal'] ?? norm['objektif'] ?? norm['indikator'] ?? '-').trim() || '-';

            const kategori =
        String(norm['kategori'] ?? norm['kelompok'] ?? '').trim();

      map.set(itemId, {
        itemId,
        subtes,
        noSubtes,
        kategori,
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
 * Parse & Gabungkan Banyak File Sebaran Materi Sekaligus
 */
export async function parseMultipleMaterialFiles(
  files: File[],
  examMode: ExamMode = 'UTBK'
): Promise<MaterialMap> {
  const combined: MaterialMap = new Map();
  for (const f of files) {
    const part = await parseMaterialFile(f, examMode);
    part.forEach((val, key) => combined.set(key, val));
  }
  return combined;
}

/**
 * Parse Daftar Siswa Depok dari File Excel/CSV
 */
export async function parseDepokRosterFile(file: File): Promise<DepokRosterEntry[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as unknown[][];
  return parseRosterMatrix(rows);
}

/**
 * Parse Daftar Siswa Depok dari paste teks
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
      c === 'id' ||
      c.includes('id_siswa') ||
      c.includes('id siswa') ||
      c.includes('nama') ||
      c.includes('akun') ||
      c.includes('username') ||
      c.includes('name') ||
      c.includes('siswa')
  );

  let idIdx = -1;
  let namaIdx = 0;
  let akunIdx = 1;
  let kelasIdx = -1;

  if (isHeader) {
    const foundId = firstRow.findIndex(
      (c) => c === 'id' || c.includes('id_siswa') || c.includes('id siswa') || c === 'nis' || c === 'kode'
    );
    const foundAkun = firstRow.findIndex(
      (c) => c.includes('akun') || c.includes('username') || c.includes('user') || c === 'name'
    );
    const foundNama = firstRow.findIndex(
      (c) =>
        (c.includes('nama') || c.includes('siswa')) &&
        !c.includes('akun') &&
        !c.includes('user') &&
        !c.includes('id')
    );
    const foundKelas = firstRow.findIndex((c) => c.includes('kelas') || c.includes('cohort') || c.includes('program'));

    idIdx = foundId;
    if (foundNama >= 0) namaIdx = foundNama;
    else namaIdx = idIdx === 0 ? 1 : 0;

    if (foundAkun >= 0) akunIdx = foundAkun;
    else if (firstRow.length === 1) akunIdx = 0;
    else {
      // Pilih kolom tersisa pertama yang bukan id dan bukan nama
      const fallback = firstRow.findIndex((_, i) => i !== idIdx && i !== namaIdx && i !== foundKelas);
      akunIdx = fallback >= 0 ? fallback : namaIdx;
    }

    kelasIdx = foundKelas;
  } else {
    // Tanpa header: deteksi otomatis apakah kolom 0 adalah ID (angka/kode pendek tanpa spasi)
    const sampleCol0 = String(rows[0][0] ?? '').trim();
    const looksLikeId = /^[a-z0-9_-]{2,15}$/i.test(sampleCol0) && /\d/.test(sampleCol0);

    if (firstRow.length >= 4) {
      // ID | Nama | Akun | Kelas
      idIdx = 0;
      namaIdx = 1;
      akunIdx = 2;
      kelasIdx = 3;
    } else if (firstRow.length === 3) {
      if (looksLikeId) {
        // ID | Nama | Akun
        idIdx = 0;
        namaIdx = 1;
        akunIdx = 2;
      } else {
        // Nama | Akun | Kelas
        idIdx = -1;
        namaIdx = 0;
        akunIdx = 1;
        kelasIdx = 2;
      }
    } else if (firstRow.length === 2) {
      if (looksLikeId) {
        // ID | Nama/Akun
        idIdx = 0;
        namaIdx = 1;
        akunIdx = 1;
      } else {
        // Nama | Akun
        idIdx = -1;
        namaIdx = 0;
        akunIdx = 1;
      }
    } else {
      idIdx = -1;
      namaIdx = 0;
      akunIdx = 0;
    }
  }

  const start = isHeader ? 1 : 0;
  const result: DepokRosterEntry[] = [];
  for (let r = start; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const idSiswa = idIdx >= 0 ? String(row[idIdx] ?? '').trim() : '';
    const nama = String(row[namaIdx] ?? '').trim();
    const akun = String(row[akunIdx] ?? '').trim();
    const kelas = kelasIdx >= 0 ? String(row[kelasIdx] ?? '').trim() : '';
    if (!nama && !akun) continue;
    result.push({
      idSiswa,
      namaLengkap: nama || akun,
      akun: akun || nama,
      kelas: kelas || '-',
    });
  }
  return result;
}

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
 * Default pembagian nomor soal (UTBK: 30/20/20/20/30/20/20 = 160 | TKA: 25/30/30 = 85)
 */
export function buildDefaultManualRanges(
  totalItems: number,
  examMode: ExamMode = 'UTBK'
): Record<SubtestKey, string> {
  const out: Record<SubtestKey, string> = {
    PU: '', PPU: '', PBM: '', PK: '', LBI: '', LBE: '', PM: '',
    MTK: '', ING: '', IND: '', TWK: '', TIU: '', TKP: '',
  };

  if (examMode === 'TKA') {
    if (totalItems === 85) {
      out.MTK = '1-25';
      out.ING = '26-55';
      out.IND = '56-85';
      return out;
    }
    const weights = [25, 30, 30];
    let cursor = 1;
    TKA_SUBTEST_ORDER.forEach((key, idx) => {
      const count =
        idx === TKA_SUBTEST_ORDER.length - 1
          ? Math.max(0, totalItems - cursor + 1)
          : Math.round((weights[idx] / 85) * totalItems);
      if (count > 0 && cursor <= totalItems) {
        const end = Math.min(totalItems, cursor + count - 1);
        out[key] = `${cursor}-${end}`;
        cursor = end + 1;
      }
    });
    return out;
  }

    if (examMode === 'SKD') {
    if (totalItems === 110) {
      out.TWK = '1-30';
      out.TIU = '31-65';
      out.TKP = '66-110';
      return out;
    }
    const weights = [30, 35, 45];
    let cursor = 1;
    SKD_SUBTEST_ORDER.forEach((key, idx) => {
      const count =
        idx === SKD_SUBTEST_ORDER.length - 1
          ? Math.max(0, totalItems - cursor + 1)
          : Math.round((weights[idx] / 110) * totalItems);
      if (count > 0 && cursor <= totalItems) {
        const end = Math.min(totalItems, cursor + count - 1);
        out[key] = `${cursor}-${end}`;
        cursor = end + 1;
      }
    });
    return out;
  }

  if (totalItems === 160) {
    out.PU = '1-30';
    out.PPU = '31-50';
    out.PBM = '51-70';
    out.PK = '71-90';
    out.LBI = '91-120';
    out.LBE = '121-140';
    out.PM = '141-160';
    return out;
  }

  const weights = [30, 20, 20, 20, 30, 20, 20];
  let cursor = 1;
  UTBK_SUBTEST_ORDER.forEach((key, idx) => {
    const count =
      idx === UTBK_SUBTEST_ORDER.length - 1
        ? Math.max(0, totalItems - cursor + 1)
        : Math.round((weights[idx] / 160) * totalItems);
    if (count > 0 && cursor <= totalItems) {
      const end = Math.min(totalItems, cursor + count - 1);
      out[key] = `${cursor}-${end}`;
      cursor = end + 1;
    }
  });
  return out;
}

/**
 * Parse File Hasil SKD (contoh: SKD - TORIN 1 (3).xlsx)
 * Mengambil skor TWK, TIU, TKP, Total Nilai, dan mengecek Passing Grade (PG / TL).
 */
export async function parseSkdScoreFile(file: File): Promise<SkdScoreMap> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' }) as SheetRowObj[];

  const map: SkdScoreMap = new Map();

  for (const rawObj of rows) {
    const norm: Record<string, unknown> = {};
    const keys: string[] = [];
    Object.entries(rawObj).forEach(([k, v]) => {
      const nk = normalizeText(k);
      norm[nk] = v;
      keys.push(nk);
    });

    const nameKey = keys.find((k) => k === 'name' || k === 'nama' || k === 'username' || k === 'akun' || k === 'peserta');
    if (!nameKey) continue;
    const name = String(norm[nameKey] ?? '').trim();
    if (!name) continue;

    const cabangKey = keys.find((k) => k.includes('cabang') || k.includes('lokasi'));
    const twkKey = keys.find((k) => k.includes('twk'));
    const tiuKey = keys.find((k) => k.includes('tiu'));
    const tkpKey = keys.find((k) => k.includes('tkp'));
    const totalKey = keys.find((k) => k.includes('total nilai') || k === 'total' || k === 'skor total');

    const twk = twkKey ? Number(norm[twkKey]) || 0 : 0;
    const tiu = tiuKey ? Number(norm[tiuKey]) || 0 : 0;
    const tkp = tkpKey ? Number(norm[tkpKey]) || 0 : 0;
    const total = totalKey && norm[totalKey] !== '' ? Number(norm[totalKey]) || (twk + tiu + tkp) : twk + tiu + tkp;

    const isPg =
      twk >= SKD_PASSING_GRADES.TWK &&
      tiu >= SKD_PASSING_GRADES.TIU &&
      tkp >= SKD_PASSING_GRADES.TKP;

    const rec: SkdScoreRecord = {
      name,
      cabang: cabangKey ? String(norm[cabangKey] ?? '-').trim() || '-' : '-',
      twk,
      tiu,
      tkp,
      total,
      status: isPg ? 'PG' : 'TL',
    };

    // Simpan dengan 2 kunci (exact lowercase & alphanumeric normalized) agar pencocokan kuat
    map.set(normalizeText(name), rec);
    const alphaKey = normalizeAccountKey(name);
    if (alphaKey) map.set(alphaKey, rec);
  }

  if (map.size === 0) {
    throw new Error('Tidak ditemukan kolom Name / TWK / TIU / TKP pada file Hasil SKD.');
  }

  return map;
}