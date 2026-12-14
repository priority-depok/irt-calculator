'use client';

import React, { useId, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  BookOpen,
  Users,
  Sliders,
  Play,
  CheckCircle2,
  AlertCircle,
  Award,
  X,
} from 'lucide-react';
import {
  CalibrationPresetKey,
  DepokRosterEntry,
  EngineOptions,
  ExamMode,
  MaterialMap,
  PRESET_KESIAPAN,
  PRESET_LOKAL,
  PRESET_PROYEKSI_A,
  ParsedRawDataset,
  SkdScoreMap,
  getSubtestOrder,
} from '@/lib/constants';
import {
  buildDefaultManualRanges,
  parseDepokRosterFile,
  parseDepokRosterText,
  parseMultipleMaterialFiles,
  parseMultipleRawResponseFiles,
  parseSkdScoreFile,
} from '@/lib/parsers';

interface SetupPanelProps {
  rawData: ParsedRawDataset | null;
  materialMap: MaterialMap;
  depokRoster: DepokRosterEntry[];
  skdScoreMap: SkdScoreMap;
  options: EngineOptions;
  isCalculating: boolean;
  onRawLoaded: (data: ParsedRawDataset) => void;
  onMaterialLoaded: (map: MaterialMap, fileName: string) => void;
  onRosterLoaded: (roster: DepokRosterEntry[]) => void;
  onSkdScoresLoaded: (map: SkdScoreMap, fileName: string) => void;
  onOptionsChange: (opts: EngineOptions) => void;
  onRunCalculation: () => void;
  onNotify: (type: 'error' | 'info', msg: string) => void;
}

export default function SetupPanel({
  rawData,
  materialMap,
  depokRoster,
  skdScoreMap,
  options,
  isCalculating,
  onRawLoaded,
  onMaterialLoaded,
  onRosterLoaded,
  onSkdScoresLoaded,
  onOptionsChange,
  onRunCalculation,
  onNotify,
}: SetupPanelProps) {
  const [materialFileNames, setMaterialFileNames] = useState<string[]>([]);
  const [skdFileName, setSkdFileName] = useState<string>('');
  const [rosterPaste, setRosterPaste] = useState<string>('');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const pkgInputId = useId();
  const jenisToInputId = useId();
  const dateInputId = useId();
  const essayInputId = useId();

  const activeSubtests = getSubtestOrder(options.examMode);
  const isSkd = options.examMode === 'SKD';

  const openSettingsModal = () => dialogRef.current?.showModal();
  const closeSettingsModal = () => dialogRef.current?.close();
  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) closeSettingsModal();
  };

  const handleExamModeChange = (mode: ExamMode) => {
    if (mode === options.examMode) return;
    const defaultTotal = mode === 'TKA' ? 85 : mode === 'SKD' ? 110 : 160;
    onOptionsChange({
      ...options,
      examMode: mode,
      jenisTo: mode,
      packageTitle: mode === 'TKA' ? 'TO TKA' : mode === 'SKD' ? 'TO SKD' : 'UTBK Try Out',
      manualRanges: buildDefaultManualRanges(rawData ? rawData.items.length : defaultTotal, mode),
    });
    onNotify(
      'info',
      mode === 'SKD'
        ? 'Mode diubah ke TO SKD (TWK, TIU, TKP · Non-IRT + Cek Passing Grade).'
        : mode === 'TKA'
        ? 'Mode diubah ke TO TKA (MTK, ING, IND).'
        : 'Mode diubah ke UTBK-SNBT (7 Subtes).'
    );
  };

  const handleRawUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    try {
      const parsed = await parseMultipleRawResponseFiles(files, options.examMode);
      onRawLoaded(parsed);
      onOptionsChange({
        ...options,
        packageTitle:
          files.length === 1
            ? files[0].name.replace(/\.[^.]+$/, '')
            : options.examMode === 'TKA'
            ? `TO TKA (${files.length} Mapel)`
            : options.examMode === 'SKD'
            ? `TO SKD (${files.length} File)`
            : `UTBK Gabungan (${files.length} File)`,
        manualRanges: buildDefaultManualRanges(parsed.items.length, options.examMode),
      });
      onNotify(
        'info',
        `Memuat ${files.length} file raw: ${parsed.students.length} siswa unik · ${parsed.items.length} soal total.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membaca file raw pengerjaan.');
    }
    e.target.value = '';
  };

  const handleMaterialUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    try {
      const map = await parseMultipleMaterialFiles(files, options.examMode);
      setMaterialFileNames(files.map((f) => f.name));
      onMaterialLoaded(map, files.map((f) => f.name).join(', '));
      onNotify('info', `Memetakan ${map.size} ID soal dari ${files.length} file Sebaran Materi.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membaca file Sebaran Materi.');
    }
    e.target.value = '';
  };

  const handleRosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const list = await parseDepokRosterFile(file);
      onRosterLoaded(list);
      onNotify('info', `Daftar Depok terbaca: ${list.length} siswa.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membaca file daftar Depok.');
    }
    e.target.value = '';
  };

  const handleRosterPasteApply = () => {
    const list = parseDepokRosterText(rosterPaste);
    onRosterLoaded(list);
    if (list.length > 0) {
      onNotify('info', `Berhasil memuat ${list.length} siswa Depok dari teks paste.`);
    } else {
      onNotify('error', 'Format teks kosong. Tempel: ID [Tab] Nama [Tab] Akun [Tab] Kelas.');
    }
  };

  const handleSkdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const map = await parseSkdScoreFile(file);
      setSkdFileName(file.name);
      onSkdScoresLoaded(map, file.name);
      onNotify('info', `File Hasil SKD dimuat (${Math.round(map.size / 2)} peserta terbaca).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membaca file Hasil SKD.');
    }
    e.target.value = '';
  };

  const handlePresetChange = (preset: CalibrationPresetKey) => {
    const nextCal =
      preset === 'kesiapan'
        ? { ...PRESET_KESIAPAN }
        : preset === 'proyeksi_a'
        ? { ...PRESET_PROYEKSI_A }
        : preset === 'lokal'
        ? { ...PRESET_LOKAL }
        : { ...options.calibration };
    onOptionsChange({ ...options, preset, calibration: nextCal });
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* Pilihan Mode Ujian: UTBK / TKA / SKD */}
      <div className="paper-card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">Jenis Try Out</p>
          <p className="text-[12.5px] sm:text-[13px] text-[#475569] mt-0.5">
            {options.examMode === 'SKD'
              ? 'TO SKD (Non-IRT): TWK (PG ≥ 65), TIU (PG ≥ 80), TKP (PG ≥ 156) · Skor dari File Hasil SKD'
              : options.examMode === 'TKA'
              ? 'TO TKA (3 Mapel): Matematika (25), B. Inggris (30), B. Indonesia (30) · Kalibrasi acuan PK, LBE, LBI'
              : 'UTBK-SNBT (7 Subtes): PU, PPU, PBM, PK, LBI, LBE, PM · IRT 3PL SNPMB 2026'}
          </p>
        </div>
        <div className="grid grid-cols-3 sm:inline-flex bg-[#F1F5F9] p-1 rounded-xl shrink-0">
          {(
            [
              { id: 'UTBK', label: 'UTBK (7)' },
              { id: 'TKA', label: 'TKA (3)' },
              { id: 'SKD', label: 'SKD (3)' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={options.examMode === m.id}
              onClick={() => handleExamModeChange(m.id)}
              className={`px-3.5 py-2 rounded-lg text-[12px] sm:text-[12.5px] font-semibold transition whitespace-nowrap ${
                options.examMode === m.id ? 'bg-[#FCFDFE] text-[#3D6AB8] shadow-xs' : 'text-[#475569]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 Kartu Input Data */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. File Raw Pengerjaan (Multi-file) */}
        <div className="paper-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#EDF3FC] text-[#3D6AB8] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" fill="#C5D9F5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">Langkah 01</p>
                <h2 className="font-editorial text-[15.5px] font-bold text-[#1F2937] leading-snug">
                  File Raw Pengerjaan
                </h2>
              </div>
            </div>
            <label className="flex flex-col items-center justify-center rounded-xl p-4 cursor-pointer transition bg-[#F1F5F9] hover:bg-[#EDF3FC] text-center min-w-0">
              <span className="text-[12.5px] font-semibold text-[#3D6AB8]">Pilih 1 atau Banyak File (1-0)</span>
              <span className="text-[11.5px] text-[#64748B] mt-1 max-w-full truncate px-2">
                {rawData ? rawData.fileName : 'Bisa pilih beberapa file mapel sekaligus'}
              </span>
              <input type="file" multiple accept=".xlsx,.xls,.csv" onChange={handleRawUpload} className="sr-only" />
            </label>
          </div>
          {rawData && (
            <div className="mt-3 flex items-center gap-2 text-[12px] font-medium text-[#1D633B] bg-[#E9F5EE] px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {rawData.fileNames.length} file · {rawData.students.length} siswa · {rawData.items.length} soal
              </span>
            </div>
          )}
        </div>

        {/* 2. File Sebaran Materi (Multi-file) */}
        <div className="paper-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#E9F5EE] text-[#1D633B] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">Langkah 02</p>
                <h2 className="font-editorial text-[15.5px] font-bold text-[#1F2937] leading-snug">
                  Sebaran Materi
                </h2>
              </div>
            </div>
            <label className="flex flex-col items-center justify-center rounded-xl p-4 cursor-pointer transition bg-[#F1F5F9] hover:bg-[#E9F5EE] text-center min-w-0">
              <span className="text-[12.5px] font-semibold text-[#1D633B]">Pilih 1 atau Banyak File Materi</span>
              <span className="text-[11.5px] text-[#64748B] mt-1 max-w-full truncate px-2">
                {materialFileNames.length > 0
                  ? `${materialFileNames.length} file (${materialFileNames[0]})`
                  : 'Auto-map ID, Subtes, Essay & Materi'}
              </span>
              <input type="file" multiple accept=".xlsx,.xls,.csv" onChange={handleMaterialUpload} className="sr-only" />
            </label>
          </div>
          {materialMap.size > 0 ? (
            <div className="mt-3 flex items-center gap-2 text-[12px] font-medium text-[#1D633B] bg-[#E9F5EE] px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{materialMap.size} ID soal terpetakan otomatis</span>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2 text-[12px] text-[#475569] bg-[#F1F5F9] px-3 py-2 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#64748B]" />
              <span className="truncate">Opsional: tanpa file, pakai rentang manual</span>
            </div>
          )}
        </div>

        {/* 3. Daftar Siswa Depok (dengan ID) */}
        <div className="paper-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#FDF7E7] text-[#8C5E0B] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" fill="#F6CF79" />
              </div>
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">Langkah 03</p>
                <h2 className="font-editorial text-[15.5px] font-bold text-[#1F2937] leading-snug">
                  Daftar Siswa Depok
                </h2>
              </div>
            </div>
            <div className="space-y-2">
              <label className="inline-flex items-center justify-center w-full sm:w-auto gap-1.5 text-[12px] font-semibold text-[#8C5E0B] bg-[#FDF7E7] hover:bg-[#FAECBE] px-3.5 py-2 rounded-xl cursor-pointer transition">
                <span>Upload Excel / CSV Depok</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleRosterFile} className="sr-only" />
              </label>
              <textarea
                rows={3}
                value={rosterPaste}
                onChange={(e) => setRosterPaste(e.target.value)}
                placeholder={'Paste dari Excel / Sheets (Tab):\nID [Tab] Nama Siswa [Tab] Akun [Tab] Kelas (ops)\nContoh: 262758\tCindy Agyza\tcindy_dpk\tSamaya'}
                className="w-full text-[12px] text-[#1F2937] placeholder:text-[#64748B] rounded-xl px-3 py-2 bg-[#F1F5F9] focus:bg-[#FCFDFE] transition"
              />
              {rosterPaste.trim().length > 0 && (
                <button
                  type="button"
                  onClick={handleRosterPasteApply}
                  className="w-full sm:w-auto text-[12px] font-semibold px-3.5 py-2 rounded-xl bg-[#EDF3FC] hover:bg-[#C5D9F5] text-[#3D6AB8] transition"
                >
                  Terapkan Daftar Paste
                </button>
              )}
            </div>
          </div>
          {depokRoster.length > 0 && (
            <div className="mt-2.5 flex items-center gap-2 text-[12px] font-medium text-[#8C5E0B] bg-[#FDF7E7] px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {depokRoster.length} siswa Depok ({depokRoster.filter((r) => r.idSiswa).length} dengan ID)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Langkah 04 Khusus SKD: File Hasil Skor SKD */}
      {isSkd && (
        <div className="paper-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F1EEFA] text-[#56389E] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#56389E]">
                Langkah 04 · Khusus SKD (Non-IRT)
              </p>
              <h2 className="font-editorial text-[15.5px] font-bold text-[#1F2937]">
                File Hasil Skor SKD
              </h2>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <label className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-[12.5px] font-semibold bg-[#F1EEFA] hover:bg-[#e5dff7] text-[#56389E] cursor-pointer transition">
              <span>{skdFileName ? 'Ganti File Hasil SKD' : 'Pilih File Hasil SKD (.xlsx)'}</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleSkdUpload} className="sr-only" />
            </label>
            {skdScoreMap.size > 0 && (
              <span className="text-[11.5px] font-semibold text-[#1D633B] bg-[#E9F5EE] px-3 py-1 rounded-full max-w-[260px] truncate">
                ✓ {skdFileName}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Bar Kontrol Preset & CTA Utama */}
      <div className="paper-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 min-w-0">
          {isSkd ? (
            <>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#56389E]">
                Aturan Penilaian SKD (Non-IRT)
              </p>
              <p className="text-[12.5px] text-[#475569]">
                Peringkat diurutkan otomatis: <strong className="text-[#1D633B]">PG</strong> di atas{' '}
                <strong className="text-[#9E2A2B]">TL</strong>, lalu Total Nilai tertinggi (tie-breaker: TKP → TIU → TWK).
              </p>
            </>
          ) : (
            <>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                Kalibrasi Populasi SNPMB 2026
              </p>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2" role="group" aria-label="Pilih Preset Kalibrasi">
                {(
                  [
                    { id: 'kesiapan', label: 'Mode Kesiapan' },
                    { id: 'proyeksi_a', label: 'Proyeksi (Opsi A)' },
                    { id: 'lokal', label: 'Lokal Murni' },
                    { id: 'custom', label: 'Custom μ & σ' },
                  ] as const
                ).map((p) => {
                  const active = options.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handlePresetChange(p.id)}
                      className={`px-3 py-2 rounded-xl text-[12px] sm:text-[12.5px] font-semibold transition text-center ${
                        active
                          ? 'bg-[#EDF3FC] text-[#3D6AB8]'
                          : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E3E9F0]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openSettingsModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[12.5px] font-semibold bg-[#F1F5F9] hover:bg-[#E3E9F0] text-[#1F2937] transition"
          >
            <Sliders className="w-4 h-4 text-[#3D6AB8]" />
            <span>Pengaturan Paket &amp; Soal</span>
          </button>

          <button
            type="button"
            disabled={!rawData || isCalculating}
            onClick={onRunCalculation}
            className="paper-cta-mango inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-bold disabled:opacity-45 disabled:cursor-not-allowed transition"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isCalculating
                ? 'Memproses...'
                : isSkd
                ? 'Proses Laporan SKD'
                : 'Hitung Skor IRT'}
            </span>
          </button>
        </div>
      </div>

      {/* Native <dialog> Modal Pengaturan Lanjutan */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onClick={handleBackdropClick}
        className="paper-dialog"
        {...({ closedby: 'any' } as Record<string, unknown>)}
      >
        <div className="flex flex-col max-h-[88dvh]">
          <div className="px-4 sm:px-6 py-4 bg-[#F1F5F9] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                Konfigurasi Paket &amp; Pemetaan
              </p>
              <h3 id={dialogTitleId} className="font-editorial text-[16px] sm:text-[17px] font-bold text-[#1F2937] truncate">
                Pengaturan Paket, Tanggal &amp; Subtes
              </h3>
            </div>
            <button
              type="button"
              onClick={closeSettingsModal}
              aria-label="Tutup dialog pengaturan"
              className="w-9 h-9 rounded-xl bg-[#FCFDFE] hover:bg-[#E3E9F0] text-[#475569] flex items-center justify-center shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor={pkgInputId} className="block text-[12px] font-semibold text-[#475569] mb-1.5">
                  Nama Paket TO (paket_to &amp; Header PDF)
                </label>
                <input
                  id={pkgInputId}
                  type="text"
                  value={options.packageTitle}
                  onChange={(e) => onOptionsChange({ ...options, packageTitle: e.target.value })}
                  className="w-full text-[13px] text-[#1F2937] bg-[#F1F5F9] rounded-xl px-3.5 py-2.5"
                />
              </div>
              <div>
                <label htmlFor={jenisToInputId} className="block text-[12px] font-semibold text-[#475569] mb-1.5">
                  Jenis TO (kolom jenis_to: UTBK / TKA / SKD)
                </label>
                <input
                  id={jenisToInputId}
                  type="text"
                  value={options.jenisTo}
                  onChange={(e) => onOptionsChange({ ...options, jenisTo: e.target.value })}
                  placeholder="UTBK / TKA / SKD"
                  className="w-full text-[13px] text-[#1F2937] bg-[#F1F5F9] rounded-xl px-3.5 py-2.5"
                />
              </div>
              <div>
                <label htmlFor={dateInputId} className="block text-[12px] font-semibold text-[#475569] mb-1.5">
                  Tanggal Pelaksanaan TO (tanggal_to)
                </label>
                <input
                  id={dateInputId}
                  type="date"
                  value={options.examDate}
                  onChange={(e) => onOptionsChange({ ...options, examDate: e.target.value })}
                  className="w-full text-[13px] text-[#1F2937] bg-[#F1F5F9] rounded-xl px-3.5 py-2.5"
                />
              </div>
              {!isSkd && (
                <div>
                  <label htmlFor={essayInputId} className="block text-[12px] font-semibold text-[#475569] mb-1.5">
                    Override Nomor Soal Essay (c = 0, opsional)
                  </label>
                  <input
                    id={essayInputId}
                    type="text"
                    value={options.manualEssayNumbers}
                    onChange={(e) => onOptionsChange({ ...options, manualEssayNumbers: e.target.value })}
                    placeholder="Contoh: 55, 66, 75, 76"
                    className="w-full text-[13px] text-[#1F2937] bg-[#F1F5F9] rounded-xl px-3.5 py-2.5"
                  />
                </div>
              )}
            </div>

            {!isSkd && (
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-5 bg-[#F1F5F9] p-4 rounded-xl">
                <label className="inline-flex items-center gap-2.5 text-[12.5px] sm:text-[13px] font-medium text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.useRobustZ}
                    onChange={(e) => onOptionsChange({ ...options, useRobustZ: e.target.checked })}
                    className="w-4 h-4 accent-[#3D6AB8] shrink-0"
                  />
                  <span>Standarisasi Robust (Median &amp; IQR anti-outlier)</span>
                </label>
                <label className="inline-flex items-center gap-2.5 text-[12.5px] sm:text-[13px] font-medium text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.dropNegativeRpbis}
                    onChange={(e) => onOptionsChange({ ...options, dropNegativeRpbis: e.target.checked })}
                    className="w-4 h-4 accent-[#3D6AB8] shrink-0"
                  />
                  <span>Keluarkan soal anomali (r_pbis ≤ 0) dari skor</span>
                </label>
              </div>
            )}

            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full text-[12.5px] text-left border-collapse">
                <thead>
                  <tr className="text-[#64748B] text-[11px] uppercase tracking-wider bg-[#F1F5F9]">
                    <th scope="col" className="py-2.5 px-2.5 rounded-l-xl font-semibold">Subtes</th>
                    <th scope="col" className={`py-2.5 px-2 font-semibold ${isSkd ? 'rounded-r-xl' : ''}`}>
                      Rentang Manual
                    </th>
                    {!isSkd && (
                      <>
                        <th scope="col" className="py-2.5 px-2 font-semibold">μ</th>
                        <th scope="col" className="py-2.5 px-2 rounded-r-xl font-semibold">σ</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E9F0]/60">
                  {activeSubtests.map((sub) => (
                    <tr key={sub}>
                      <td className="py-2 px-2.5 font-bold text-[#1F2937]">{sub}</td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={options.manualRanges[sub]}
                          onChange={(e) =>
                            onOptionsChange({
                              ...options,
                              manualRanges: { ...options.manualRanges, [sub]: e.target.value },
                            })
                          }
                          className="w-28 sm:w-36 bg-[#F1F5F9] rounded-lg px-2 py-1.5 text-[12px] text-[#1F2937]"
                        />
                      </td>
                      {!isSkd && (
                        <>
                          <td className="py-1.5 px-2">
                            <input
                              type="number"
                              step="0.05"
                              value={options.calibration[sub].mu}
                              onChange={(e) =>
                                onOptionsChange({
                                  ...options,
                                  preset: 'custom',
                                  calibration: {
                                    ...options.calibration,
                                    [sub]: { ...options.calibration[sub], mu: parseFloat(e.target.value) || 0 },
                                  },
                                })
                              }
                              className="w-16 sm:w-24 bg-[#F1F5F9] rounded-lg px-2 py-1.5 text-[12px] tabular-nums text-[#1F2937]"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="number"
                              step="0.05"
                              value={options.calibration[sub].sigma}
                              onChange={(e) =>
                                onOptionsChange({
                                  ...options,
                                  preset: 'custom',
                                  calibration: {
                                    ...options.calibration,
                                    [sub]: { ...options.calibration[sub], sigma: parseFloat(e.target.value) || 1 },
                                  },
                                })
                              }
                              className="w-16 sm:w-24 bg-[#F1F5F9] rounded-lg px-2 py-1.5 text-[12px] tabular-nums text-[#1F2937]"
                            />
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="px-4 sm:px-6 py-4 bg-[#F1F5F9] flex justify-end">
            <button
              type="button"
              onClick={closeSettingsModal}
              className="paper-cta-mango w-full sm:w-auto px-5 py-2.5 rounded-xl text-[13px] font-bold transition"
            >
              Simpan &amp; Tutup
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}